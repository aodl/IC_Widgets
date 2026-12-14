//! A finite public Governance observation, independent of the Registry pin.
use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
};

use candid::{CandidType, Principal, encode_one};
use nexus_domain::{Hash, MembershipAction, sha256};
use nexus_ic_sources::{
    decode_candid,
    governance::{self, Action, BoundaryAction, ProposalInfo},
    subnet_operations::{self, MERGE_SUBNETS, UPDATE_SUBNET},
};
use nexus_review_engine::requested_nodes;
use serde::Deserialize;

use super::{
    LiveError, LiveReceipt, LiveResponse, NODE_LIMIT, ProposalText, Request, RequestGuard, SECOND,
    proposal_instructions,
};
use crate::{Sources, store};

const PAGE_LIMIT: usize = 14;
pub(super) const HYDRATION_LIMIT: usize = 72;
const MATCH_LIMIT: usize = 256;
const PROJECTED_REFERENCE_LIMIT: usize = 512;
const OBSERVATION_LIFETIME: u64 = 120 * SECOND;
const OBSERVATION_TEXT_BYTES: usize = 1024 * 1024;
const OBSERVATION_REFERENCES: usize = 16_384;

#[derive(Default)]
struct PendingEvidence {
    rows: Vec<PendingProposal>,
    text_bytes: usize,
    references: usize,
    too_large: bool,
}

struct PendingProposal {
    id: u64,
    observed_at: u64,
    text: Vec<String>,
    executable: References,
}

impl PendingEvidence {
    fn retain(&mut self, id: u64, observed_at: u64, text: Vec<String>, refs: &References) {
        self.text_bytes += text.iter().map(String::len).sum::<usize>();
        self.references += refs.len();
        if self.text_bytes > OBSERVATION_TEXT_BYTES || self.references > OBSERVATION_REFERENCES {
            self.too_large = true;
        }
        if !self.too_large {
            self.rows.push(PendingProposal {
                id,
                observed_at,
                text,
                executable: refs
                    .iter()
                    .copied()
                    .filter(|(_, role)| *role != NodeReferenceRole::Textual)
                    .collect(),
            });
        }
    }
}

struct RecentObservation {
    sources: (Principal, Principal),
    version: Option<u64>,
    window: (u64, u64),
    evidence: PendingEvidence,
    activity: LiveSubnetActivity,
    receipts: Vec<LiveReceipt>,
}

thread_local! {
    static RECENT: RefCell<Option<RecentObservation>> = const { RefCell::new(None) };
}

#[cfg(feature = "local-fixtures")]
pub(super) fn reset_fixture_cache() {
    RECENT.set(None);
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Ord, PartialOrd, CandidType, Deserialize)]
pub enum ActivityLifecycle {
    Open,
    AdoptedPendingExecution,
    Other,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Ord, PartialOrd, CandidType, Deserialize)]
pub enum NodeReferenceRole {
    Incoming,
    Outgoing,
    NewSubnetMember,
    RegistryRemoval,
    BoundaryAddition,
    BoundaryRemoval,
    BoundaryVersionTarget,
    Textual,
    RecoveryReplacement,
    HostosVersionTarget,
}

#[derive(Clone, Debug, CandidType, Deserialize)]
pub struct ActivityProposal {
    pub id: u64,
    pub topic: i32,
    pub function: Option<i32>,
    pub review_kind: Option<super::subnet_operations::ProposalReviewKind>,
    pub reward_status: Option<i32>,
    pub motion: bool,
    pub title: Option<String>,
    pub lifecycle: ActivityLifecycle,
    pub observed_at: u64,
    pub target_subnet: Option<Principal>,
    pub targets: Option<Vec<Principal>>,
    pub unresolved: Option<bool>,
    pub decision: Option<i32>,
    pub voting_open: Option<bool>,
    pub deadline: Option<u64>,
    pub executed_at: Option<u64>,
}

#[derive(Clone, Debug, CandidType, Deserialize)]
pub struct ActivityMatch {
    pub node: Principal,
    pub proposal: u64,
    pub requested_role: NodeReferenceRole,
    pub other: u64,
    pub other_role: NodeReferenceRole,
}

#[derive(Clone, Debug, Default, CandidType, Deserialize)]
pub struct ActivityCoverage {
    pub pages: u32,
    pub pagination_complete: bool,
    pub oldest_listed: Option<u64>,
    pub open_listed: u32,
    pub adopted_listed: u32,
    pub hydrated: u32,
    pub changed_lifecycle: u32,
    pub textual_checked: u32,
    pub executable_decoded: u32,
    pub unsupported_actions: u32,
    pub missing_payloads: u32,
    pub malformed_payloads: u32,
    pub omitted_matches: u32,
    pub issues: Vec<String>,
}

#[derive(Clone, Debug, CandidType, Deserialize)]
pub struct LiveSubnetActivity {
    pub coverage: ActivityCoverage,
    pub complete: bool,
    pub proposals: Vec<ActivityProposal>,
    pub matches: Vec<ActivityMatch>,
    pub subnets: Option<Vec<Principal>>,
    pub voting_pagination_complete: Option<bool>,
    pub registry_complete: Option<bool>,
    pub registry_memberships_checked: Option<u32>,
    pub voting_issues: Option<Vec<String>>,
    pub requested_instructions: Option<Vec<(u64, i32, Hash)>>,
    pub truncated_proposals: Option<Vec<u64>>,
    pub node_projection: Option<NodeProjection>,
    pub observation_window: Option<(u64, u64)>,
    pub retained_lifecycle: Option<Vec<ActivityProposal>>,
}

pub type RequestedReference = (u64, Principal, NodeReferenceRole);

#[derive(Clone, Debug, CandidType, Deserialize)]
pub struct NodeProjection {
    requested: Vec<RequestedReference>,
    matches: Vec<ActivityMatch>,
    omitted_matches: u32,
}

pub(super) fn lifecycle(info: &ProposalInfo) -> Option<ActivityLifecycle> {
    if info.executed_timestamp_seconds > 0 || info.failed_timestamp_seconds.unwrap_or(0) > 0 {
        return None;
    }
    match info.status {
        1 => Some(ActivityLifecycle::Open),
        3 => Some(ActivityLifecycle::AdoptedPendingExecution),
        _ => None,
    }
}

type References = BTreeSet<(Principal, NodeReferenceRole)>;

#[derive(CandidType, Deserialize)]
struct NodesPayload {
    node_ids: Vec<Principal>,
}

#[derive(CandidType, Deserialize)]
struct RecoveryPayload {
    subnet_id: Principal,
    replacement_nodes: Option<Vec<Principal>>,
}

fn membership_roles(action: &MembershipAction, refs: &mut References) {
    let (incoming, outgoing) = requested_nodes(action);
    refs.extend(incoming.iter().map(|&id| (id, NodeReferenceRole::Incoming)));
    refs.extend(outgoing.iter().map(|&id| (id, NodeReferenceRole::Outgoing)));
}

fn supported_function(function: i32) -> bool {
    matches!(
        function,
        1 | 2
            | 6
            | 13
            | 18
            | 31
            | 41
            | 43
            | 44
            | 46
            | 47
            | 51
            | governance::SPLIT_SUBNET_FUNCTION
            | UPDATE_SUBNET
            | MERGE_SUBNETS
    )
}

fn executable(
    info: &ProposalInfo,
    refs: &mut References,
) -> Result<Option<Option<Principal>>, String> {
    let Some(action) = info.proposal.as_ref().and_then(|p| p.action.as_ref()) else {
        return Ok(None);
    };
    let Action::ExecuteNnsFunction(action) = action else {
        return Ok(None);
    };
    if let Some(operation) = governance::membership(action)? {
        let subnet = match &operation {
            MembershipAction::Add { subnet, .. } | MembershipAction::Change { subnet, .. } => {
                Some(*subnet)
            }
            MembershipAction::Remove { .. } => None,
        };
        membership_roles(&operation, refs);
        return Ok(Some(subnet));
    }
    if let Some(split) = governance::split_subnet(action)? {
        // The existing role describes membership of a newly created subnet.
        // The function identifies allocation during a split for consumers.
        refs.extend(
            split
                .destination_node_ids
                .into_iter()
                .map(|id| (id, NodeReferenceRole::NewSubnetMember)),
        );
        return Ok(Some(Some(split.source_subnet_id)));
    }
    if let Some(operation) = subnet_operations::subnet_operation(action)? {
        return Ok(Some(operation.subnets().first().copied()));
    }
    if let Some(operation) = governance::boundary_action(action)? {
        let (nodes, role) = match operation {
            BoundaryAction::Add { nodes, .. } => (nodes, NodeReferenceRole::BoundaryAddition),
            BoundaryAction::Remove { nodes } => (nodes, NodeReferenceRole::BoundaryRemoval),
            BoundaryAction::LegacyVersion { nodes, .. }
            | BoundaryAction::DeployVersion { nodes, .. } => {
                (nodes, NodeReferenceRole::BoundaryVersionTarget)
            }
        };
        refs.extend(nodes.into_iter().map(|id| (id, role)));
        return Ok(Some(None));
    }
    if action.nns_function == 6 {
        let payload: RecoveryPayload = decode_candid(&action.payload)?;
        refs.extend(
            payload
                .replacement_nodes
                .unwrap_or_default()
                .into_iter()
                .map(|id| (id, NodeReferenceRole::RecoveryReplacement)),
        );
        return Ok(Some(Some(payload.subnet_id)));
    }
    let role = match action.nns_function {
        1 => NodeReferenceRole::NewSubnetMember,
        18 => NodeReferenceRole::RegistryRemoval,
        41 | 51 => NodeReferenceRole::HostosVersionTarget,
        _ => return Ok(None),
    };
    let NodesPayload { node_ids } = decode_candid(&action.payload)?;
    refs.extend(node_ids.into_iter().map(|id| (id, role)));
    Ok(Some(None))
}

fn textual(text: &str, targets: &BTreeMap<String, Principal>, refs: &mut References) {
    for word in text.split(|c: char| !(c.is_ascii_alphanumeric() || c == '-')) {
        if word.len() < 8 || word.len() > 63 {
            continue;
        }
        if let Some(&id) = targets.get(&word.to_ascii_lowercase()) {
            refs.insert((id, NodeReferenceRole::Textual));
        }
    }
}

#[ic_cdk::update]
async fn subnet_activity(
    selected: Vec<u64>,
    requested_nodes: Option<Vec<RequestedReference>>,
) -> Result<LiveResponse<LiveSubnetActivity>, String> {
    activity(selected, requested_nodes, false, Vec::new()).await
}

#[ic_cdk::update]
async fn subnet_activity_cached(
    selected: Vec<u64>,
    requested_nodes: Option<Vec<RequestedReference>>,
) -> Result<LiveResponse<LiveSubnetActivity>, String> {
    activity(selected, requested_nodes, true, Vec::new()).await
}

#[ic_cdk::update]
async fn subnet_activity_overview(
    retained: Vec<u64>,
) -> Result<LiveResponse<LiveSubnetActivity>, String> {
    if retained.len() > 8
        || retained.contains(&0)
        || retained.iter().collect::<BTreeSet<_>>().len() != retained.len()
    {
        return Err("Select at most eight distinct retained proposal identities.".into());
    }
    activity(Vec::new(), None, false, retained).await
}

async fn activity(
    selected: Vec<u64>,
    requested_nodes: Option<Vec<RequestedReference>>,
    prefer_recent: bool,
    retained: Vec<u64>,
) -> Result<LiveResponse<LiveSubnetActivity>, String> {
    if selected.len() > 2
        || selected.contains(&0)
        || selected.iter().collect::<BTreeSet<_>>().len() != selected.len()
    {
        return Err("Select up to two distinct positive proposal IDs.".into());
    }
    let projection = requested_nodes.unwrap_or_default();
    if projection.len() > PROJECTED_REFERENCE_LIMIT
        || projection
            .iter()
            .map(|row| row.1)
            .collect::<BTreeSet<_>>()
            .len()
            > NODE_LIMIT
        || projection
            .iter()
            .map(|row| row.0)
            .collect::<BTreeSet<_>>()
            .len()
            > 2
        || projection.iter().any(|(id, _, role)| {
            *id == 0
                || !matches!(
                    role,
                    NodeReferenceRole::Incoming
                        | NodeReferenceRole::Outgoing
                        | NodeReferenceRole::BoundaryAddition
                        | NodeReferenceRole::BoundaryRemoval
                )
                || (!selected.is_empty() && !selected.contains(id))
        })
    {
        return Err("The discovery node filter is invalid or exceeds the supported size.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let sources = if cfg!(feature = "local-fixtures") {
        store::config().sources
    } else {
        Sources::canonical()
    };
    let source_key = (sources.governance, sources.registry);
    if prefer_recent
        && (selected.is_empty() || !projection.is_empty())
        && let Some(outcome) = RECENT.with_borrow(|cache| {
            let cached = cache.as_ref().filter(|cached| {
                cached.sources == source_key
                    && request.started_at.saturating_sub(cached.window.1) < OBSERVATION_LIFETIME
            })?;
            Some(reuse_observation(
                &mut request,
                cached,
                &selected,
                &projection,
            ))
        })
    {
        return Ok(request.finish(outcome));
    }
    let retain = selected.is_empty() && projection.is_empty();
    let mut evidence = PendingEvidence::default();
    let outcome = observe(
        &mut request,
        sources,
        &selected,
        projection,
        retain.then_some(&mut evidence),
    )
    .await;
    if !retained.is_empty() {
        let mut outcome = match outcome {
            Ok(outcome) => outcome,
            Err(error) => return Ok(request.finish(Err(error))),
        };
        let missing = retained
            .into_iter()
            .filter(|id| !outcome.proposals.iter().any(|row| row.id == *id))
            .collect::<Vec<_>>();
        outcome.retained_lifecycle =
            Some(observe_retained_lifecycle(&mut request, sources.governance, missing).await);
        return Ok(request.finish(Ok(outcome)));
    }
    let response = request.finish(outcome);
    if retain
        && !evidence.too_large
        && let Ok(activity) = &response.outcome
        && activity.coverage.pagination_complete
        && activity.voting_pagination_complete == Some(true)
        && activity.registry_complete == Some(true)
        && activity.coverage.issues.is_empty()
        && activity.voting_issues.as_ref().is_none_or(|issues| {
            issues
                .iter()
                .all(|issue| issue.starts_with("Decided voting rows:"))
        })
    {
        RECENT.with_borrow_mut(|cache| {
            *cache = Some(RecentObservation {
                sources: source_key,
                version: response.registry_version,
                window: (response.usage.started_at, response.usage.finished_at),
                evidence,
                activity: activity.clone(),
                receipts: response.receipts.clone(),
            })
        });
    }
    Ok(response)
}

async fn observe_retained_lifecycle(
    request: &mut Request,
    governance: Principal,
    ids: Vec<u64>,
) -> Vec<ActivityProposal> {
    if ids.is_empty() {
        return Vec::new();
    }
    let Ok(replies) = request
        .read(
            governance,
            "get_proposal_info",
            ids.iter()
                .map(|id| (id.to_string(), encode_one(id).expect("proposal ID")))
                .collect(),
        )
        .await
    else {
        return Vec::new();
    };
    ids.into_iter()
        .zip(replies)
        .filter_map(|(id, reply)| {
            let info = decode_candid::<Option<ProposalInfo>>(&reply.body.ok()?).ok()??;
            if info.id.map(|proposal| proposal.id) != Some(id) {
                return None;
            }
            let function = info.executable().map(|action| action.nns_function);
            Some(ActivityProposal {
                id,
                function,
                topic: info.topic,
                motion: false,
                review_kind: None,
                reward_status: info.reward_status,
                title: None,
                target_subnet: None,
                targets: None,
                unresolved: None,
                lifecycle: lifecycle(&info).unwrap_or(ActivityLifecycle::Other),
                observed_at: reply.observed_at,
                decision: Some(info.status),
                voting_open: info.reward_status.map(|reward| reward == 1),
                deadline: info.deadline_timestamp_seconds,
                executed_at: (info.executed_timestamp_seconds != 0)
                    .then_some(info.executed_timestamp_seconds),
            })
        })
        .collect()
}

#[derive(CandidType, Deserialize)]
pub struct ObservedPurpose {
    pub proposal: ProposalText,
    pub observed_at: u64,
}

/// Presentation only. Membership and publication continue to verify directly
/// against Governance and do not consume this query or its results.
#[ic_cdk::query]
fn observed_proposal_purpose(id: u64) -> Option<ObservedPurpose> {
    let sources = if cfg!(feature = "local-fixtures") {
        store::config().sources
    } else {
        Sources::canonical()
    };
    RECENT.with_borrow(|cache| {
        let cached = cache.as_ref().filter(|cached| {
            cached.sources == (sources.governance, sources.registry)
                && ic_cdk::api::time().saturating_sub(cached.window.1) < OBSERVATION_LIFETIME
        })?;
        let row = cached.evidence.rows.iter().find(|row| row.id == id)?;
        let [title, summary, ..] = row.text.as_slice() else {
            return None;
        };
        let cap = |text: &str, limit: usize| {
            let end = (0..=text.len().min(limit))
                .rev()
                .find(|&i| text.is_char_boundary(i))
                .unwrap();
            text[..end].to_owned()
        };
        Some(ObservedPurpose {
            proposal: ProposalText {
                id,
                title: (!title.is_empty()).then(|| cap(title, 1024)),
                summary: cap(summary, 30_000),
                truncated: summary.len() > 30_000,
            },
            observed_at: row.observed_at,
        })
    })
}

fn reuse_observation(
    request: &mut Request,
    cached: &RecentObservation,
    selected: &[u64],
    projection: &[RequestedReference],
) -> Result<LiveSubnetActivity, LiveError> {
    request.reuse_receipts(&cached.receipts)?;
    request.version = cached.version;
    let mut activity = cached.activity.clone();
    activity.observation_window = Some(cached.window);
    if !selected.is_empty() {
        // Match the existing scoped result. The wider observation retains its
        // original coverage and receipts, but no Registry association is asserted.
        request.version = None;
        activity
            .proposals
            .retain(|row| row.lifecycle != ActivityLifecycle::Other);
        activity.subnets = None;
        activity.registry_complete = None;
        activity.registry_memberships_checked = None;
        activity.voting_pagination_complete = None;
        activity.voting_issues = None;
        activity.matches.clear();
        activity.coverage.omitted_matches = 0;
        activity.requested_instructions = Some(vec![]);
        activity.truncated_proposals = Some(vec![]);
        activity.complete = complete(&activity.coverage);
    }
    if !projection.is_empty() {
        let requested = projection_index(projection);
        let targets = requested
            .values()
            .flatten()
            .map(|&(id, _)| (id.to_text(), id))
            .collect();
        let mut index = BTreeMap::<Principal, Vec<(u64, NodeReferenceRole)>>::new();
        for row in &cached.evidence.rows {
            let mut refs = row.executable.clone();
            for field in &row.text {
                textual(field, &targets, &mut refs);
            }
            for (node, role) in refs {
                index.entry(node).or_default().push((row.id, role));
            }
        }
        let (matches, _, omitted_matches) = match_references(requested, &index);
        activity.node_projection = Some(NodeProjection {
            requested: projection.to_vec(),
            matches,
            omitted_matches,
        });
    }
    Ok(activity)
}

fn projection_index(projection: &[RequestedReference]) -> BTreeMap<u64, References> {
    let mut indexed = BTreeMap::<u64, References>::new();
    for &(proposal, node, role) in projection {
        indexed.entry(proposal).or_default().insert((node, role));
    }
    indexed
}

async fn observe(
    request: &mut Request,
    sources: Sources,
    selected: &[u64],
    projection: Vec<RequestedReference>,
    mut retain: Option<&mut PendingEvidence>,
) -> Result<LiveSubnetActivity, LiveError> {
    let source = sources.governance;
    let mut coverage = ActivityCoverage::default();
    let mut requested = BTreeMap::<u64, References>::new();
    let mut instructions = Vec::new();
    let read_selected = if projection.is_empty() { selected } else { &[] };
    for (evidence, info) in proposal_instructions(request, source, read_selected).await? {
        let refs = requested.entry(evidence.id).or_default();
        let action = info.executable().expect("observed executable");
        let malformed = |_| {
            LiveError::InvalidEvidence(nexus_review_engine::ReviewError::MalformedPayload {
                id: evidence.id,
                observation: evidence.observation,
            })
        };
        if let Some(operation) = governance::membership(action).map_err(malformed)? {
            membership_roles(&operation, refs);
        } else if let Some(split) = governance::split_subnet(action).map_err(malformed)? {
            refs.extend(
                split
                    .destination_node_ids
                    .into_iter()
                    .map(|id| (id, NodeReferenceRole::NewSubnetMember)),
            );
        } else {
            return Err(LiveError::InvalidEvidence(
                nexus_review_engine::ReviewError::UnsupportedAction {
                    id: evidence.id,
                    observation: evidence.observation,
                    function: Some(evidence.function),
                },
            ));
        }
        instructions.push((evidence.id, evidence.function, evidence.payload_hash));
    }
    let (pending_scan, voting_scan) = discover(request, source, selected.is_empty()).await;
    let mut listed = pending_scan.rows;
    coverage.pages = pending_scan.pages;
    coverage.oldest_listed = pending_scan.before;
    coverage.pagination_complete = pending_scan.complete;
    coverage.issues = pending_scan.issues;
    let pending: BTreeSet<_> = listed.keys().copied().collect();
    let mut voting_coverage = ActivityCoverage::default();
    let voting_pagination_complete = voting_scan.map(|scan| {
        for (id, row) in scan.rows {
            if listed.get(&id).is_none_or(|known| row.1 >= known.1) {
                listed.insert(id, row);
            }
        }
        voting_coverage.issues = scan.issues;
        scan.complete
    });
    for (row, _) in listed.values() {
        match lifecycle(row) {
            Some(ActivityLifecycle::Open) => coverage.open_listed += 1,
            Some(ActivityLifecycle::AdoptedPendingExecution) => coverage.adopted_listed += 1,
            _ => {}
        }
    }
    // Hydrate once per potentially incomplete proposal, irrespective of how
    // many nodes or subnets will consume the observation.
    let hydrate: Vec<_> = listed
        .iter()
        .rev()
        .filter(|(_, (row, _))| {
            row.proposal.as_ref().is_none_or(|p| p.action.is_none())
                || row
                    .executable()
                    .is_some_and(|a| supported_function(a.nns_function) && a.payload.is_empty())
        })
        .map(|(&id, _)| id)
        .collect();
    let needs_hydration: BTreeSet<_> = hydrate.iter().copied().collect();
    let mut full = BTreeMap::new();
    for batch in hydrate.chunks(8).take(HYDRATION_LIMIT / 8) {
        let replies = request
            .read(
                source,
                "get_proposal_info",
                batch
                    .iter()
                    .map(|&id| (id.to_string(), encode_one(id).expect("proposal ID")))
                    .collect(),
            )
            .await;
        match replies {
            Ok(replies) => {
                for (&id, reply) in batch.iter().zip(replies) {
                    if let Ok(body) = reply.body
                        && let Ok(Some(info)) = decode_candid::<Option<ProposalInfo>>(&body)
                        && info.id.map(|id| id.id) == Some(id)
                    {
                        if pending.contains(&id) || lifecycle(&info).is_some() {
                            coverage.hydrated += 1;
                        }
                        full.insert(id, (info, reply.observed_at));
                    } else {
                        let issues = if pending.contains(&id) {
                            &mut coverage.issues
                        } else {
                            &mut voting_coverage.issues
                        };
                        issues.push(format!("Proposal #{id} could not be hydrated."));
                    }
                }
            }
            Err(error) => {
                coverage
                    .issues
                    .push(format!("Proposal hydration not admitted: {error:?}"));
                break;
            }
        }
    }
    if hydrate.len() > HYDRATION_LIMIT {
        coverage
            .issues
            .push("Proposal hydration reached the request limit.".into());
    }

    // Only valid untargeted removals need individual subnet membership records.
    // Resolve after hydration so omitted but recoverable actions use the same pin.
    let (subnets, owners, registry_complete, memberships_checked) = if selected.is_empty() {
        let resolve_removals = listed.iter().any(|(id, row)| {
            let info = &full.get(id).unwrap_or(row).0;
            (lifecycle(info).is_some() || info.reward_status == Some(1))
                && info.executable().is_some_and(|action| {
                    action.nns_function == 13
                        && matches!(
                            governance::membership(action),
                            Ok(Some(MembershipAction::Remove { .. }))
                        )
                })
        });
        let (subnets, owners, complete, checked) =
            super::registry::activity_roster(request, sources.registry, resolve_removals).await?;
        (Some(subnets), owners, Some(complete), Some(checked))
    } else {
        (None, BTreeMap::new(), None, None)
    };

    let mut details = Vec::new();
    for (id, row) in listed.into_iter().rev() {
        let hydrated = full.remove(&id);
        let missing_hydration = needs_hydration.contains(&id) && hydrated.is_none();
        let (info, observed_at) = hydrated.unwrap_or(row);
        let relevant = lifecycle(&info);
        let voting_open = info.reward_status == Some(1);
        if relevant.is_none() {
            coverage.changed_lifecycle += u32::from(pending.contains(&id));
            if !selected.is_empty() || !voting_open {
                continue;
            }
        }
        let action_coverage = if relevant.is_some() {
            &mut coverage
        } else {
            &mut voting_coverage
        };
        let lifecycle = relevant.unwrap_or(ActivityLifecycle::Other);
        let mut refs = References::new();
        let function = info.executable().map(|a| a.nns_function);
        let mut target_subnet = None;
        if function.is_some_and(|id| !supported_function(id)) {
            action_coverage.unsupported_actions += 1;
        } else if missing_hydration
            || info
                .proposal
                .as_ref()
                .is_none_or(|row| row.action.is_none())
            || info.executable().is_some_and(|a| a.payload.is_empty())
        {
            action_coverage.missing_payloads += 1;
            action_coverage.issues.push(format!(
                "Proposal #{id} has no available executable payload."
            ));
        } else if !matches!(
            info.proposal.as_ref().and_then(|row| row.action.as_ref()),
            Some(Action::Motion { .. })
        ) {
            match executable(&info, &mut refs) {
                Ok(Some(target)) => {
                    action_coverage.executable_decoded += 1;
                    target_subnet = target;
                }
                Ok(None) => action_coverage.unsupported_actions += 1,
                Err(_) => {
                    action_coverage.malformed_payloads += 1;
                    action_coverage.issues.push(format!(
                        "Proposal #{id} has an undecodable supported payload."
                    ));
                }
            }
        }
        if let Some(action) = info.executable()
            && let Ok(Some(operation)) = governance::membership(action)
            && selected.is_empty()
        {
            membership_roles(&operation, requested.entry(id).or_default());
            instructions.push((id, action.nns_function, sha256(&action.payload)));
        }
        let mut targets = Vec::new();
        let mut unresolved = false;
        if let Some(subnets) = &subnets {
            if matches!(function, Some(UPDATE_SUBNET | MERGE_SUBNETS)) {
                let decoded = info
                    .executable()
                    .and_then(|action| subnet_operations::subnet_operation(action).ok().flatten());
                if let Some(decoded) = decoded {
                    for id in decoded.subnets() {
                        if subnets.contains(&id) {
                            targets.push(id);
                        } else {
                            unresolved = true;
                        }
                    }
                } else {
                    unresolved = true;
                }
            } else if let Some(target) = target_subnet {
                unresolved = !subnets.contains(&target);
                if !unresolved {
                    targets.push(target);
                }
            } else if function == Some(13) {
                let nodes: Vec<_> = refs
                    .iter()
                    .filter(|(_, role)| *role == NodeReferenceRole::Outgoing)
                    .map(|(node, _)| node)
                    .collect();
                unresolved = registry_complete != Some(true) || nodes.is_empty();
                for node in nodes {
                    if let Some(assigned) = owners.get(node) {
                        targets.extend(assigned);
                        unresolved |= assigned.len() != 1;
                    } else {
                        unresolved = true;
                    }
                }
                targets.sort_unstable();
                targets.dedup();
            } else {
                unresolved = matches!(function, Some(2 | 6 | 31));
            }
        }
        details.push((
            ActivityProposal {
                id,
                topic: info.topic,
                function,
                review_kind: info
                    .proposal
                    .as_ref()
                    .and_then(|proposal| proposal.action.as_ref())
                    .filter(|_| !missing_hydration)
                    .map(|_| super::subnet_operations::classify(&info, function)),
                reward_status: info.reward_status,
                motion: matches!(
                    info.proposal.as_ref().and_then(|p| p.action.as_ref()),
                    Some(Action::Motion { .. })
                ),
                lifecycle,
                observed_at,
                target_subnet,
                targets: subnets.as_ref().map(|_| targets),
                unresolved: subnets.as_ref().map(|_| unresolved),
                decision: Some(info.status),
                voting_open: info.reward_status.map(|_| voting_open),
                deadline: info.deadline_timestamp_seconds,
                executed_at: (info.executed_timestamp_seconds != 0)
                    .then_some(info.executed_timestamp_seconds),
                title: info
                    .proposal
                    .as_ref()
                    .and_then(|p| p.title.as_ref())
                    .map(|s| s.chars().take(200).collect()),
            },
            info,
            refs,
        ));
    }
    let projected = projection_index(&projection);
    let targets = requested
        .values()
        .chain(projected.values())
        .flatten()
        .map(|&(id, _)| (id.to_text(), id))
        .collect();
    let mut index = BTreeMap::<Principal, Vec<(u64, NodeReferenceRole)>>::new();
    let mut output = Vec::new();
    for (row, info, mut refs) in details {
        if row.lifecycle != ActivityLifecycle::Other {
            let mut fields = Vec::new();
            if let Some(proposal) = info.proposal {
                coverage.textual_checked += 1;
                fields.push(proposal.title.unwrap_or_default());
                fields.push(proposal.summary);
                if let Some(Action::Motion { motion_text }) = proposal.action {
                    fields.push(motion_text);
                }
            }
            for field in &fields {
                textual(field, &targets, &mut refs);
            }
            if let Some(evidence) = &mut retain {
                evidence.retain(row.id, row.observed_at, fields, &refs);
            }
        }
        if row.lifecycle != ActivityLifecycle::Other {
            for (id, role) in refs {
                index.entry(id).or_default().push((row.id, role));
            }
        }
        output.push(row);
    }
    let (matches, truncated, omitted) = match_references(requested, &index);
    coverage.omitted_matches = omitted;
    let node_projection = (!projection.is_empty()).then(|| {
        let (matches, _, omitted) = match_references(projected, &index);
        NodeProjection {
            requested: projection,
            matches,
            omitted_matches: omitted,
        }
    });
    if voting_coverage.missing_payloads
        + voting_coverage.malformed_payloads
        + voting_coverage.unsupported_actions
        > 0
    {
        voting_coverage.issues.push(format!(
            "Decided voting rows: {} unsupported actions, {} unavailable actions or payloads, {} malformed payloads.",
            voting_coverage.unsupported_actions, voting_coverage.missing_payloads, voting_coverage.malformed_payloads,
        ));
    }
    let complete = complete(&coverage);
    Ok(LiveSubnetActivity {
        coverage,
        complete,
        proposals: output,
        matches,
        subnets,
        voting_pagination_complete,
        registry_complete,
        registry_memberships_checked: memberships_checked,
        retained_lifecycle: None,
        voting_issues: voting_pagination_complete.map(|_| voting_coverage.issues),
        requested_instructions: Some(instructions),
        truncated_proposals: Some(truncated.into_iter().collect()),
        node_projection,
        observation_window: None,
    })
}

fn match_references(
    requested: BTreeMap<u64, References>,
    index: &BTreeMap<Principal, Vec<(u64, NodeReferenceRole)>>,
) -> (Vec<ActivityMatch>, BTreeSet<u64>, u32) {
    let mut matches = Vec::new();
    let mut truncated = BTreeSet::new();
    let mut omitted = 0;
    for (proposal, refs) in requested {
        for (node, requested_role) in refs {
            for &(other, other_role) in index.get(&node).map(Vec::as_slice).unwrap_or_default() {
                if other == proposal {
                    continue;
                }
                if matches.len() >= MATCH_LIMIT {
                    omitted += 1;
                    truncated.insert(proposal);
                } else {
                    matches.push(ActivityMatch {
                        node,
                        proposal,
                        requested_role,
                        other,
                        other_role,
                    });
                }
            }
        }
    }
    (matches, truncated, omitted)
}

pub(super) struct Scan {
    voting: bool,
    before: Option<u64>,
    limit: u32,
    pub(super) pages: u32,
    pub(super) complete: bool,
    stopped: bool,
    pub(super) rows: BTreeMap<u64, (ProposalInfo, u64)>,
    pub(super) issues: Vec<String>,
}

impl Scan {
    pub(super) fn new(voting: bool) -> Self {
        Self {
            voting,
            before: None,
            limit: governance::INITIAL_LIST_LIMIT,
            pages: 0,
            complete: false,
            stopped: false,
            rows: BTreeMap::new(),
            issues: vec![],
        }
    }

    pub(super) fn page(&self) -> (String, Vec<u8>) {
        let mut args = governance::list_request(self.before, true, self.limit);
        let label = if self.voting {
            args.include_reward_status = vec![1];
            "Accepting votes"
        } else {
            args.include_status = vec![1, 3];
            "Open and adopted"
        };
        (
            format!("{label} before {:?}", self.before),
            encode_one(args).expect("Governance discovery arguments"),
        )
    }

    fn receive(&mut self, reply: super::Reply) {
        let rows = match reply.body {
            Ok(body) => governance::decode_page(&body, self.before, self.limit),
            Err(error) => {
                if let Some(limit) = governance::reduced_list_limit(self.limit, &error) {
                    self.limit = limit;
                    return;
                }
                Err(error)
            }
        };
        let rows = match rows {
            Ok(rows) => rows,
            Err(error) => {
                self.fail(format!("Governance page: {error}"));
                return;
            }
        };
        self.pages += 1;
        if rows.is_empty() {
            self.complete = true;
            self.stopped = true;
            return;
        }
        self.before = rows.last().and_then(|row| row.id).map(|id| id.id);
        for row in rows {
            let id = row.id.expect("validated pagination").id;
            self.rows.insert(id, (row, reply.observed_at));
        }
    }

    fn fail(&mut self, issue: String) {
        self.issues.push(issue);
        self.stopped = true;
    }
}

pub(super) async fn discover(
    request: &mut Request,
    source: Principal,
    include_voting: bool,
) -> (Scan, Option<Scan>) {
    let mut pending = Scan::new(false);
    let mut voting = include_voting.then(|| Scan::new(true));
    // Cursors stay sequential within each scan. The two scopes are independent
    // and can share a bounded batch with common cycle and source accounting.
    for _ in 0..PAGE_LIMIT {
        let scans: Vec<_> = std::iter::once(&mut pending)
            .chain(voting.iter_mut())
            .filter(|scan| !scan.stopped)
            .collect();
        if scans.is_empty() {
            break;
        }
        let calls = scans.iter().map(|scan| scan.page()).collect();
        match request.read(source, "list_proposals", calls).await {
            Ok(replies) => {
                for (scan, reply) in scans.into_iter().zip(replies) {
                    scan.receive(reply);
                }
            }
            Err(error) => {
                for scan in scans {
                    scan.fail(format!("Governance page not admitted: {error:?}"));
                }
            }
        }
    }
    for scan in std::iter::once(&mut pending).chain(voting.iter_mut()) {
        if !scan.stopped {
            scan.fail("Governance discovery reached the page limit.".into());
        }
    }
    (pending, voting)
}

fn complete(coverage: &ActivityCoverage) -> bool {
    coverage.pagination_complete
        && coverage.issues.is_empty()
        && coverage.unsupported_actions == 0
        && coverage.missing_payloads == 0
        && coverage.malformed_payloads == 0
        && coverage.omitted_matches == 0
}

#[cfg(test)]
mod tests {
    use super::*;
    use nexus_ic_sources::governance::{ExecuteNnsFunction, Proposal, ProposalId};

    fn candidate(status: i32, executed: u64, action: Action) -> ProposalInfo {
        ProposalInfo {
            id: Some(ProposalId { id: 42 }),
            reward_status: None,
            deadline_timestamp_seconds: None,
            status,
            topic: 3,
            proposal_timestamp_seconds: 5,
            executed_timestamp_seconds: executed,
            failed_timestamp_seconds: None,
            decided_timestamp_seconds: None,
            proposal: Some(Proposal {
                title: None,
                summary: String::new(),
                action: Some(action),
            }),
        }
    }

    #[test]
    fn matches_executable_nodes_and_exact_tokens_as_distinct_roles() {
        let a = Principal::from_slice(&[1, 2, 3, 2]);
        let b = Principal::from_slice(&[2, 3, 4, 2]);
        let mut found = References::new();
        let info = candidate(
            1,
            0,
            Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: 18,
                payload: encode_one(NodesPayload { node_ids: vec![a] }).unwrap(),
            }),
        );
        assert_eq!(executable(&info, &mut found).unwrap(), Some(None));
        let targets = [(a.to_text(), a), (b.to_text(), b)].into_iter().collect();
        textual(
            &format!(
                "({}) prefix-{} {}",
                a.to_text(),
                b.to_text(),
                &b.to_text()[..8]
            ),
            &targets,
            &mut found,
        );
        assert_eq!(
            found,
            [
                (a, NodeReferenceRole::RegistryRemoval),
                (a, NodeReferenceRole::Textual)
            ]
            .into_iter()
            .collect()
        );
    }

    #[test]
    fn execution_and_failure_exclude_adopted_candidates() {
        let row = |status, executed| {
            candidate(
                status,
                executed,
                Action::Motion {
                    motion_text: String::new(),
                },
            )
        };
        assert_eq!(lifecycle(&row(1, 0)), Some(ActivityLifecycle::Open));
        assert_eq!(
            lifecycle(&row(3, 0)),
            Some(ActivityLifecycle::AdoptedPendingExecution)
        );
        assert_eq!(lifecycle(&row(4, 9)), None);
        assert_eq!(lifecycle(&row(3, 9)), None);
        let mut failed = row(3, 0);
        failed.failed_timestamp_seconds = Some(9);
        assert_eq!(lifecycle(&failed), None);
    }

    #[test]
    fn recovery_and_both_hostos_deployments_decode_full_node_ids() {
        let target = Principal::from_slice(&[10, 2]);
        let node = Principal::from_slice(&[11, 2]);
        for function in [6, 41, 51] {
            let payload = if function == 6 {
                encode_one(RecoveryPayload {
                    subnet_id: target,
                    replacement_nodes: Some(vec![node]),
                })
                .unwrap()
            } else {
                encode_one(NodesPayload {
                    node_ids: vec![node],
                })
                .unwrap()
            };
            let row = candidate(
                1,
                0,
                Action::ExecuteNnsFunction(ExecuteNnsFunction {
                    nns_function: function,
                    payload,
                }),
            );
            let mut refs = References::new();
            let expected = if function == 6 {
                NodeReferenceRole::RecoveryReplacement
            } else {
                NodeReferenceRole::HostosVersionTarget
            };
            assert_eq!(
                executable(&row, &mut refs).unwrap(),
                Some((function == 6).then_some(target))
            );
            assert_eq!(refs, BTreeSet::from([(node, expected)]));
        }
    }

    #[test]
    fn executed_proposal_is_excluded_even_when_its_reward_status_accepts_votes() {
        #[derive(CandidType)]
        struct GovernanceReply {
            id: Option<ProposalId>,
            status: i32,
            topic: i32,
            proposal_timestamp_seconds: u64,
            executed_timestamp_seconds: u64,
            reward_status: i32,
        }
        let wire = encode_one(GovernanceReply {
            id: Some(ProposalId { id: 19 }),
            status: 4,
            topic: 7,
            proposal_timestamp_seconds: 5,
            executed_timestamp_seconds: 9,
            reward_status: 1,
        })
        .unwrap();
        let projected: ProposalInfo = decode_candid(&wire).unwrap();
        assert_eq!(lifecycle(&projected), None);
    }

    #[test]
    fn partial_pagination_or_decoding_cannot_report_complete() {
        let mut coverage = ActivityCoverage::default();
        assert!(!complete(&coverage));
        coverage.pagination_complete = true;
        assert!(complete(&coverage));
        coverage.missing_payloads = 1;
        assert!(!complete(&coverage));
        coverage.missing_payloads = 0;
        coverage.unsupported_actions = 1;
        assert!(!complete(&coverage));
    }
}
