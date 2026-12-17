//! Synthetic Governance pages and pinned rule records for the Firewall browser gate.
use std::cell::{Cell, RefCell};

use nexus_ic_sources::governance::{
    Action, ExecuteNnsFunction, ListRequest, ListResponse, Proposal, ProposalId, ProposalInfo,
};

use super::registry_fixture::{MODE, prepare_direct_registry, set_direct_registry_record};

type Fixture = (u64, i32, Vec<u8>);
thread_local! {
    static PROPOSALS: RefCell<Vec<Fixture>> = const { RefCell::new(Vec::new()) };
    static VOTING_DEADLINE: Cell<Option<u64>> = const { Cell::new(None) };
}

#[ic_cdk::update]
fn prepare_firewall_gate(proposals: Vec<(u64, i32, Vec<u8>)>, replica: Vec<u8>, global: Vec<u8>) {
    let mut proposals = proposals;
    assert!(ic_cdk::api::is_controller(&ic_cdk::api::msg_caller()));
    assert!((1..=8).contains(&proposals.len()));
    assert!(
        proposals
            .iter()
            .all(|(_, function, payload)| { matches!(function, 25..=27) && payload.len() <= 4096 })
    );
    assert!(replica.len() <= 4096 && global.len() <= 4096);
    proposals.sort_by_key(|row| std::cmp::Reverse(row.0));
    assert!(proposals.windows(2).all(|rows| rows[0].0 > rows[1].0));
    PROPOSALS.replace(proposals);
    VOTING_DEADLINE.set(None);
    MODE.set(1);
    prepare_direct_registry();
    set_direct_registry_record("firewall_rules_replica_nodes".into(), Some(replica));
    set_direct_registry_record("firewall_rules_global".into(), Some(global));
}

#[ic_cdk::update]
fn prepare_certified_firewall_gate(
    proposals: Vec<(u64, i32, Vec<u8>)>,
    replica: Vec<u8>,
    global: Vec<u8>,
    deadline: u64,
) {
    prepare_firewall_gate(proposals, replica, global);
    VOTING_DEADLINE.set(Some(deadline));
}

fn projection((id, function, payload): &Fixture, full: bool) -> ProposalInfo {
    ProposalInfo {
        id: Some(ProposalId { id: *id }),
        status: 1,
        reward_status: Some(1),
        deadline_timestamp_seconds: VOTING_DEADLINE.get(),
        topic: 8,
        proposal_timestamp_seconds: 100,
        executed_timestamp_seconds: 0,
        failed_timestamp_seconds: None,
        decided_timestamp_seconds: None,
        proposal: Some(Proposal {
            title: Some(format!("Disposable firewall proposal {id}")),
            summary: "Synthetic source fixture using documentation addresses.".into(),
            action: Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: *function,
                payload: if full { payload.clone() } else { Vec::new() },
            })),
        }),
    }
}

pub(super) fn list(request: &ListRequest) -> Option<ListResponse> {
    PROPOSALS.with_borrow(|rows| {
        (!rows.is_empty()).then(|| ListResponse {
            proposal_info: rows
                .iter()
                .filter(|row| {
                    request
                        .before_proposal
                        .is_none_or(|before| row.0 < before.id)
                })
                .take(request.limit as usize)
                .map(|row| projection(row, !request.omit_large_fields.unwrap_or(false)))
                .collect(),
        })
    })
}

pub(super) fn individual(id: u64) -> Option<ProposalInfo> {
    PROPOSALS.with_borrow(|rows| {
        rows.iter()
            .find(|row| row.0 == id)
            .map(|row| projection(row, true))
    })
}
