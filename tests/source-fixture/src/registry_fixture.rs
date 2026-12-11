//! Larger projected Registry fixture. Mode 2 corrupts the first returned chunk.
use std::{
    cell::{Cell, RefCell},
    collections::BTreeMap,
};

use candid::Principal;
use nexus_domain::sha256;
use nexus_ic_sources::registry::{
    transport::{
        HighCapacityRegistryDelta, HighCapacityRegistryGetChangesSinceResponse,
        HighCapacityRegistryGetValueResponse, HighCapacityRegistryValue, LargeValueChunkKeys,
        RegistryError, RegistryGetValueRequest, high_capacity_registry_get_value_response,
        high_capacity_registry_value::Content, registry_error::Code,
    },
    wire::registry::{
        api_boundary_node::v1::ApiBoundaryNodeRecord,
        dc::v1::DataCenterRecord,
        node::v1::NodeRecord,
        node_operator::v1::NodeOperatorRecord,
        replica_version::v1::ReplicaVersionRecord,
        subnet::v1::{SubnetListRecord, SubnetRecord},
        unassigned_nodes_config::v1::UnassignedNodesConfigRecord,
    },
};
use prost::Message;

thread_local! {
    pub static MODE: Cell<u8> = const { Cell::new(0) };
    static METRICS_SUBNETS: std::cell::RefCell<Vec<(Principal, i32)>> = const { std::cell::RefCell::new(vec![]) };
    static DIRECT: RefCell<Option<DirectRegistry>> = const { RefCell::new(None) };
}

struct DirectRegistry {
    version: u64,
    first_version: u64,
    rows: BTreeMap<Vec<u8>, Vec<(u64, Option<HighCapacityRegistryValue>)>>,
}

#[ic_cdk::update]
pub(super) fn prepare_direct_registry() {
    let version = head();
    let mut rows = BTreeMap::new();
    let deltas = changes(0).deltas.into_iter().chain(if version == 6 {
        changes(5).deltas
    } else {
        vec![]
    });
    for delta in deltas {
        if let Some(row) = delta
            .values
            .into_iter()
            .filter(|row| row.version <= version)
            .max_by_key(|row| row.version)
        {
            rows.insert(delta.key, vec![(version, Some(row))]);
        }
    }
    // A synthetic reset is a new pinned observation. Never mutate an old pin.
    let version = direct_head().map_or(version, |before| before + 1);
    DIRECT.set(Some(DirectRegistry {
        version,
        first_version: version,
        rows,
    }));
}

#[ic_cdk::update]
pub(super) fn set_direct_registry_record(key: String, bytes: Option<Vec<u8>>) {
    DIRECT.with_borrow_mut(|direct| {
        let direct = direct
            .as_mut()
            .expect("prepare the direct Registry fixture");
        direct.version += 1;
        direct.rows.entry(key.into_bytes()).or_default().push((
            direct.version,
            bytes.map(|bytes| HighCapacityRegistryValue {
                version: direct.version,
                content: Some(Content::Value(bytes)),
                timestamp_nanoseconds: direct.version * 10,
            }),
        ));
    });
}

pub fn direct_head() -> Option<u64> {
    DIRECT.with_borrow(|direct| direct.as_ref().map(|direct| direct.version))
}

pub fn direct_routing_changes(after: u64) -> Option<HighCapacityRegistryGetChangesSinceResponse> {
    DIRECT.with_borrow(|direct| {
        let direct = direct.as_ref()?;
        // Other fixture modes retain their dedicated changes-page replay.
        direct
            .rows
            .keys()
            .any(|key| key.starts_with(b"canister_ranges_"))
            .then(|| {
                let deltas = direct
                    .rows
                    .iter()
                    .filter_map(|(key, changes)| {
                        let values: Vec<_> = changes
                            .iter()
                            .filter(|(version, _)| *version > after)
                            .map(|(version, value)| {
                                value.clone().unwrap_or(HighCapacityRegistryValue {
                                    version: *version,
                                    content: Some(Content::DeletionMarker(true)),
                                    timestamp_nanoseconds: 0,
                                })
                            })
                            .collect();
                        (!values.is_empty()).then(|| HighCapacityRegistryDelta {
                            key: key.clone(),
                            values,
                        })
                    })
                    .collect();
                HighCapacityRegistryGetChangesSinceResponse {
                    version: direct.version,
                    error: None,
                    deltas,
                }
            })
    })
}

pub fn direct_value(
    request: &RegistryGetValueRequest,
) -> Option<HighCapacityRegistryGetValueResponse> {
    use high_capacity_registry_get_value_response::Content as ReplyContent;
    DIRECT.with_borrow(|direct| {
        let direct = direct.as_ref()?;
        let requested = request.version.expect("pinned Registry version");
        assert!(
            (direct.first_version..=direct.version).contains(&requested),
            "valid pinned Registry version"
        );
        let value = direct.rows.get(&request.key).and_then(|rows| {
            let (_, row) = rows
                .iter()
                .rev()
                .find(|(version, _)| *version <= requested)?;
            let row = row.as_ref()?;
            let content = match row.content.as_ref()? {
                Content::Value(bytes) => ReplyContent::Value(bytes.clone()),
                Content::LargeValueChunkKeys(hashes) => {
                    ReplyContent::LargeValueChunkKeys(hashes.clone())
                }
                Content::DeletionMarker(_) => return None,
            };
            Some(HighCapacityRegistryGetValueResponse {
                version: row.version,
                timestamp_nanoseconds: row.timestamp_nanoseconds,
                content: Some(content),
                error: None,
            })
        });
        Some(
            value.unwrap_or_else(|| HighCapacityRegistryGetValueResponse {
                error: Some(RegistryError {
                    code: Code::KeyNotPresent as i32,
                    reason: "missing key".into(),
                    key: request.key.clone(),
                }),
                ..Default::default()
            }),
        )
    })
}

#[ic_cdk::update]
fn set_registry_mode(mode: u8) {
    MODE.set(mode);
}

pub fn id(kind: u8, index: u16) -> Principal {
    let mut bytes = [kind; 29];
    bytes[..2].copy_from_slice(&index.to_be_bytes());
    bytes[28] = 2;
    Principal::from_slice(&bytes)
}

pub fn head() -> u64 {
    match MODE.get() {
        2 => 3,
        4 => 6,
        5 => 1,
        7 => 65_958,
        8 => 65_959,
        _ => 5,
    }
}

pub fn dc() -> Vec<u8> {
    DataCenterRecord {
        id: "example".into(),
        region: "EU,GB,London".into(),
        owner: "Registered owner".into(),
        gps: None,
    }
    .encode_to_vec()
}

pub fn chunks() -> Vec<Vec<u8>> {
    // More than four chunks, including a short final chunk.
    dc().chunks(8).map(<[u8]>::to_vec).collect()
}

#[ic_cdk::update]
fn set_metrics_subnets(subnets: Vec<(Principal, i32)>) {
    METRICS_SUBNETS.set(subnets);
    MODE.set(5);
}

fn metrics_changes(after: u64) -> HighCapacityRegistryGetChangesSinceResponse {
    let mut deltas = vec![];
    if after == 0 {
        METRICS_SUBNETS.with_borrow(|subnets| {
            let make = |key: String, bytes| HighCapacityRegistryDelta {
                key: key.into_bytes(),
                values: vec![HighCapacityRegistryValue {
                    version: 1,
                    timestamp_nanoseconds: 1,
                    content: Some(Content::Value(bytes)),
                }],
            };
            let roster = SubnetListRecord {
                subnets: subnets
                    .iter()
                    .map(|(id, _)| id.as_slice().to_vec())
                    .collect(),
            };
            deltas.push(make("subnet_list".into(), roster.encode_to_vec()));
            for (id, kind) in subnets {
                let record = SubnetRecord {
                    subnet_type: *kind,
                    ..Default::default()
                };
                deltas.push(make(format!("subnet_record_{id}"), record.encode_to_vec()));
            }
        });
    }
    HighCapacityRegistryGetChangesSinceResponse {
        error: None,
        version: 1,
        deltas,
    }
}

pub fn changes(after: u64) -> HighCapacityRegistryGetChangesSinceResponse {
    match MODE.get() {
        5 => return metrics_changes(after),
        7 | 8 => return historical_operator_changes(after),
        _ => {}
    }
    let node = |index: u16| id(21, index);
    let subnet = |index: u16| id(22, index);
    let operator = id(23, 1);
    let one = |key: String, version, content| HighCapacityRegistryDelta {
        key: key.into_bytes(),
        values: vec![HighCapacityRegistryValue {
            version,
            content: Some(content),
            timestamp_nanoseconds: version * 10,
        }],
    };
    let inline = |bytes| Content::Value(bytes);
    let new_node = || {
        one(
            format!("node_record_{}", node(1201)),
            4,
            inline(
                NodeRecord {
                    node_operator_id: operator.as_slice().to_vec(),
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        )
    };
    let mut deltas = vec![];
    let mut version = 5;
    if after == 0 {
        deltas.push(one(
            "subnet_list".into(),
            1,
            inline(
                SubnetListRecord {
                    subnets: (0..24)
                        .map(|index| subnet(index).as_slice().to_vec())
                        .collect(),
                }
                .encode_to_vec(),
            ),
        ));
        for subnet_index in 0..24 {
            let range = match (MODE.get(), subnet_index) {
                (6, 0) => 0..70,
                (6, 1) => 70..100,
                _ => subnet_index * 50..(subnet_index + 1) * 50,
            };
            let members = range.map(|index| node(index).as_slice().to_vec()).collect();
            let record = SubnetRecord {
                membership: members,
                subnet_type: 1,
                replica_version_id: "release-a".into(),
                ..Default::default()
            };
            deltas.push(one(
                format!("subnet_record_{}", subnet(subnet_index)),
                1,
                inline(record.encode_to_vec()),
            ));
        }
        for index in 0..1200 {
            let record = NodeRecord {
                node_operator_id: operator.as_slice().to_vec(),
                hostos_version_id: Some("configured-hostos".into()),
                ..Default::default()
            };
            deltas.push(one(
                format!("node_record_{}", node(index)),
                1,
                inline(record.encode_to_vec()),
            ));
        }
        let record = NodeOperatorRecord {
            node_operator_principal_id: operator.as_slice().to_vec(),
            node_provider_principal_id: id(24, 1).as_slice().to_vec(),
            dc_id: "Example".into(),
            ..Default::default()
        };
        deltas.push(one(
            format!("node_operator_record_{operator}"),
            1,
            inline(record.encode_to_vec()),
        ));
        deltas.push(one(
            "data_center_record_example".into(),
            1,
            Content::LargeValueChunkKeys(LargeValueChunkKeys {
                chunk_content_sha256s: chunks()
                    .iter()
                    .map(|chunk| sha256(chunk).to_vec())
                    .collect(),
            }),
        ));
        let mut boundary = one(
            format!("api_boundary_node_{}", node(0)),
            1,
            inline(
                ApiBoundaryNodeRecord {
                    version: "release-a".into(),
                }
                .encode_to_vec(),
            ),
        );
        boundary.values.insert(
            0,
            HighCapacityRegistryValue {
                version: 2,
                content: Some(Content::DeletionMarker(true)),
                timestamp_nanoseconds: 20,
            },
        );
        deltas.push(boundary);
        deltas.push(one(
            "unassigned_nodes_config".into(),
            2,
            inline(
                UnassignedNodesConfigRecord {
                    ssh_readonly_access: vec![],
                    replica_version: "release-a".into(),
                }
                .encode_to_vec(),
            ),
        ));
        deltas.push(one(
            "replica_version_release-a".into(),
            2,
            inline(
                ReplicaVersionRecord {
                    replica_version_id: "release-a".into(),
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        ));
        let mut ignored = one("unrelated_crypto".into(), 4, inline(vec![4]));
        ignored.values.push(HighCapacityRegistryValue {
            version: 3,
            content: Some(inline(vec![3; 140_000])),
            timestamp_nanoseconds: 30,
        });
        deltas.push(ignored);
        deltas.push(new_node());
    } else if after == 3 || after == 4 {
        let mut ignored = one("unrelated_crypto".into(), 5, inline(vec![5]));
        if after == 3 {
            deltas.push(new_node());
            ignored.values.push(HighCapacityRegistryValue {
                version: 4,
                content: Some(inline(vec![4])),
                timestamp_nanoseconds: 40,
            });
        }
        deltas.push(ignored);
    } else if after == 5 && MODE.get() == 4 {
        version = 6;
        deltas.push(one(
            format!("node_record_{}", node(1201)),
            6,
            inline(vec![0xff]),
        ));
    }
    HighCapacityRegistryGetChangesSinceResponse {
        error: None,
        version,
        deltas,
    }
}

fn historical_operator_changes(after: u64) -> HighCapacityRegistryGetChangesSinceResponse {
    let operator = id(23, 1);
    let other_operator = id(23, 2);
    let subnet = id(22, 1).as_slice().to_vec();
    let value = |key: String, version, bytes| HighCapacityRegistryDelta {
        key: key.into_bytes(),
        values: vec![HighCapacityRegistryValue {
            version,
            timestamp_nanoseconds: version * 10,
            content: Some(Content::Value(bytes)),
        }],
    };
    let operator_record = |key: Principal, embedded: Principal, version, center: &str| {
        value(
            format!("node_operator_record_{key}"),
            version,
            NodeOperatorRecord {
                node_operator_principal_id: embedded.as_slice().to_vec(),
                node_provider_principal_id: id(24, 1).as_slice().to_vec(),
                dc_id: center.into(),
                ..Default::default()
            }
            .encode_to_vec(),
        )
    };
    let roster = |version, subnets| {
        value(
            "subnet_list".into(),
            version,
            SubnetListRecord { subnets }.encode_to_vec(),
        )
    };
    let end = [4_270, 48_021, 65_958, head()]
        .into_iter()
        .find(|&boundary| boundary > after)
        .map_or(after, |boundary| boundary.min(after + 1_000));
    // Supply every intervening version, as the real Registry does. Only these
    // few selected records need to occupy the projection.
    let mut deltas: Vec<_> = [
        roster(1, vec![]),
        operator_record(operator, operator, 4_270, "old-dc"),
        operator_record(other_operator, other_operator, 4_270, "other-dc"),
        roster(48_020, vec![]),
        operator_record(operator, other_operator, 48_021, "unverified-dc"),
        operator_record(operator, operator, 65_852, "restored-dc"),
        roster(65_959, vec![subnet.clone(), subnet]),
    ]
    .into_iter()
    .filter(|row| (after + 1..=end).contains(&row.values[0].version))
    .collect();
    if after < end {
        deltas.push(HighCapacityRegistryDelta {
            key: b"unrelated_family".to_vec(),
            values: (after + 1..=end)
                .rev()
                .map(|version| HighCapacityRegistryValue {
                    version,
                    timestamp_nanoseconds: version * 10,
                    content: Some(Content::Value(vec![1])),
                })
                .collect(),
        });
    }
    HighCapacityRegistryGetChangesSinceResponse {
        error: None,
        version: head(),
        deltas,
    }
}

/// Populate the isolated replica with exact ordered rule bytes at a synthetic pin.
#[ic_cdk::update]
fn prepare_firewall_record(raw: Vec<u8>) {
    assert!(ic_cdk::api::is_controller(&ic_cdk::api::msg_caller()));
    let key = "firewall_rules_replica_nodes";
    let record = nexus_ic_sources::registry::decode_value_for_name(&raw, key, u64::MAX)
        .expect("valid recorded Registry response")
        .expect("stored rule record");
    let nexus_ic_sources::registry::ValueContent::Inline(bytes) = record.content else {
        panic!("fixture requires an inline record")
    };
    MODE.set(1);
    prepare_direct_registry();
    set_direct_registry_record(key.into(), Some(bytes));
}
