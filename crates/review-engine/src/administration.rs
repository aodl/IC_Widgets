//! Effective fields from the function-16 mutation audited at f4249c419d71.
use std::collections::BTreeMap;

use candid::{CandidType, Principal};
use nexus_domain::administration::OperatorUpdate;
use serde::Deserialize;
use sha2::{Digest, Sha224};

pub const INTERPRETATION: &str = "ic-widgets-administration/1 (operator mutation f4249c419d71)";

#[derive(Clone, Debug, Eq, PartialEq, CandidType, Deserialize)]
pub struct OperatorConfiguration {
    pub operator: Principal,
    pub provider: Principal,
    pub dc_id: String,
    pub node_allowance: u64,
    pub rewardable_nodes: BTreeMap<String, u32>,
    pub max_rewardable_nodes: BTreeMap<String, u32>,
    pub ipv6: Option<String>,
}

pub fn effective_operator(
    before: &OperatorConfiguration,
    update: &OperatorUpdate,
) -> Result<OperatorConfiguration, &'static str> {
    if update.node_operator_id != Some(before.operator) {
        return Err("The target does not match the operator record.");
    }
    if update.node_provider_id == Some(before.operator) {
        return Err("The operator and provider principals would be identical.");
    }
    if let Some(ipv6) = &update.ipv6 {
        // Match the audited upstream format check, including validation before a clear.
        if ipv6.split(':').count() != 8
            || ipv6
                .split(':')
                .any(|group| !i32::from_str_radix(group, 16).is_ok_and(|number| number < 65536))
        {
            return Err("The supplied IPv6 fails the Registry mutation's format check.");
        }
    }
    let mut after = before.clone();
    if let Some(provider) = update.node_provider_id {
        after.provider = provider;
    }
    if let Some(allowance) = update.node_allowance {
        after.node_allowance = allowance;
    }
    if let Some(dc) = &update.dc_id {
        after.dc_id.clone_from(dc);
    }
    if !update.rewardable_nodes.is_empty() {
        after.rewardable_nodes.clone_from(&update.rewardable_nodes);
    }
    if let Some(maximum) = update
        .max_rewardable_nodes
        .as_ref()
        .filter(|map| !map.is_empty())
    {
        after.max_rewardable_nodes.clone_from(maximum);
    }
    if let Some(ipv6) = &update.ipv6 {
        after.ipv6 = Some(ipv6.clone());
    }
    if update.set_ipv6_to_none == Some(true) {
        after.ipv6 = None;
    }
    Ok(after)
}

#[derive(Clone, Debug, PartialEq, Eq, CandidType, Deserialize)]
pub enum RewardEncoding {
    Default,
    HistoricalHash,
    Checksummed,
    Invalid,
}

#[derive(Clone, Debug, PartialEq, Eq, CandidType, Deserialize)]
pub struct RewardDestination {
    pub encoding: RewardEncoding,
    pub account: Option<Vec<u8>>,
}

fn checksummed(hash: &[u8]) -> Vec<u8> {
    [crc32fast::hash(hash).to_be_bytes().as_slice(), hash].concat()
}

pub fn reward_destination(provider: Principal, field: Option<&[u8]>) -> RewardDestination {
    use RewardEncoding::*;
    let (encoding, account) = match field {
        None => {
            let mut hasher = Sha224::new();
            hasher.update(b"\x0Aaccount-id");
            hasher.update(provider.as_slice());
            hasher.update([0; 32]);
            (Default, Some(checksummed(&hasher.finalize())))
        }
        Some(raw) if raw.len() == 28 => (HistoricalHash, Some(checksummed(raw))),
        Some(raw) if raw.len() == 32 && raw[..4] == crc32fast::hash(&raw[4..]).to_be_bytes() => {
            (Checksummed, Some(raw.to_vec()))
        }
        Some(_) => (Invalid, None),
    };
    RewardDestination { encoding, account }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn principal(n: u8) -> Principal {
        Principal::from_slice(&[n, 2])
    }

    #[test]
    fn effective_record_uses_leaving_fields_and_full_replacement() {
        let before = OperatorConfiguration {
            operator: principal(1),
            provider: principal(2),
            dc_id: "ge1".into(),
            node_allowance: 10,
            rewardable_nodes: [("type1".into(), 12), ("type2".into(), 5)].into(),
            max_rewardable_nodes: [("type1".into(), 15)].into(),
            ipv6: Some("0:0:0:0:0:0:0:1".into()),
        };
        let mut update = OperatorUpdate {
            node_operator_id: Some(principal(1)),
            node_provider_id: Some(principal(3)),
            max_rewardable_nodes: Some(BTreeMap::new()),
            ..Default::default()
        };
        let mut expected = before.clone();
        expected.provider = principal(3);
        assert_eq!(effective_operator(&before, &update), Ok(expected.clone()));
        update.node_allowance = Some(0);
        update.dc_id = Some("ge2".into());
        update.rewardable_nodes = [("type1".into(), 0)].into();
        update.max_rewardable_nodes = Some([("type2".into(), 7)].into());
        update.set_ipv6_to_none = Some(true);
        update.ipv6 = Some("::1".into());
        assert!(effective_operator(&before, &update).is_err());
        update.ipv6 = Some("0:0:0:0:0:0:0:2".into());
        expected.node_allowance = 0;
        expected.dc_id = "ge2".into();
        expected.rewardable_nodes = update.rewardable_nodes.clone();
        expected.max_rewardable_nodes = update.max_rewardable_nodes.clone().unwrap();
        expected.ipv6 = None;
        assert_eq!(effective_operator(&before, &update), Ok(expected));
        update.node_provider_id = update.node_operator_id;
        assert!(effective_operator(&before, &update).is_err());
    }

    #[test]
    fn account_normalization_preserves_write_encoding() {
        let hash = [7; 28];
        let legacy = reward_destination(principal(1), Some(&hash));
        let current = reward_destination(principal(1), legacy.account.as_deref());
        assert_eq!(legacy.encoding, RewardEncoding::HistoricalHash);
        assert_eq!(current.encoding, RewardEncoding::Checksummed);
        assert_eq!(legacy.account, current.account);
        let mut invalid = current.account.unwrap();
        invalid[0] ^= 1;
        assert_eq!(
            reward_destination(principal(1), Some(&invalid)).encoding,
            RewardEncoding::Invalid
        );
        let default = reward_destination(principal(1), None);
        assert_eq!(default.encoding, RewardEncoding::Default);
        assert_eq!(default.account.as_ref().unwrap().len(), 32);
        assert_ne!(
            default.account,
            reward_destination(principal(2), None).account
        );
    }
}
