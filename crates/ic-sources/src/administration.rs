use candid::{CandidType, Principal, encode_one};
use nexus_domain::{Hash, administration::OperatorUpdate, sha256};
use serde::Deserialize;

use crate::{
    decode_candid,
    governance::{Action, ProposalInfo},
};

pub const UPDATE_OPERATOR: i32 = 16;
pub const REMOVE_NODE_OPERATORS: i32 = 23;

#[derive(Clone, Debug, PartialEq, Eq, CandidType, Deserialize)]
pub struct AccountIdentifier {
    pub hash: Vec<u8>,
}

#[derive(Clone, Debug, PartialEq, Eq, CandidType, Deserialize)]
pub struct NodeProvider {
    pub id: Option<Principal>,
    pub reward_account: Option<AccountIdentifier>,
}

#[derive(CandidType, Deserialize)]
pub struct NodeProviders {
    pub node_providers: Vec<NodeProvider>,
}

#[derive(CandidType, Deserialize)]
pub enum ProviderChange {
    ToAdd(NodeProvider),
    ToRemove(NodeProvider),
}

#[derive(CandidType, Deserialize)]
pub struct AddOrRemoveNodeProvider {
    pub change: Option<ProviderChange>,
}

#[derive(Clone, Debug, PartialEq, Eq, CandidType, Deserialize)]
pub enum AdministrationIdentity {
    AddOrRemoveNodeProvider(Hash),
    ExecuteNnsFunction { function: i32, payload_hash: Hash },
}

#[derive(Clone, Debug, CandidType, Deserialize)]
pub enum AdministrationAction {
    AddProvider {
        provider: Principal,
        reward_account: Option<Vec<u8>>,
    },
    RemoveProvider {
        provider: Principal,
        ignored_reward_account: Option<Vec<u8>>,
    },
    UpdateOperator(OperatorUpdate),
    RemoveNodeOperators {
        operators: Vec<Principal>,
        ignored_legacy_entries: u32,
    },
}

#[derive(CandidType, Deserialize)]
struct RemovePayload {
    node_operators_to_remove: Vec<Vec<u8>>,
    node_operator_principals_to_remove: Option<OperatorPrincipals>,
}

#[derive(CandidType, Deserialize)]
struct OperatorPrincipals {
    principals: Vec<Principal>,
}

fn remove_operators(bytes: &[u8]) -> Result<AdministrationAction, String> {
    if bytes.len() > 64 * 1024 {
        return Err("Operator removal exceeds the review byte limit".into());
    }
    let value: RemovePayload = decode_candid(bytes)?;
    let (operators, ignored_legacy_entries) = match value.node_operator_principals_to_remove {
        Some(_) if !value.node_operators_to_remove.is_empty() => {
            return Err("The instruction combines current and legacy operator fields".into());
        }
        Some(current) => (current.principals, 0),
        None => {
            let count = value.node_operators_to_remove.len();
            let operators: Vec<_> = value
                .node_operators_to_remove
                .iter()
                .filter_map(|bytes| Principal::try_from_slice(bytes).ok())
                .collect();
            let ignored = (count - operators.len()) as u32;
            (operators, ignored)
        }
    };
    if operators.len() > 8
        || operators
            .iter()
            .collect::<std::collections::BTreeSet<_>>()
            .len()
            != operators.len()
    {
        return Err("Operator removal review supports at most eight distinct targets".into());
    }
    Ok(AdministrationAction::RemoveNodeOperators {
        operators,
        ignored_legacy_entries,
    })
}

pub fn instruction(
    info: &ProposalInfo,
) -> Result<Option<(AdministrationIdentity, AdministrationAction)>, String> {
    let Some(action) = info.proposal.as_ref().and_then(|p| p.action.as_ref()) else {
        return Ok(None);
    };
    let (identity, action) = match action {
        Action::AddOrRemoveNodeProvider(native) => {
            let (record, add) = match &native.change {
                Some(ProviderChange::ToAdd(record)) => (record, true),
                Some(ProviderChange::ToRemove(record)) => (record, false),
                None => return Err("Missing native provider change".into()),
            };
            let provider = record.id.ok_or("Missing provider principal")?;
            let id = info.id.ok_or("Missing proposal ID")?.id;
            let reward_account = record
                .reward_account
                .as_ref()
                .map(|account| account.hash.clone());
            if reward_account
                .as_ref()
                .is_some_and(|value| value.len() > 1024)
            {
                return Err("Reward account representation exceeds the review limit".into());
            }
            let mut bytes = b"ic-widgets/administration/AddOrRemoveNodeProvider/v1\0".to_vec();
            bytes.extend(
                encode_one((id, add, provider, &reward_account)).map_err(|err| err.to_string())?,
            );
            let action = if add {
                AdministrationAction::AddProvider {
                    provider,
                    reward_account,
                }
            } else {
                AdministrationAction::RemoveProvider {
                    provider,
                    ignored_reward_account: reward_account,
                }
            };
            (
                AdministrationIdentity::AddOrRemoveNodeProvider(sha256(&bytes)),
                action,
            )
        }
        Action::ExecuteNnsFunction(executable) if executable.nns_function == UPDATE_OPERATOR => {
            if executable.payload.len() > 64 * 1024 {
                return Err("Operator update exceeds the review byte limit".into());
            }
            let update: OperatorUpdate = decode_candid(&executable.payload)?;
            if update.node_operator_id.is_none() {
                return Err("Missing target operator principal".into());
            }
            (
                AdministrationIdentity::ExecuteNnsFunction {
                    function: UPDATE_OPERATOR,
                    payload_hash: sha256(&executable.payload),
                },
                AdministrationAction::UpdateOperator(update),
            )
        }
        Action::ExecuteNnsFunction(executable)
            if executable.nns_function == REMOVE_NODE_OPERATORS =>
        {
            (
                AdministrationIdentity::ExecuteNnsFunction {
                    function: REMOVE_NODE_OPERATORS,
                    payload_hash: sha256(&executable.payload),
                },
                remove_operators(&executable.payload)?,
            )
        }
        _ => return Ok(None),
    };
    Ok(Some((identity, action)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_retained_function_23_executables() {
        let captures: &[(&[u8], usize)] = &[
            (
                include_bytes!("../tests/fixtures/remove-node-operators/145700.didbin"),
                2,
            ),
            (
                include_bytes!("../tests/fixtures/remove-node-operators/145701.didbin"),
                1,
            ),
            (
                include_bytes!("../tests/fixtures/remove-node-operators/145702.didbin"),
                1,
            ),
        ];
        for &(wire, count) in captures {
            assert!(matches!(remove_operators(wire).unwrap(),
                AdministrationAction::RemoveNodeOperators { operators, ignored_legacy_entries: 0 }
                if operators.len() == count));
        }
    }

    #[test]
    fn remove_operator_payloads_follow_registry_field_precedence() {
        let id = Principal::from_slice(&[1, 2, 3]);
        let modern = || OperatorPrincipals {
            principals: vec![id],
        };
        let decode = |legacy, current| {
            remove_operators(
                &encode_one(RemovePayload {
                    node_operators_to_remove: legacy,
                    node_operator_principals_to_remove: current,
                })
                .unwrap(),
            )
        };
        assert!(matches!(decode(vec![], Some(modern())).unwrap(),
            AdministrationAction::RemoveNodeOperators { operators, ignored_legacy_entries: 0 } if operators == vec![id]));
        assert!(
            matches!(decode(vec![id.as_slice().to_vec(), vec![1; 30]], None).unwrap(),
            AdministrationAction::RemoveNodeOperators { operators, ignored_legacy_entries: 1 } if operators == vec![id])
        );
        assert!(decode(vec![vec![1]], Some(modern())).is_err());
        assert!(remove_operators(b"invalid Candid").is_err());
        assert!(
            decode(
                vec![],
                Some(OperatorPrincipals {
                    principals: vec![id; 9]
                })
            )
            .is_err()
        );
    }
}
