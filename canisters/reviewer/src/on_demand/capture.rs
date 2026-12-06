//! A small server-side continuation store for publicly observed pre-execution
//! baselines. A case ID names evidence. It confers no authority to supply it.
use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
};

use candid::{CandidType, Principal, encode_one};
use ic_cdk::api::time;
use ic_stable_structures::StableBTreeMap;
use nexus_domain::{Hash, sha256};
use nexus_ic_sources::projection::RecordKey;
use nexus_review_engine::{
    MembershipAction, ProposalEvidence, Record, ScenarioId, requested_nodes,
};
use serde::Deserialize;

use super::{
    LiveError, LiveResponse, LiveReview, NODE_LIMIT, Request, RequestGuard, SECOND,
    boundary::{self, Assignment},
    detail::{
        self, DetailComparisonInput, ExecutionError, RegistryGraph, VerifiedMembershipExecution,
    },
    policy,
    registry::Resolver,
    review,
};
use crate::{
    Sources, review_records,
    store::{self, Memory, V1},
};

const CAPACITY: u64 = 64;
const ENTRY_BYTES: usize = 192 * 1024;
const RETENTION: u64 = 14 * 24 * 60 * 60 * SECOND;

#[derive(CandidType, Deserialize)]
struct SavedBaseline {
    expires_at: u64,
    initial: Vec<ProposalEvidence>,
    preview: LiveResponse<LiveReview>,
}

thread_local! {
    // Append-only stable memory ID. Previous releases leave it untouched.
    static BASELINES: RefCell<StableBTreeMap<Hash, V1<SavedBaseline>, Memory>> =
        RefCell::new(StableBTreeMap::init(store::memory(23)));
}

#[derive(CandidType, Deserialize)]
pub struct BaselineReference {
    id: Hash,
    initial: Vec<ProposalEvidence>,
    final_observations: Vec<ProposalEvidence>,
    expires_at: u64,
    registry_version: u64,
}

#[derive(CandidType, Deserialize)]
pub struct CapturedComparison {
    preview: LiveResponse<LiveReview>,
    initial: Vec<ProposalEvidence>,
    execution: VerifiedMembershipExecution,
}

#[derive(CandidType, Deserialize)]
pub enum IncomingAssignment {
    TargetSubnet,
    OtherSubnet(Principal),
    ApiBoundary,
    RegisteredUnassigned,
    Absent,
    Incomplete,
    Inconsistent,
}

#[derive(CandidType, Deserialize)]
pub struct IncomingCoverage {
    pub(super) listed: u32,
    pub(super) checked: u32,
    missing_subnets: Vec<Principal>,
    pub(super) assignments: Vec<(Principal, IncomingAssignment)>,
}

pub(super) fn sources() -> Sources {
    if cfg!(feature = "local-fixtures") {
        store::config().sources
    } else {
        Sources::canonical()
    }
}

#[ic_cdk::update]
async fn capture_membership_baseline(
    ids: Vec<u64>,
) -> Result<LiveResponse<BaselineReference>, String> {
    if !(1..=2).contains(&ids.len()) || ids.contains(&0) || (ids.len() == 2 && ids[0] == ids[1]) {
        return Err("Select one or two distinct positive proposal IDs.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let outcome = review(&mut request, sources(), &ids).await;
    let (preview, initial) = match outcome {
        Ok((preview, initial)) => (preview, initial),
        Err(error) => return Ok(request.finish(Err(error))),
    };
    if !initial
        .iter()
        .all(|row| matches!(row.lifecycle_status, 1 | 3) && row.executed_at_seconds.is_none())
    {
        return Err(
            "No verified pre-execution baseline was captured for a terminal proposal.".into(),
        );
    }
    let version = preview.report.manifest.registry_version;
    // Deduplicate renewed requests for the same immutable pin and ordered payloads.
    let actions: Vec<_> = initial
        .iter()
        .map(|row| (row.id, row.function, row.payload_hash))
        .collect();
    let id = sha256(&encode_one((version, actions)).expect("baseline identity"));
    let preview = request.finish(Ok(preview));
    if let Err(error) = preview.outcome {
        return Ok(LiveResponse {
            registry_version: preview.registry_version,
            outcome: Err(error),
            receipts: preview.receipts,
            usage: preview.usage,
        });
    }
    let now = time();
    let usage = preview.usage.clone();
    let receipts = preview.receipts.clone();
    let reference = BASELINES.with_borrow_mut(|rows| {
        let reference = |saved: &SavedBaseline| BaselineReference {
            id, initial: saved.initial.clone(),
            final_observations: saved.preview.outcome.as_ref().expect("verified baseline")
                .report.manifest.proposals.clone(),
            expires_at: saved.expires_at, registry_version: version,
        };
        if let Some(V1(active)) = rows.get(&id)
            && active.expires_at > now
        {
            return Ok(reference(&active));
        }
        let expired: Vec<_> = rows.iter().filter(|row| row.value().0.expires_at <= now)
            .map(|row| *row.key()).collect();
        for key in expired {
            rows.remove(&key);
        }
        if rows.len() >= CAPACITY {
            return Err("The reviewer continuation store is full. Existing verified baselines are retained.");
        }
        let saved = SavedBaseline { expires_at: now + RETENTION, initial, preview };
        if encode_one(&saved).expect("baseline encoding").len() > ENTRY_BYTES {
            return Err("The verified baseline exceeds the continuation size allowance.");
        }
        let result = reference(&saved);
        rows.insert(id, V1(saved));
        Ok(result)
    })?;
    Ok(LiveResponse {
        registry_version: Some(version),
        outcome: Ok(reference),
        receipts,
        usage,
    })
}

fn baseline(id: Hash) -> Result<SavedBaseline, String> {
    BASELINES
        .with_borrow(|rows| rows.get(&id))
        .map(|row| row.0)
        .filter(|row| row.expires_at > time())
        .ok_or_else(|| {
            "The original verified baseline is unavailable or the continuation window expired."
                .into()
        })
}

fn selection(
    baseline: &SavedBaseline,
    scenario: ScenarioId,
    subnet: Principal,
    step: u8,
    require_after: bool,
) -> Result<(DetailComparisonInput, BTreeSet<Principal>), String> {
    let live = baseline
        .preview
        .outcome
        .as_ref()
        .map_err(|_| "Invalid stored baseline.")?;
    let scenario = live
        .report
        .scenarios
        .iter()
        .find(|row| row.id == scenario)
        .ok_or("The original baseline has no such scenario.")?;
    let view = scenario
        .subnets
        .get(&subnet)
        .ok_or("The original baseline has no such subnet.")?;
    let index = usize::from(step.checked_sub(1).ok_or("Invalid comparison step.")?);
    let after = view
        .after_steps
        .get(index)
        .ok_or("Invalid comparison step.")?
        .as_ref();
    if require_after && after.is_none() {
        return Err("The selected comparison has no modeled after-state.".into());
    }
    let rules = live
        .subnet_rules
        .as_deref()
        .unwrap_or_default()
        .iter()
        .find(|row| row.subnet == subnet)
        .ok_or("Applicable subnet rules are unavailable.")?;
    let incoming: BTreeSet<_> = scenario.steps[..=index]
        .iter()
        .flat_map(|row| {
            match &row.requested {
                MembershipAction::Add { subnet: target, .. }
                | MembershipAction::Change { subnet: target, .. }
                    if *target == subnet =>
                {
                    requested_nodes(&row.requested).0
                }
                _ => &[],
            }
            .iter()
            .copied()
        })
        .collect();
    if incoming.len() > NODE_LIMIT {
        return Err("Incoming-node scope exceeds the existing node allowance.".into());
    }
    Ok((
        DetailComparisonInput {
            registry_version: live.report.manifest.registry_version,
            subnet,
            preview_revision: live.report.revision,
            before: view.baseline.members.clone(),
            after: after.unwrap_or(&view.baseline).members.clone(),
            kind: rules.kind,
            nodes: BTreeMap::new(),
            operators: BTreeMap::new(),
            data_centers: BTreeMap::new(),
        },
        incoming,
    ))
}

#[ic_cdk::query]
fn captured_membership_baseline(id: Hash) -> Result<LiveResponse<LiveReview>, String> {
    Ok(baseline(id)?.preview)
}

#[ic_cdk::update]
async fn enrich_membership_baseline(
    id: Hash,
    scenario: ScenarioId,
    subnet: Principal,
    step: u8,
) -> Result<LiveResponse<CapturedComparison>, String> {
    let saved = baseline(id)?;
    let (mut input, _) = selection(&saved, scenario, subnet, step, true)?;
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    request.version = Some(input.registry_version);
    let source = sources().registry;
    let mut graph = RegistryGraph::default();
    let resolved = graph
        .resolve(
            &mut resolver(&mut request, source, input.registry_version),
            input.before.iter().chain(&input.after).copied().collect(),
            None,
        )
        .await;
    match resolved {
        Ok(()) => {}
        Err(ExecutionError::Source(error)) => return Ok(request.finish(Err(error))),
        Err(ExecutionError::Session(error)) => return Err(error),
    }
    input.nodes = graph.nodes;
    input.operators = graph.operators;
    input.data_centers = graph.data_centers;
    let bytes = encode_one(&input).expect("pinned comparison input encoding");
    if bytes.len() > detail::COMPARISON_INPUT_BYTES {
        return Ok(request.finish(Err(LiveError::SourceBytes)));
    }
    let version = input.registry_version;
    let comparison = detail::calculate_with_digest(input, sha256(&bytes))?;
    let role = policy::observe_role(&mut request, source, version).await;
    let final_receipt_start = request.receipts.len() as u32;
    let final_verification = Ok(saved
        .preview
        .outcome
        .as_ref()
        .expect("verified baseline")
        .report
        .manifest
        .proposals
        .clone());
    Ok(request.finish(Ok(CapturedComparison {
        preview: saved.preview,
        initial: saved.initial,
        execution: VerifiedMembershipExecution {
            comparison,
            comparison_input: bytes,
            role,
            final_verification,
            final_receipt_start,
        },
    })))
}

fn resolver(request: &mut Request, source: Principal, version: u64) -> Resolver<'_> {
    Resolver {
        request,
        source,
        version,
        chunks: BTreeMap::new(),
        pinned: true,
    }
}

#[ic_cdk::update]
async fn check_captured_incoming_assignments(
    id: Hash,
    scenario: ScenarioId,
    subnet: Principal,
    step: u8,
) -> Result<LiveResponse<IncomingCoverage>, String> {
    let (input, incoming) = selection(&baseline(id)?, scenario, subnet, step, false)?;
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    request.version = Some(input.registry_version);
    let mut resolver = resolver(&mut request, sources().registry, input.registry_version);
    let outcome = verify_assignments(&mut resolver, incoming, subnet).await;
    Ok(request.finish(outcome))
}

pub(super) async fn verify_assignments(
    resolver: &mut Resolver<'_>,
    incoming: BTreeSet<Principal>,
    target: Principal,
) -> Result<IncomingCoverage, LiveError> {
    if incoming.is_empty() {
        return Ok(IncomingCoverage {
            listed: 0,
            checked: 0,
            missing_subnets: vec![],
            assignments: vec![],
        });
    }
    let consensus = boundary::assignments(resolver, &incoming).await?;
    let nodes = resolver
        .read(
            incoming.iter().copied().map(RecordKey::Node).collect(),
            review_records::node,
        )
        .await?;
    let roles = resolver
        .read(
            incoming
                .iter()
                .copied()
                .map(RecordKey::ApiBoundary)
                .collect(),
            review_records::boundary,
        )
        .await?;
    let assignments = incoming
        .into_iter()
        .zip(nodes)
        .zip(roles)
        .map(|((id, node), role)| {
            let assigned = &consensus.assignments[&id];
            let result = if matches!(node, Record::Unavailable { .. })
                || matches!(role, Record::Unavailable { .. })
            {
                IncomingAssignment::Incomplete
            } else {
                match (node.value().is_some(), role.value().is_some(), assigned) {
                    (true, false, Assignment::ConsensusSubnet(subnet)) if *subnet == target => {
                        IncomingAssignment::TargetSubnet
                    }
                    (true, false, Assignment::ConsensusSubnet(subnet)) => {
                        IncomingAssignment::OtherSubnet(*subnet)
                    }
                    (true, true, Assignment::CheckedAbsent) => IncomingAssignment::ApiBoundary,
                    (true, false, Assignment::CheckedAbsent) => {
                        IncomingAssignment::RegisteredUnassigned
                    }
                    (false, false, Assignment::CheckedAbsent) => IncomingAssignment::Absent,
                    (_, _, Assignment::Incomplete) => IncomingAssignment::Incomplete,
                    _ => IncomingAssignment::Inconsistent,
                }
            };
            (id, result)
        })
        .collect();
    Ok(IncomingCoverage {
        listed: consensus.listed,
        checked: consensus.checked,
        missing_subnets: consensus.missing_subnets,
        assignments,
    })
}
