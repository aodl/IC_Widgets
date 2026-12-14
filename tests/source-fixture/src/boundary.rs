//! Synthetic Registry pool and Governance states for the composed Boundary rehearsal.
use std::cell::Cell;

use candid::{CandidType, Principal, encode_one};
use nexus_ic_sources::{
    governance::{Action, ExecuteNnsFunction, ListRequest, ListResponse, ProposalInfo},
    projection::RecordKey,
    registry::{
        transport::*,
        wire::registry::{
            api_boundary_node::v1::ApiBoundaryNodeRecord,
            dc::v1::{DataCenterRecord, Gps},
            node::v1::{ConnectionEndpoint, NodeRecord},
            node_operator::v1::NodeOperatorRecord,
            replica_version::v1::ReplicaVersionRecord,
            subnet::v1::{SubnetListRecord, SubnetRecord},
        },
    },
};
use prost::Message;
use serde::Deserialize;

thread_local! {
    static MODE: Cell<Option<u8>> = const { Cell::new(None) };
    static HEAD_READS: Cell<u64> = const { Cell::new(0) };
    static INDIVIDUAL_READS: Cell<u64> = const { Cell::new(0) };
    static VOTING_DEADLINE: Cell<Option<u64>> = const { Cell::new(None) };
}
const PIN: u64 = 70_000;
const IDS: [u64; 4] = [990_430, 990_440, 990_470, 990_431];

#[ic_cdk::update]
fn load_boundary_fixture(mode: u8) {
    assert!(ic_cdk::api::is_controller(&ic_cdk::api::msg_caller()));
    assert!(mode <= 16);
    MODE.set(Some(mode));
    HEAD_READS.set(0);
    INDIVIDUAL_READS.set(0);
    VOTING_DEADLINE.set(None);
    super::replay::clear();
}

#[ic_cdk::update]
fn load_prepared_boundary_fixture(mode: u8, deadline: u64) {
    load_boundary_fixture(mode);
    VOTING_DEADLINE.set(Some(deadline));
}

#[derive(CandidType, Deserialize)]
struct RosterRequest {}

#[derive(CandidType)]
struct Row {
    id: Option<Principal>,
}

fn id(index: u8) -> Principal {
    Principal::from_slice(&[index, 49])
}

#[ic_cdk::query(hidden = true)]
fn get_api_boundary_node_ids(_: RosterRequest) -> Result<Vec<Row>, String> {
    let mode = MODE.get().ok_or("Boundary fixture is not enabled")?;
    Ok(match mode {
        2 => vec![Row { id: Some(id(10)) }, Row { id: Some(id(10)) }],
        3 => vec![Row { id: None }],
        15 | 16 => vec![Row { id: Some(id(12)) }],
        _ => vec![Row { id: Some(id(10)) }, Row { id: Some(id(11)) }],
    })
}

pub(crate) fn head() -> Option<u64> {
    let mode = MODE.get()?;
    let count = HEAD_READS.get();
    HEAD_READS.set(count + 1);
    Some(PIN + u64::from(mode == 15 || (matches!(mode, 1 | 16) && count > 0)))
}

#[derive(CandidType)]
struct Versioned {
    node_ids: Vec<Principal>,
    version: String,
}
#[derive(CandidType)]
struct Remove {
    node_ids: Vec<Principal>,
}

fn proposal(proposal_id: u64, status: i32) -> Option<ProposalInfo> {
    let mode = MODE.get()?;
    let (title, function, payload) = match proposal_id {
        990_430 => (
            "Add a Boundary role",
            43,
            encode_one(Versioned {
                node_ids: if mode == 5 {
                    vec![id(12), id(12)]
                } else {
                    vec![id(12)]
                },
                version: if mode == 6 {
                    "unavailable"
                } else {
                    "elected-test"
                }
                .into(),
            })
            .unwrap(),
        ),
        990_440 => (
            "Remove a Boundary role",
            44,
            encode_one(Remove {
                node_ids: if mode == 12 {
                    vec![id(10), id(10)]
                } else {
                    vec![id(10)]
                },
            })
            .unwrap(),
        ),
        990_470 => (
            "Configure GuestOS for an existing Boundary node",
            47,
            encode_one(Versioned {
                node_ids: vec![id(10), id(12)],
                version: "elected-test".into(),
            })
            .unwrap(),
        ),
        990_431 => (
            "Restore a Boundary role after removal",
            43,
            encode_one(Versioned {
                node_ids: vec![id(10)],
                version: "elected-test".into(),
            })
            .unwrap(),
        ),
        _ => return None,
    };
    let mut row = super::proposal(proposal_id, true);
    row.topic = 26;
    row.reward_status = Some(1);
    row.deadline_timestamp_seconds = VOTING_DEADLINE.get().or(Some(1_800_000_000 + proposal_id));
    row.status = status;
    let body = row.proposal.as_mut().unwrap();
    body.title = Some(title.into());
    body.summary =
        "Synthetic rehearsal. The proposer plans to change registered routing roles.".into();
    body.action = Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
        nns_function: function,
        payload,
    }));
    Some(row)
}

pub(crate) fn list(request: &ListRequest) -> Option<ListResponse> {
    MODE.get()?;
    let cursor = request.before_proposal.as_ref().map_or(u64::MAX, |p| p.id);
    let mut rows = IDS.to_vec();
    rows.sort_unstable_by(|a, b| b.cmp(a));
    let proposal_info = rows
        .into_iter()
        .filter(|id| *id < cursor)
        .take(request.limit as usize)
        .filter_map(|id| {
            let status = if id == 990_431 { 3 } else { 1 };
            (request.include_status.is_empty() || request.include_status.contains(&status))
                .then(|| proposal(id, status))
                .flatten()
        })
        .collect();
    Some(ListResponse { proposal_info })
}

pub(crate) fn individual(proposal_id: u64) -> Option<Option<ProposalInfo>> {
    let mode = MODE.get()?;
    let time = INDIVIDUAL_READS.get();
    INDIVIDUAL_READS.set(time + 1);
    let status = if mode == 14 {
        if proposal_id == 990_430 { 2 } else { 4 }
    } else if mode == 8 && time > 0 {
        4
    } else if proposal_id == 990_431 {
        3
    } else {
        1
    };
    Some(proposal(proposal_id, status))
}

pub(crate) fn value(
    request: &RegistryGetValueRequest,
) -> Option<HighCapacityRegistryGetValueResponse> {
    let mode = MODE.get()?;
    let (key, version) = (
        RecordKey::parse(&request.key).ok().flatten(),
        request.version.unwrap_or_default(),
    );
    assert_eq!(version, PIN);
    let data = match key {
        Some(RecordKey::ApiBoundary(node)) if node == id(10) || (node == id(11) && mode != 4) => {
            Some(
                ApiBoundaryNodeRecord {
                    version: "older-test".into(),
                }
                .encode_to_vec(),
            )
        }
        Some(RecordKey::Node(node)) if [id(10), id(11), id(12)].contains(&node) => Some(
            NodeRecord {
                node_operator_id: id(node.as_slice()[0] + 10).as_slice().to_vec(),
                domain: (mode != 7 || node != id(12)).then(|| {
                    format!(
                        "node{}.example.invalid",
                        if mode == 10 && node == id(12) {
                            10
                        } else {
                            node.as_slice()[0]
                        }
                    )
                }),
                http: (mode != 11 || node != id(12)).then(|| ConnectionEndpoint {
                    ip_addr: "2001:db8::1".into(),
                    port: 8080,
                }),
                ..Default::default()
            }
            .encode_to_vec(),
        ),
        Some(RecordKey::Operator(operator)) if [id(20), id(21), id(22)].contains(&operator) => {
            Some(
                NodeOperatorRecord {
                    node_operator_principal_id: operator.as_slice().to_vec(),
                    node_provider_principal_id: id(35).as_slice().to_vec(),
                    dc_id: format!("example{}", operator.as_slice()[0]),
                    ..Default::default()
                }
                .encode_to_vec(),
            )
        }
        Some(RecordKey::DataCenter(dc)) if dc.starts_with("example") => {
            let region = if dc == "example22" {
                "North America,CA,Example"
            } else {
                "Europe,GB,Example"
            };
            Some(
                DataCenterRecord {
                    id: dc.clone(),
                    region: region.into(),
                    owner: "Registered example owner".into(),
                    gps: Some(Gps {
                        latitude: if dc == "example22" { 46.0 } else { 51.0 },
                        longitude: if dc == "example22" { -74.0 } else { 0.0 },
                    }),
                }
                .encode_to_vec(),
            )
        }
        Some(RecordKey::SubnetList) => Some(
            SubnetListRecord {
                subnets: vec![id(40).as_slice().to_vec()],
            }
            .encode_to_vec(),
        ),
        Some(RecordKey::Subnet(subnet)) if subnet == id(40) && mode != 13 => Some(
            SubnetRecord {
                membership: vec![id(if mode == 9 { 12 } else { 13 }).as_slice().to_vec()],
                subnet_type: 1,
                ..Default::default()
            }
            .encode_to_vec(),
        ),
        Some(RecordKey::ReplicaVersion(version)) if version == "elected-test" => {
            Some(ReplicaVersionRecord::default().encode_to_vec())
        }
        _ => None,
    };
    Some(HighCapacityRegistryGetValueResponse {
        error: data.is_none().then(|| RegistryError {
            code: 1,
            reason: "missing key".into(),
            key: request.key.clone(),
        }),
        version: if data.is_some() { PIN } else { 0 },
        timestamp_nanoseconds: 0,
        content: data.map(high_capacity_registry_get_value_response::Content::Value),
    })
}
