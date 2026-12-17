//! Bounded Registry instruction projections for subnet operations.
use candid::types::value::{IDLArgs, IDLValue};
use candid::{CandidType, Principal, idl_hash};
use nexus_domain::CanisterRange;
use prost::Message;
use serde::Deserialize;

use crate::{
    decode_candid,
    governance::ExecuteNnsFunction,
    registry::{
        transport::HighCapacityRegistryGetChangesSinceResponse,
        wire::registry::routing_table::v1 as pb,
    },
};

pub const CREATE_SUBNET: i32 = 1;
pub const UPDATE_SUBNET: i32 = 7;
pub const MERGE_SUBNETS: i32 = 59;

#[derive(Clone, Debug, CandidType, Deserialize, PartialEq, Eq)]
pub struct CreateSubnetInstruction {
    pub members: Vec<Principal>,
    pub subnet_type: i32,
    pub requested_subnet_id: Option<Principal>,
    pub initial_dkg_subnet_id: Option<Principal>,
}

// These fields use the upstream Candid names and variant labels at
// 48530014fe896aef904ed6ccb44110080d9276ee. Other settings stay in the wire reply.
#[derive(CandidType, Deserialize)]
struct CreateSubnetPayload {
    node_ids: Vec<Principal>,
    subnet_type: CreateSubnetType,
    subnet_id_override: Option<Principal>,
    initial_dkg_subnet_id: Option<Principal>,
}

#[derive(CandidType, Deserialize)]
enum CreateSubnetType {
    #[serde(rename = "application")]
    Application,
    #[serde(rename = "system")]
    System,
    #[serde(rename = "verified_application")]
    VerifiedApplication,
    #[serde(rename = "cloud_engine")]
    CloudEngine,
}

pub fn create_subnet(action: &ExecuteNnsFunction) -> Result<CreateSubnetInstruction, String> {
    use std::collections::BTreeSet;

    if action.nns_function != CREATE_SUBNET || action.payload.len() > 64 * 1024 {
        return Err("CreateSubnet instruction is outside the supported wire scope.".into());
    }
    let payload: CreateSubnetPayload = decode_candid(&action.payload)?;
    if payload.node_ids.is_empty()
        || payload.node_ids.iter().collect::<BTreeSet<_>>().len() != payload.node_ids.len()
    {
        return Err("The proposed node roster is empty or contains duplicates.".into());
    }
    Ok(CreateSubnetInstruction {
        members: payload.node_ids,
        subnet_type: match payload.subnet_type {
            CreateSubnetType::Application => 1,
            CreateSubnetType::System => 2,
            CreateSubnetType::VerifiedApplication => 4,
            CreateSubnetType::CloudEngine => 5,
        },
        requested_subnet_id: payload.subnet_id_override,
        initial_dkg_subnet_id: payload.initial_dkg_subnet_id,
    })
}

#[cfg(test)]
mod creation_tests {
    use super::*;
    use candid::Encode;

    // The unrelated fields model width subtyping on the real executable.
    #[derive(CandidType)]
    struct Wire {
        node_ids: Vec<Principal>,
        subnet_type: CreateSubnetType,
        subnet_id_override: Option<Principal>,
        initial_dkg_subnet_id: Option<Principal>,
        max_ingress_messages_per_block: u64,
        replica_version_id: String,
    }

    fn action(wire: &Wire) -> ExecuteNnsFunction {
        ExecuteNnsFunction {
            nns_function: CREATE_SUBNET,
            payload: Encode!(wire).unwrap(),
        }
    }

    #[test]
    fn creation_preserves_requested_roster_order_and_optional_ids() {
        let requested = Principal::from_slice(&[9]);
        let first = Principal::from_slice(&[2]);
        let second = Principal::from_slice(&[1]);
        let mut wire = Wire {
            node_ids: vec![first, second],
            subnet_type: CreateSubnetType::Application,
            subnet_id_override: None,
            initial_dkg_subnet_id: Some(requested),
            max_ingress_messages_per_block: 1000,
            replica_version_id: "example".into(),
        };
        assert_eq!(
            create_subnet(&action(&wire)).unwrap(),
            CreateSubnetInstruction {
                members: vec![first, second],
                subnet_type: 1,
                requested_subnet_id: None,
                initial_dkg_subnet_id: Some(requested),
            }
        );
        wire.subnet_type = CreateSubnetType::CloudEngine;
        wire.subnet_id_override = Some(requested);
        let result = create_subnet(&action(&wire)).unwrap();
        assert_eq!(result.subnet_type, 5);
        assert_eq!(result.requested_subnet_id, Some(requested));
        wire.node_ids.push(first);
        assert!(create_subnet(&action(&wire)).is_err());
        wire.node_ids.clear();
        assert!(create_subnet(&action(&wire)).is_err());
        assert!(
            create_subnet(&ExecuteNnsFunction {
                nns_function: CREATE_SUBNET,
                payload: vec![0; 16],
            })
            .is_err()
        );
    }
}

#[derive(Clone, Debug, CandidType, Deserialize, PartialEq, Eq)]
pub struct MergeSubnets {
    pub source_subnet: Principal,
    pub destination_subnet: Principal,
}

#[derive(Clone, Debug, CandidType, Deserialize, PartialEq, Eq)]
pub struct UpdateSubnet {
    pub subnet: Principal,
    pub cooling_down: Option<bool>,
    pub halt_at_cup_height: Option<bool>,
    pub is_halted: Option<bool>,
    pub unreviewed_fields: Vec<(String, String)>,
}

#[derive(Clone, Debug, CandidType, Deserialize, PartialEq, Eq)]
pub enum SubnetOperation {
    Merge(MergeSubnets),
    Configure(UpdateSubnet),
}

impl SubnetOperation {
    pub fn subnets(&self) -> Vec<Principal> {
        match self {
            Self::Merge(merge) => vec![merge.source_subnet, merge.destination_subnet],
            Self::Configure(config) => vec![config.subnet],
        }
    }
}

// These labels are used only to describe retained supplied values. Their
// execution semantics are outside this decoder.
const OTHER_FIELDS: &[&str] = &[
    "max_ingress_bytes_per_message",
    "max_ingress_bytes_per_block",
    "max_ingress_messages_per_block",
    "max_block_payload_size",
    "unit_delay_millis",
    "initial_notary_delay_millis",
    "dkg_interval_length",
    "dkg_dealings_per_block",
    "start_as_nns",
    "subnet_type",
    "features",
    "resource_limits",
    "chain_key_config",
    "chain_key_signing_enable",
    "chain_key_signing_disable",
    "max_number_of_canisters",
    "ssh_readonly_access",
    "ssh_backup_access",
    "subnet_admins",
    "max_artifact_streams_per_peer",
    "max_chunk_wait_ms",
    "max_duplicity",
    "max_chunk_size",
    "receive_check_cache_size",
    "pfn_evaluation_period_ms",
    "registry_poll_period_ms",
    "retransmission_request_ms",
    "set_gossip_config_to_default",
];

fn update_subnet(bytes: &[u8]) -> Result<UpdateSubnet, String> {
    let mut decoder = candid::DecoderConfig::new();
    decoder.set_decoding_quota(400_000);
    decoder.set_skipping_quota(100_000);
    let args = IDLArgs::from_bytes_with_config(bytes, &decoder).map_err(|err| err.to_string())?;
    let [IDLValue::Record(fields)] = args.args.as_slice() else {
        return Err("Expected an UpdateSubnetPayload record.".into());
    };
    let get = |name| {
        fields
            .iter()
            .find(|field| field.id.get_id() == idl_hash(name))
            .map(|field| &field.val)
    };
    let Some(IDLValue::Principal(subnet)) = get("subnet_id") else {
        return Err("Missing or invalid UpdateSubnetPayload subnet_id.".into());
    };
    let flag = |name| match get(name) {
        None | Some(IDLValue::None) => Ok(None),
        Some(IDLValue::Opt(value)) => match **value {
            IDLValue::Bool(flag) => Ok(Some(flag)),
            _ => Err(format!("{name} must be an optional boolean.")),
        },
        _ => Err(format!("{name} must be an optional boolean.")),
    };
    let unreviewed_fields = fields
        .iter()
        .filter_map(|field| {
            let id = field.id.get_id();
            if [
                "subnet_id",
                "cooling_down",
                "halt_at_cup_height",
                "is_halted",
            ]
            .iter()
            .any(|name| idl_hash(name) == id)
                || matches!(field.val, IDLValue::None)
                || id == idl_hash("set_gossip_config_to_default")
                    && field.val == IDLValue::Bool(false)
            {
                return None;
            }
            let label = OTHER_FIELDS
                .iter()
                .find(|name| idl_hash(name) == id)
                .map_or_else(|| format!("Candid field {id}"), |name| (*name).into());
            let value = field.val.to_string();
            let shown: String = value.chars().take(240).collect();
            let shown = if shown.len() < value.len() {
                shown + "…"
            } else {
                shown
            };
            Some((label, shown))
        })
        .collect();
    Ok(UpdateSubnet {
        subnet: *subnet,
        cooling_down: flag("cooling_down")?,
        halt_at_cup_height: flag("halt_at_cup_height")?,
        is_halted: flag("is_halted")?,
        unreviewed_fields,
    })
}

pub fn subnet_operation(action: &ExecuteNnsFunction) -> Result<Option<SubnetOperation>, String> {
    match action.nns_function {
        UPDATE_SUBNET => update_subnet(&action.payload)
            .map(SubnetOperation::Configure)
            .map(Some),
        MERGE_SUBNETS => decode_candid(&action.payload)
            .map(SubnetOperation::Merge)
            .map(Some),
        _ => Ok(None),
    }
}

pub const ROUTING_SHARD_PREFIX: &str = "canister_ranges_";
pub const ROUTING_SHARD_LIMIT: usize = 12;

pub fn routing_keys(bytes: &[u8], after: u64, pin: u64) -> Result<Vec<String>, String> {
    let page = HighCapacityRegistryGetChangesSinceResponse::decode(bytes)
        .map_err(|err| err.to_string())?;
    if page.error.is_some() || page.version < pin || pin <= after {
        return Err("Registry returned an invalid routing discovery page.".into());
    }
    let mut keys = std::collections::BTreeSet::new();
    for delta in page.deltas {
        if !delta
            .values
            .iter()
            .any(|value| value.version > after && value.version <= pin)
        {
            continue;
        }
        let Some(key) = std::str::from_utf8(&delta.key)
            .ok()
            .filter(|key| key.starts_with(ROUTING_SHARD_PREFIX))
        else {
            continue;
        };
        let suffix = &key[ROUTING_SHARD_PREFIX.len()..];
        if suffix.len() != 20
            || !suffix.ends_with("0101")
            || !suffix
                .bytes()
                .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
        {
            return Err("Registry returned an invalid routing shard key.".into());
        }
        keys.insert(key.to_string());
    }
    if keys.len() > ROUTING_SHARD_LIMIT {
        return Err("Routing shard discovery exceeded the selected-record limit.".into());
    }
    Ok(keys.into_iter().collect())
}

#[derive(Clone, Debug, CandidType, Deserialize, PartialEq, Eq)]
pub struct RoutedRange {
    pub range: CanisterRange,
    pub subnet: Principal,
}

#[derive(Clone, Debug, CandidType, Deserialize, PartialEq, Eq)]
pub struct MigrationRange {
    pub range: CanisterRange,
    pub trace: Vec<Principal>,
}

fn id(value: Option<crate::registry::wire::types::v1::PrincipalId>) -> Result<Principal, String> {
    value
        .and_then(|value| Principal::try_from_slice(&value.raw).ok())
        .ok_or_else(|| "Invalid principal in routing evidence.".into())
}

fn range(value: Option<pb::CanisterIdRange>) -> Result<CanisterRange, String> {
    let value = value.ok_or("Missing canister range.")?;
    let start = id(value
        .start_canister_id
        .and_then(|wrapper| wrapper.principal_id))?;
    let end = id(value
        .end_canister_id
        .and_then(|wrapper| wrapper.principal_id))?;
    if [start, end]
        .iter()
        .any(|value| value.as_slice().len() != 10 || !value.as_slice().ends_with(&[1, 1]))
        || start.as_slice() > end.as_slice()
    {
        return Err("Invalid closed canister range.".into());
    }
    Ok(CanisterRange { start, end })
}

fn ordered<'a>(values: impl IntoIterator<Item = &'a CanisterRange>) -> bool {
    let mut end: Option<Principal> = None;
    for value in values {
        if end.is_some_and(|end| end.as_slice() >= value.start.as_slice()) {
            return false;
        }
        end = Some(value.end);
    }
    true
}

pub fn routed_ranges(shards: &[(&str, &[u8])]) -> Result<Vec<RoutedRange>, String> {
    let mut ranges = vec![];
    for (key, bytes) in shards {
        let suffix = key
            .strip_prefix(ROUTING_SHARD_PREFIX)
            .ok_or("Unexpected routing record.")?;
        let boundary = u64::from_str_radix(
            suffix.get(..16).ok_or("Invalid routing shard boundary.")?,
            16,
        )
        .map_err(|err| err.to_string())?;
        let table = pb::RoutingTable::decode(*bytes).map_err(|err| err.to_string())?;
        for row in table.entries {
            let range = range(row.range)?;
            if range.start.as_slice()[..8] < boundary.to_be_bytes()[..] {
                return Err("Canister range precedes its routing shard boundary.".into());
            }
            let subnet = id(row.subnet_id.and_then(|wrapper| wrapper.principal_id))?;
            ranges.push(RoutedRange { range, subnet });
        }
    }
    if !ordered(ranges.iter().map(|row| &row.range)) {
        return Err("Observed routing ranges are unordered or overlap.".into());
    }
    Ok(ranges)
}

pub fn migrations(bytes: &[u8]) -> Result<Vec<MigrationRange>, String> {
    let record = pb::CanisterMigrations::decode(bytes).map_err(|err| err.to_string())?;
    let entries = record
        .entries
        .into_iter()
        .map(|row| {
            let trace = row
                .subnet_ids
                .into_iter()
                .map(|wrapper| id(wrapper.principal_id))
                .collect::<Result<Vec<_>, _>>()?;
            if trace.len() < 2 {
                return Err("Canister migration trace is incomplete.".into());
            }
            Ok(MigrationRange {
                range: range(row.range)?,
                trace,
            })
        })
        .collect::<Result<Vec<_>, String>>()?;
    if !ordered(entries.iter().map(|row| &row.range)) {
        return Err("Observed migration ranges are unordered or overlap.".into());
    }
    Ok(entries)
}

pub fn ranges_overlap(a: CanisterRange, b: CanisterRange) -> bool {
    a.start.as_slice() <= b.end.as_slice() && b.start.as_slice() <= a.end.as_slice()
}
