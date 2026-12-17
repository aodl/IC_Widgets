//! Shared projections of pinned Registry operator and node records.
use candid::{CandidType, Principal};
use nexus_ic_sources::{
    projection::{DecodedRecord, Details, RecordKey, decode_record},
    registry::{ValueContent, decode_value_for_name, wire::registry as pb},
};
use nexus_review_engine::administration::OperatorConfiguration;
use prost::Message;
use serde::Deserialize;

#[derive(Clone, PartialEq, Eq, CandidType, Deserialize)]
pub(super) enum OperatorState {
    Registered(OperatorConfiguration),
    Absent,
    Unavailable(String),
}

#[derive(CandidType, Deserialize)]
pub(super) enum NodeObservation {
    Registered(Option<Principal>),
    Missing,
    Unavailable,
}

pub(super) fn node_state(body: &[u8], key: &RecordKey, pin: u64) -> Option<NodeObservation> {
    match decode_value_for_name(body, &key.name(), pin).ok()? {
        None => Some(NodeObservation::Missing),
        Some(value) => {
            let ValueContent::Inline(bytes) = value.content else {
                return None;
            };
            match decode_record(key, &bytes).ok()? {
                DecodedRecord::Present(Details::Node { operator, .. }) => {
                    Some(NodeObservation::Registered(operator))
                }
                _ => None,
            }
        }
    }
}

pub(super) fn operator_state(
    body: &[u8],
    key: &str,
    id: Principal,
    pin: u64,
) -> Result<OperatorState, String> {
    let Some(value) = decode_value_for_name(body, key, pin)? else {
        return Ok(OperatorState::Absent);
    };
    let ValueContent::Inline(bytes) = value.content else {
        return Err("Chunked operator records are outside this reviewer’s scope".into());
    };
    let record = pb::node_operator::v1::NodeOperatorRecord::decode(bytes.as_slice())
        .map_err(|err| err.to_string())?;
    if record.node_operator_principal_id != id.as_slice()
        || record.node_provider_principal_id.is_empty()
    {
        return Err("Operator key or embedded principal did not validate".into());
    }
    Ok(OperatorState::Registered(OperatorConfiguration {
        operator: id,
        provider: Principal::try_from_slice(&record.node_provider_principal_id)
            .map_err(|err| err.to_string())?,
        dc_id: record.dc_id,
        node_allowance: record.node_allowance,
        rewardable_nodes: record.rewardable_nodes.into_iter().collect(),
        max_rewardable_nodes: record.max_rewardable_nodes.into_iter().collect(),
        ipv6: record.ipv6,
    }))
}
