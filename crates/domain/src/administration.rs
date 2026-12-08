use std::collections::BTreeMap;

use candid::{CandidType, Principal};
use serde::Deserialize;

#[derive(Clone, Debug, Default, CandidType, Deserialize)]
pub struct OperatorUpdate {
    pub node_operator_id: Option<Principal>,
    pub node_provider_id: Option<Principal>,
    pub node_allowance: Option<u64>,
    pub dc_id: Option<String>,
    pub rewardable_nodes: BTreeMap<String, u32>,
    pub max_rewardable_nodes: Option<BTreeMap<String, u32>>,
    pub ipv6: Option<String>,
    pub set_ipv6_to_none: Option<bool>,
}
