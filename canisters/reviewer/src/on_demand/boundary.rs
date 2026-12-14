//! On-demand evidence for the network-wide API Boundary role pool.
use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
    net::{Ipv4Addr, Ipv6Addr},
};

use candid::{CandidType, Principal, encode_one};
use ic_cdk::api::time;
use ic_stable_structures::StableBTreeMap;
use nexus_domain::{Hash, sha256};
use nexus_ic_sources::{
    decode_candid,
    governance::{self, BoundaryAction, ProposalInfo},
    projection::{Details, Endpoint, RecordKey},
};
use nexus_review_engine::{
    DataCenter, MembershipComparison, Node, Operator, ProposalEvidence, Record, TopologyEvidence,
    compare_boundary_pool, listed_subnets,
};
use serde::Deserialize;

use super::{
    LiveError, LiveReceipt, LiveResponse, NODE_LIMIT, ProposalText, Request, RequestGuard, SECOND,
    check_proposal,
    detail::{ExecutionError, RegistryGraph},
    registry::{Resolver, observed_head},
    source_error,
};
use crate::{
    Sources, review_records,
    store::{self, Memory, V1},
};

#[derive(CandidType)]
struct RosterRequest {}

#[derive(Deserialize, CandidType)]
struct RosterId {
    id: Option<Principal>,
}

#[derive(CandidType)]
enum BoundaryPool {
    ApiBoundary,
}

#[derive(Clone, CandidType)]
struct BoundaryNode {
    metadata: Node,
    domain: Option<String>,
    http: Option<Endpoint>,
    ipv4: Option<String>,
}

#[derive(CandidType, Deserialize)]
struct FailureObservation {
    failure_reason: Option<FailureReason>,
}

#[derive(CandidType, Deserialize)]
struct FailureReason {
    error_message: String,
}

#[derive(CandidType, Deserialize)]
struct BoundaryProposal {
    evidence: ProposalEvidence,
    text: ProposalText,
    nodes: Vec<Principal>,
    payload: Vec<u8>,
    version: Option<String>,
    failure: Option<String>,
}

#[derive(Clone, CandidType)]
pub(super) enum Assignment {
    ConsensusSubnet(Principal),
    CheckedAbsent,
    Incomplete,
}

#[derive(CandidType)]
pub(super) struct AssignmentCoverage {
    pub(super) listed: u32,
    pub(super) checked: u32,
    pub(super) assignments: BTreeMap<Principal, Assignment>,
    pub(super) missing_subnets: Vec<Principal>,
}

#[derive(CandidType)]
struct PoolEvidence {
    pool: BoundaryPool,
    registry_version: u64,
    roster_observation: u64,
    roster: Vec<Principal>,
    roles: BTreeMap<Principal, Record<String>>,
    nodes: BTreeMap<Principal, Record<BoundaryNode>>,
    operators: BTreeMap<Principal, Record<Operator>>,
    data_centers: BTreeMap<String, Record<DataCenter>>,
    assignments: Option<AssignmentCoverage>,
    elected_versions: BTreeMap<String, Record<()>>,
}

#[derive(CandidType, Debug, PartialEq, Eq)]
enum Issue {
    DuplicateInstruction(Principal),
    AlreadyBoundary(Principal),
    MissingBoundaryRole(Principal),
    MissingNode(Principal),
    DomainRequired(Principal),
    DuplicateDomain(Principal, Principal),
    InvalidHttpIpv6(Principal),
    InvalidIpv4(Principal),
    ConsensusAssignment(Principal, Principal),
    UncheckedAssignment(Principal),
    UnelectedVersion(String),
    UnavailableVersion(String),
    EarlierProposalInapplicable,
}

impl Issue {
    fn uncertain(&self) -> bool {
        matches!(
            self,
            Self::UncheckedAssignment(_) | Self::UnavailableVersion(_)
        )
    }
}

#[derive(CandidType)]
struct BoundaryStep {
    proposal: u64,
    issues: Vec<Issue>,
    comparison: Option<MembershipComparison>,
    configured_versions: BTreeMap<Principal, String>,
}

#[derive(CandidType)]
struct Scenario {
    order: Vec<u64>,
    steps: Vec<BoundaryStep>,
}

#[derive(CandidType)]
pub struct BoundaryReview {
    proposals: Vec<BoundaryProposal>,
    pool: Option<PoolEvidence>,
    current: Option<MembershipComparison>,
    scenarios: Vec<Scenario>,
    input_hash: Option<Hash>,
    calculation_input: Option<Vec<u8>>,
    final_verification: Option<Result<Vec<ProposalEvidence>, LiveError>>,
}

#[cfg(feature = "prepared-results")]
impl BoundaryReview {
    pub(super) fn matches_preparation(&self, id: u64, action: Option<(i32, Hash)>) -> bool {
        matches!(self.proposals.as_slice(), [proposal]
            if proposal.evidence.id == id && proposal.evidence.lifecycle_status == 1
            && Some((proposal.evidence.function, proposal.evidence.payload_hash)) == action)
    }

    pub(super) fn publication_ready(&self) -> bool {
        self.final_verification.as_ref().is_some_and(Result::is_ok)
            && self
                .scenarios
                .first()
                .and_then(|scenario| scenario.steps.first())
                .is_some_and(|step| step.issues.is_empty() && step.comparison.is_some())
    }
}

const CHECKPOINT_RETENTION: u64 = 14 * 24 * 60 * 60 * SECOND;
const CHECKPOINT_CAPACITY: u64 = 64;
const CHECKPOINT_BYTES: usize = 192 * 1024;

#[derive(CandidType, Deserialize)]
struct BoundaryCheckpoint {
    expires_at: u64,
    registry_version: u64,
    roster_observation: u64,
    roster: Vec<Principal>,
    proposals: Vec<BoundaryProposal>,
    receipts: Vec<LiveReceipt>,
}

#[derive(CandidType)]
pub struct BoundaryReference {
    id: Hash,
    registry_version: u64,
    expires_at: u64,
    roster: Vec<Principal>,
    roster_observation: u64,
    initial: Vec<ProposalEvidence>,
    payloads: Vec<Vec<u8>>,
    receipts: Vec<LiveReceipt>,
}

thread_local! {
    // Independent append-only memory ID; deployed Membership continuations use 23.
    static BOUNDARY_BASELINES: RefCell<StableBTreeMap<Hash, V1<BoundaryCheckpoint>, Memory>> =
        RefCell::new(StableBTreeMap::init(store::memory(24)));
}

impl BoundaryCheckpoint {
    fn reference(&self, id: Hash) -> BoundaryReference {
        BoundaryReference {
            id,
            registry_version: self.registry_version,
            expires_at: self.expires_at,
            roster: self.roster.clone(),
            roster_observation: self.roster_observation,
            initial: self
                .proposals
                .iter()
                .map(|row| row.evidence.clone())
                .collect(),
            payloads: self
                .proposals
                .iter()
                .map(|row| row.payload.clone())
                .collect(),
            receipts: self.receipts.clone(),
        }
    }
}

fn sources() -> Sources {
    if cfg!(feature = "local-fixtures") {
        store::config().sources
    } else {
        Sources::canonical()
    }
}

fn open_before_execution(proposals: &[BoundaryProposal]) -> bool {
    proposals.iter().all(|row| {
        matches!(row.evidence.lifecycle_status, 1 | 3) && row.evidence.executed_at_seconds.is_none()
    })
}

fn valid_selection(ids: &[u64]) -> bool {
    ids.len() <= 2 && !ids.contains(&0) && (ids.len() != 2 || ids[0] != ids[1])
}

#[ic_cdk::query]
fn boundary_request_busy() -> bool {
    super::BUSY_UNTIL.get() > time()
}

#[ic_cdk::update]
async fn capture_boundary_baseline(
    ids: Vec<u64>,
) -> Result<LiveResponse<Option<BoundaryReference>>, String> {
    if ids.is_empty() || !valid_selection(&ids) {
        return Err("Select one or two distinct positive proposal IDs.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let sources = sources();
    let outcome = async {
        let proposals = read_proposals(&mut request, sources.governance, &ids).await?;
        if !open_before_execution(&proposals) {
            // Let the existing review path report terminal lifecycle, without assigning a roster.
            return Ok(None);
        }
        let (registry_version, roster_observation, roster) =
            read_roster(&mut request, sources.registry).await?;
        let checkpoint = BoundaryCheckpoint {
            expires_at: time() + CHECKPOINT_RETENTION,
            registry_version,
            roster_observation,
            roster,
            proposals,
            receipts: request.receipts.clone(),
        };
        let actions: Vec<_> = checkpoint
            .proposals
            .iter()
            .map(|row| {
                (
                    row.evidence.id,
                    row.evidence.function,
                    row.evidence.payload_hash,
                )
            })
            .collect();
        let id = sha256(
            &encode_one((registry_version, &checkpoint.roster, actions))
                .expect("checkpoint identity"),
        );
        if encode_one(&checkpoint).expect("checkpoint encoding").len() > CHECKPOINT_BYTES {
            return Err(LiveError::ResultLimit);
        }
        BOUNDARY_BASELINES.with_borrow_mut(|rows| {
            let now = time();
            if now >= request.deadline {
                return Err(LiveError::Deadline);
            }
            if let Some(V1(saved)) = rows.get(&id)
                && saved.expires_at > now
            {
                return Ok(Some(saved.reference(id)));
            }
            let expired: Vec<_> = rows
                .iter()
                .filter(|row| row.value().0.expires_at <= now)
                .map(|row| *row.key())
                .collect();
            for key in expired {
                rows.remove(&key);
            }
            if rows.len() >= CHECKPOINT_CAPACITY {
                return Err(source_error(
                    roster_observation,
                    "Boundary checkpoint store is full. Existing checkpoints are retained.",
                ));
            }
            let reference = checkpoint.reference(id);
            rows.insert(id, V1(checkpoint));
            Ok(Some(reference))
        })
    }
    .await;
    Ok(request.finish(outcome))
}

#[ic_cdk::update]
async fn resume_boundary_review(id: Hash) -> Result<LiveResponse<BoundaryReview>, String> {
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let checkpoint = BOUNDARY_BASELINES
        .with_borrow(|rows| rows.get(&id))
        .map(|row| row.0)
        .filter(|row| row.expires_at > time())
        .ok_or("The original Boundary roster checkpoint is unavailable or expired.")?;
    request.version = Some(checkpoint.registry_version);
    // This is a new, empty request. The retained receipt IDs remain unchanged.
    if let Err(error) = request.reuse_receipts(&checkpoint.receipts) {
        return Ok(request.finish(Err(error)));
    }
    let outcome = complete(
        &mut request,
        sources(),
        checkpoint.proposals,
        checkpoint.registry_version,
        checkpoint.roster_observation,
        checkpoint.roster,
    )
    .await;
    Ok(request.finish(outcome))
}

#[ic_cdk::update]
async fn api_boundary_review(ids: Vec<u64>) -> Result<LiveResponse<BoundaryReview>, String> {
    if !valid_selection(&ids) {
        return Err("Select up to two distinct positive proposal IDs.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let outcome = review(&mut request, sources(), &ids).await;
    Ok(request.finish(outcome))
}

/// Observe current Governance lifecycle without opening or rebasing a Registry comparison.
#[ic_cdk::update]
async fn boundary_proposal_lifecycle(
    ids: Vec<u64>,
) -> Result<LiveResponse<Vec<ProposalEvidence>>, String> {
    if ids.is_empty() || !valid_selection(&ids) {
        return Err("Select one or two distinct positive proposal IDs.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let outcome = read_proposals(&mut request, sources().governance, &ids)
        .await
        .map(|rows| rows.into_iter().map(|row| row.evidence).collect());
    Ok(request.finish(outcome))
}

async fn read_proposals(
    request: &mut Request,
    governance_id: Principal,
    ids: &[u64],
) -> Result<Vec<BoundaryProposal>, LiveError> {
    let replies = request
        .read(
            governance_id,
            "get_proposal_info",
            ids.iter()
                .map(|id| (id.to_string(), encode_one(id).expect("proposal id")))
                .collect(),
        )
        .await?;
    ids.iter()
        .copied()
        .zip(replies)
        .map(|(id, reply)| {
            let raw = reply
                .body
                .map_err(|reason| source_error(reply.id, reason))?;
            let info = decode_candid::<Option<ProposalInfo>>(&raw)
                .map_err(|e| source_error(reply.id, e))?
                .filter(|row| row.id.as_ref().is_some_and(|p| p.id == id))
                .ok_or_else(|| source_error(reply.id, "The requested proposal is unavailable."))?;
            let executable = info
                .executable()
                .ok_or_else(|| source_error(reply.id, "No executable Boundary proposal."))?;
            let (nodes, version) = match governance::boundary_action(executable)
                .map_err(|e| source_error(reply.id, e))?
            {
                Some(BoundaryAction::Add { nodes, version }) => (nodes, Some(version)),
                Some(BoundaryAction::Remove { nodes }) => (nodes, None),
                _ => {
                    return Err(source_error(
                        reply.id,
                        "Only Boundary membership functions 43 and 44 are supported.",
                    ));
                }
            };
            if nodes.len() > NODE_LIMIT || version.as_ref().is_some_and(|v| v.len() > 256) {
                return Err(LiveError::CallLimit);
            }
            if nodes.iter().any(|id| !valid_identity(*id)) {
                return Err(source_error(
                    reply.id,
                    "An instruction contains an invalid node identity.",
                ));
            }
            let evidence = ProposalEvidence {
                id,
                observation: reply.id,
                observed_at_nanos: reply.observed_at,
                raw_hash: reply.hash.expect("successful reply hash"),
                payload_hash: sha256(&executable.payload),
                decoder: "on-demand-boundary-v1".into(),
                function: executable.nns_function,
                lifecycle_status: info.status,
                proposed_at_seconds: (info.proposal_timestamp_seconds != 0)
                    .then_some(info.proposal_timestamp_seconds),
                executed_at_seconds: (info.executed_timestamp_seconds != 0)
                    .then_some(info.executed_timestamp_seconds),
            };
            let failure = if info.status == 5 {
                decode_candid::<Option<FailureObservation>>(&raw)
                    .ok()
                    .flatten()
                    .and_then(|row| row.failure_reason)
                    .map(|error| cap(error.error_message, 2048))
            } else {
                None
            };
            if executable.payload.len() > 64 * 1024 {
                return Err(LiveError::ResultLimit);
            }
            let payload = executable.payload.clone();
            let proposal = info.proposal.expect("executable proposal");
            let truncated = proposal.summary.len() > 30_000;
            let text = ProposalText {
                id,
                title: proposal.title.map(|s| cap(s, 1024)),
                summary: cap(proposal.summary, 30_000),
                truncated,
            };
            Ok(BoundaryProposal {
                evidence,
                text,
                nodes,
                payload,
                version,
                failure,
            })
        })
        .collect()
}

fn cap(mut text: String, bytes: usize) -> String {
    text.truncate(text.floor_char_boundary(bytes.min(text.len())));
    text
}

fn valid_identity(id: Principal) -> bool {
    !id.as_slice().is_empty() && id != Principal::anonymous()
}

fn decode_roster(bytes: &[u8], observation: u64) -> Result<Vec<Principal>, LiveError> {
    let rows = decode_candid::<Result<Vec<RosterId>, String>>(bytes)
        .and_then(|result| result)
        .map_err(|reason| source_error(observation, reason))?;
    if rows.len() > NODE_LIMIT {
        return Err(LiveError::CallLimit);
    }
    let mut ids = BTreeSet::new();
    for row in rows {
        let id = row.id.filter(|id| valid_identity(*id)).ok_or_else(|| {
            source_error(
                observation,
                "Boundary roster contains an invalid or missing node identity.",
            )
        })?;
        if !ids.insert(id) {
            return Err(source_error(
                observation,
                "Boundary roster contains a duplicate node identity.",
            ));
        }
    }
    Ok(ids.into_iter().collect())
}

async fn read_roster(
    request: &mut Request,
    source: Principal,
) -> Result<(u64, u64, Vec<Principal>), LiveError> {
    let first = observed_head(request, source).await?;
    #[cfg(feature = "prepared-results")]
    if request.prepared_pin.is_some_and(|pin| pin != first) {
        return Err(source_error(
            request.receipts.last().expect("Registry head receipt").id,
            "The unversioned Boundary roster is unavailable at the original Registry pin.",
        ));
    }
    let response = request
        .one(
            source,
            "get_api_boundary_node_ids",
            "Network-wide API Boundary role roster".into(),
            encode_one(RosterRequest {}).expect("roster request"),
        )
        .await?;
    let roster = decode_roster(
        &response
            .body
            .map_err(|reason| source_error(response.id, reason))?,
        response.id,
    )?;
    let last = observed_head(request, source).await?;
    if first != last {
        request.version = None;
        return Err(source_error(
            response.id,
            "Registry advanced across the Boundary roster read. Retry for a fresh exact pin.",
        ));
    }
    request.version = Some(first);
    Ok((first, response.id, roster))
}

#[cfg(feature = "prepared-spike")]
#[ic_cdk::update]
async fn prepared_spike_boundary_roster(
    pin: Option<u64>,
) -> Result<LiveResponse<Vec<Principal>>, String> {
    crate::require_controller()?;
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    request.prepared_pin = pin;
    let roster = read_roster(&mut request, super::capture::sources().registry)
        .await
        .map(|(_, _, roster)| roster);
    Ok(request.finish(roster))
}

fn project_node(details: Details) -> Option<BoundaryNode> {
    let metadata = review_records::node(details.clone())?;
    match details {
        Details::Node {
            domain, http, ipv4, ..
        } => Some(BoundaryNode {
            metadata,
            domain,
            http,
            ipv4,
        }),
        _ => None,
    }
}

pub(super) async fn assignments(
    resolver: &mut Resolver<'_>,
    incoming: &BTreeSet<Principal>,
) -> Result<AssignmentCoverage, LiveError> {
    let roster = resolver
        .read(vec![RecordKey::SubnetList], review_records::roster)
        .await?
        .remove(0);
    let listed = listed_subnets(&roster).map_err(LiveError::InvalidEvidence)?;
    let rows = resolver
        .read(
            listed.iter().copied().map(RecordKey::Subnet).collect(),
            review_records::subnet,
        )
        .await?;
    let mut assigned = BTreeMap::new();
    let mut missing = Vec::new();
    for (subnet, row) in listed.iter().zip(rows) {
        let Some(row) = row.value() else {
            missing.push(*subnet);
            continue;
        };
        for node in row.members.iter().filter(|id| incoming.contains(id)) {
            if assigned
                .insert(*node, Assignment::ConsensusSubnet(*subnet))
                .is_some()
            {
                return Err(LiveError::InvalidEvidence(
                    nexus_review_engine::ReviewError::InvalidTopology,
                ));
            }
        }
    }
    let default = if missing.is_empty() {
        Assignment::CheckedAbsent
    } else {
        Assignment::Incomplete
    };
    for id in incoming {
        assigned.entry(*id).or_insert_with(|| default.clone());
    }
    Ok(AssignmentCoverage {
        listed: listed.len() as u32,
        checked: (listed.len() - missing.len()) as u32,
        assignments: assigned,
        missing_subnets: missing,
    })
}

pub(super) async fn review(
    request: &mut Request,
    sources: Sources,
    ids: &[u64],
) -> Result<BoundaryReview, LiveError> {
    let proposals = read_proposals(request, sources.governance, ids).await?;
    if !open_before_execution(&proposals) {
        return Ok(BoundaryReview {
            proposals,
            pool: None,
            current: None,
            scenarios: vec![],
            input_hash: None,
            calculation_input: None,
            final_verification: None,
        });
    }
    let (version, observation, roster) = read_roster(request, sources.registry).await?;
    complete(request, sources, proposals, version, observation, roster).await
}

async fn complete(
    request: &mut Request,
    sources: Sources,
    proposals: Vec<BoundaryProposal>,
    version: u64,
    observation: u64,
    roster: Vec<Principal>,
) -> Result<BoundaryReview, LiveError> {
    let ids: Vec<_> = proposals.iter().map(|row| row.evidence.id).collect();
    let mut resolver = Resolver {
        request,
        source: sources.registry,
        version,
        chunks: BTreeMap::new(),
        pinned: true,
    };
    let scope: BTreeSet<_> = roster
        .iter()
        .copied()
        .chain(proposals.iter().flat_map(|row| row.nodes.iter().copied()))
        .collect();
    if scope.len() > NODE_LIMIT {
        return Err(LiveError::CallLimit);
    }
    let roles = resolver
        .read(
            scope.iter().copied().map(RecordKey::ApiBoundary).collect(),
            |detail| match detail {
                Details::ApiBoundary { configured_version } => Some(configured_version),
                _ => None,
            },
        )
        .await?;
    let roles: BTreeMap<_, _> = scope.iter().copied().zip(roles).collect();
    for &id in &scope {
        let expected = roster.binary_search(&id).is_ok();
        let row = &roles[&id];
        if row.value().is_some() != expected || matches!(row, Record::Unavailable { .. }) {
            return Err(source_error(
                observation,
                format!(
                    "Pinned Boundary role evidence disagrees with the roster or is unavailable for {id}."
                ),
            ));
        }
    }

    let nodes = resolver
        .read(
            scope.iter().copied().map(RecordKey::Node).collect(),
            project_node,
        )
        .await?;
    let nodes: BTreeMap<_, _> = scope.iter().copied().zip(nodes).collect();
    for &id in &scope {
        let row = &nodes[&id];
        if (roster.binary_search(&id).is_ok() && row.value().is_none())
            || matches!(row, Record::Unavailable { .. })
        {
            return Err(source_error(
                observation,
                format!("Required pinned registered-node evidence is unavailable for {id}."),
            ));
        }
    }
    let mut graph = RegistryGraph {
        nodes: nodes
            .iter()
            .map(|(id, row)| (*id, row.clone().map(|value| value.metadata)))
            .collect(),
        ..RegistryGraph::default()
    };
    graph
        .resolve_locations(&mut resolver, None)
        .await
        .map_err(|error| match error {
            ExecutionError::Source(error) => error,
            ExecutionError::Session(_) => unreachable!("no cross-request context"),
        })?;
    let incoming: BTreeSet<_> = proposals
        .iter()
        .filter(|p| p.version.is_some())
        .flat_map(|p| p.nodes.iter().copied())
        .collect();
    let assignments = if incoming.is_empty() {
        None
    } else {
        Some(assignments(&mut resolver, &incoming).await?)
    };
    let versions: BTreeSet<_> = proposals
        .iter()
        .filter_map(|p| p.version.clone())
        .filter(|v| !v.is_empty())
        .collect();
    let versions_rows = resolver
        .read(
            versions
                .iter()
                .cloned()
                .map(RecordKey::ReplicaVersion)
                .collect(),
            |details| matches!(details, Details::ReplicaVersion { .. }).then_some(()),
        )
        .await?;
    let elected_versions = versions.into_iter().zip(versions_rows).collect();
    let topology = TopologyEvidence {
        nodes: &graph.nodes,
        operators: &graph.operators,
        data_centers: &graph.data_centers,
    };
    let current = compare_boundary_pool(&topology, &roster, &roster);
    let initial = roster
        .iter()
        .map(|id| (*id, roles[id].value().expect("checked role").clone()))
        .collect();
    let mut scenarios = vec![];
    if !proposals.is_empty() {
        for order in if proposals.len() == 2 {
            vec![vec![0, 1], vec![1, 0]]
        } else {
            vec![vec![0]]
        } {
            scenarios.push(simulate(
                &order,
                &proposals,
                &initial,
                &nodes,
                assignments.as_ref(),
                &elected_versions,
                &topology,
            ));
        }
    }
    let pool = PoolEvidence {
        pool: BoundaryPool::ApiBoundary,
        registry_version: version,
        roster_observation: observation,
        roster,
        roles,
        nodes,
        operators: graph.operators,
        data_centers: graph.data_centers,
        assignments,
        elected_versions,
    };
    let calculation_input = encode_one((
        &pool,
        proposals
            .iter()
            .map(|p| (&p.evidence, &p.nodes, &p.version))
            .collect::<Vec<_>>(),
    ))
    .map_err(|_| LiveError::ResultLimit)?;
    if calculation_input.len() > 256 * 1024 {
        return Err(LiveError::ResultLimit);
    }
    let input_hash = sha256(&calculation_input);
    let final_verification = if ids.is_empty() {
        None
    } else {
        Some(
            async {
                let fresh = read_proposals(request, sources.governance, &ids).await?;
                for (before, after) in proposals.iter().zip(&fresh) {
                    check_proposal(&before.evidence, &after.evidence)?;
                }
                Ok(fresh.into_iter().map(|row| row.evidence).collect())
            }
            .await,
        )
    };
    Ok(BoundaryReview {
        proposals,
        pool: Some(pool),
        current: Some(current),
        scenarios,
        input_hash: Some(input_hash),
        calculation_input: Some(calculation_input),
        final_verification,
    })
}

fn simulate(
    order: &[usize],
    proposals: &[BoundaryProposal],
    initial: &BTreeMap<Principal, String>,
    nodes: &BTreeMap<Principal, Record<BoundaryNode>>,
    assignments: Option<&AssignmentCoverage>,
    versions: &BTreeMap<String, Record<()>>,
    topology: &TopologyEvidence<'_>,
) -> Scenario {
    let mut pool = initial.clone();
    let mut blocked = false;
    let baseline: Vec<_> = initial.keys().copied().collect();
    let mut steps = vec![];
    for &index in order {
        let proposal = &proposals[index];
        let mut proposed = pool.clone();
        let mut issues = vec![];
        let mut distinct = BTreeSet::new();
        if blocked {
            issues.push(Issue::EarlierProposalInapplicable);
        } else {
            for &id in &proposal.nodes {
                if !distinct.insert(id) {
                    // The add mutation explicitly rejects duplicates. The remove mutation
                    // checks each deletion against the same pre-mutation Registry state.
                    if proposal.version.is_some() {
                        issues.push(Issue::DuplicateInstruction(id));
                    }
                    continue;
                }
                if let Some(version) = &proposal.version {
                    if proposed.insert(id, version.clone()).is_some() {
                        issues.push(Issue::AlreadyBoundary(id));
                    }
                    match assignments.and_then(|a| a.assignments.get(&id)) {
                        Some(Assignment::ConsensusSubnet(subnet)) => {
                            issues.push(Issue::ConsensusAssignment(id, *subnet))
                        }
                        Some(Assignment::CheckedAbsent) => {}
                        Some(Assignment::Incomplete) | None => {
                            issues.push(Issue::UncheckedAssignment(id))
                        }
                    }
                } else if proposed.remove(&id).is_none() {
                    issues.push(Issue::MissingBoundaryRole(id));
                }
            }
            if let Some(version) = &proposal.version {
                match versions.get(version) {
                    Some(Record::Present { .. }) => {}
                    Some(Record::Unavailable { .. }) => {
                        issues.push(Issue::UnavailableVersion(version.clone()))
                    }
                    _ => issues.push(Issue::UnelectedVersion(version.clone())),
                }
            }
            let mut domains = BTreeMap::new();
            for &id in proposed.keys() {
                let Some(node) = nodes.get(&id).and_then(Record::value) else {
                    issues.push(Issue::MissingNode(id));
                    continue;
                };
                if let Some(domain) = &node.domain {
                    if let Some(other) = domains.insert(domain, id) {
                        issues.push(Issue::DuplicateDomain(other, id));
                    }
                } else {
                    issues.push(Issue::DomainRequired(id));
                }
                if node
                    .http
                    .as_ref()
                    .is_none_or(|endpoint| endpoint.ip.parse::<Ipv6Addr>().is_err())
                {
                    issues.push(Issue::InvalidHttpIpv6(id));
                }
                if node
                    .ipv4
                    .as_ref()
                    .is_some_and(|ip| ip.parse::<Ipv4Addr>().is_err())
                {
                    issues.push(Issue::InvalidIpv4(id));
                }
            }
        }
        // An uncertain step may show its proposed distribution but cannot advance
        // a later simulated step or be exported as an eligible verified review.
        let comparison = issues.iter().all(Issue::uncertain).then(|| {
            compare_boundary_pool(
                topology,
                &baseline,
                &proposed.keys().copied().collect::<Vec<_>>(),
            )
        });
        let configured_versions = if comparison.is_some() {
            proposed.clone()
        } else {
            pool.clone()
        };
        if issues.is_empty() {
            pool = proposed;
        } else {
            blocked = true;
        }
        steps.push(BoundaryStep {
            proposal: proposal.evidence.id,
            issues,
            comparison,
            configured_versions,
        });
    }
    Scenario {
        order: order.iter().map(|i| proposals[*i].evidence.id).collect(),
        steps,
    }
}
