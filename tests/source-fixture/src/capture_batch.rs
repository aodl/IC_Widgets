//! Deliberately synthetic 23-proposal workload for the browser capture rehearsal.
use std::cell::Cell;

use candid::{CandidType, Principal, encode_one};
use nexus_ic_sources::{
    governance::{
        Action, ExecuteNnsFunction, ListRequest, ListResponse, Proposal, ProposalId, ProposalInfo,
    },
    registry::wire::registry::subnet::v1::{SubnetListRecord, SubnetRecord},
};
use prost::Message;

use super::registry_fixture::{MODE, id, prepare_direct_registry, set_direct_registry_record};

thread_local! {
    static READY: Cell<bool> = const { Cell::new(false) };
    static EXECUTED: Cell<u8> = const { Cell::new(0) };
}

#[derive(CandidType)]
struct Replacements {
    subnet_id: Principal,
    node_ids_add: Vec<Principal>,
    node_ids_remove: Vec<Principal>,
}

#[ic_cdk::update]
fn prepare_capture_batch() {
    MODE.set(1);
    prepare_direct_registry();
    let roster = (0..98).map(|index| id(22, index)).collect::<Vec<_>>();
    set_direct_registry_record(
        "subnet_list".into(),
        Some(
            SubnetListRecord {
                subnets: roster
                    .iter()
                    .map(|subnet| subnet.as_slice().to_vec())
                    .collect(),
            }
            .encode_to_vec(),
        ),
    );
    for (index, subnet) in roster.into_iter().enumerate() {
        let index = index as u16;
        let members: Vec<_> = if index < 4 {
            (1..=13).map(|n| id(21, index * 50 + n)).collect()
        } else {
            vec![id(51, index)]
        };
        set_direct_registry_record(
            format!("subnet_record_{subnet}"),
            Some(
                SubnetRecord {
                    membership: members
                        .into_iter()
                        .map(|node| node.as_slice().to_vec())
                        .collect(),
                    subnet_type: 1,
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        );
    }
    READY.set(true);
}

#[ic_cdk::update]
fn transition_capture_batch(mode: u8) {
    assert!(READY.get());
    if mode == 1 {
        EXECUTED.set(1);
        set_direct_registry_record("unrelated_test_key".into(), Some(vec![1]));
    } else if mode == 2 {
        set_direct_registry_record(format!("subnet_record_{}", id(22, 97)), Some(vec![0xff]));
    }
}

pub(super) fn find(proposal: u64) -> Option<ProposalInfo> {
    if !READY.get() || !(880_000..=880_022).contains(&proposal) {
        return None;
    }
    let case = (proposal - 880_000) as u16;
    let index = case % 4;
    let count = 1 + case % 3;
    let executed = EXECUTED.get() == 1 && matches!(case, 0 | 22);
    let payload = Replacements {
        subnet_id: id(22, index),
        node_ids_add: (0..count).map(|n| id(21, 190 + (case + n) % 10)).collect(),
        node_ids_remove: (0..count)
            .map(|n| id(21, index * 50 + 1 + (case + n) % 12))
            .collect(),
    };
    Some(ProposalInfo {
        id: Some(ProposalId { id: proposal }),
        status: if executed { 4 } else { 1 },
        reward_status: Some(1),
        deadline_timestamp_seconds: Some(
            ic_cdk::api::time() / 1_000_000_000 + 180 + u64::from(case),
        ),
        topic: 8,
        proposal_timestamp_seconds: 1,
        executed_timestamp_seconds: if executed { 2 } else { 0 },
        failed_timestamp_seconds: None,
        decided_timestamp_seconds: None,
        proposal: Some(Proposal {
            title: Some(format!("Synthetic capture batch {proposal}")),
            summary: "Fixture only. The source and historical states are synthetic.".into(),
            action: Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: 31,
                payload: encode_one(payload).unwrap(),
            })),
        }),
    })
}

pub(super) fn list(request: &ListRequest) -> Option<ListResponse> {
    READY.get().then(|| ListResponse {
        proposal_info: (880_000..=880_022)
            .rev()
            .filter(|id| request.before_proposal.map_or(true, |end| *id < end.id))
            .filter_map(find)
            .take(request.limit as usize)
            .collect(),
    })
}
