//! Bounded, request-local source reads. No archive or collector participates.
mod activity;
mod administration;
mod operator_evidence;
pub use administration::{
    AdministrationBinding, AdministrationObservation, AdministrationRelationships,
    AdministrationSelection,
};
mod assignment;
mod boundary;
mod capture;
pub use capture::{BaselineReference, CapturedComparison, IncomingAssignment, IncomingCoverage};
mod detail;
mod firewall;
mod node_details;
pub use firewall::FirewallCapture;
pub use node_details::NodeDetailsSnapshot;
mod policy;
#[cfg(feature = "prepared-results")]
mod prepared_spike;
#[cfg(feature = "prepared-results")]
pub use prepared_spike::{
    PreparedCatalogue, PreparedObservation, PreparedRead, PreparedSnapshot,
    restore_prepared_certificate,
};
mod registry;
mod split;
pub use split::SplitObservation;
mod subnet_operations;
pub use subnet_operations::ProposalInspection;

use std::{
    cell::{Cell, RefCell},
    collections::BTreeSet,
};

pub use activity::{LiveSubnetActivity, ObservedPurpose, RequestedReference};
pub use boundary::{BoundaryReference, BoundaryReview};
pub use detail::{
    DetailComparisonInput, DetailKeys, DetailRecords, LiveMembershipComparison, LiveSubnetSnapshot,
    VerifiedMembershipExecution,
};
pub use policy::{PolicySnapshot, RegistryRole};

use candid::{CandidType, Principal, encode_one};
use futures_util::future::join_all;
use ic_cdk::{
    api::{
        call_context_instruction_counter, canister_cycle_balance, canister_liquid_cycle_balance,
        msg_caller, time,
    },
    call::Call,
};
use nexus_domain::{Hash, sha256};
use nexus_ic_sources::{
    decode_candid,
    governance::{self, ProposalInfo},
    management::{NodeMetricsHistoryArgs, NodeMetricsHistoryResult, decode_metrics},
};
use nexus_review_engine::{
    Capture, Proposal, ProposalEvidence, Review, ReviewCheck, ReviewError, ReviewInput, ScenarioId,
    ScopeState, analyze, requested_nodes, review_checks,
};
use serde::Deserialize;

use crate::{Sources, budget::FLOOR, store};

const SECOND: u64 = 1_000_000_000;
const DEADLINE: u64 = 120 * SECOND;
const PARALLEL: usize = 8;
const SOURCE_WAIT_SECONDS: u64 = 10;
const CALL_LIMIT: usize = 384;
const SOURCE_BYTES: u64 = 4 * 1024 * 1024;
const RESULT_BYTES: usize = 1024 * 1024;
const NODE_LIMIT: usize = 128;

thread_local! {
    static BUSY_UNTIL: Cell<u64> = const { Cell::new(0) };
    static PUBLIC_UPDATES: RefCell<Allowance> = const { RefCell::new(Allowance::new(96, 30 * SECOND)) };
}

#[derive(Debug, CandidType, Deserialize)]
pub enum LiveError {
    Deadline,
    CycleBalance,
    CallLimit,
    PublicBudget,
    SourceBytes,
    ResultLimit,
    Source {
        observation: u64,
        reason: String,
    },
    InvalidEvidence(ReviewError),
    ProposalChanged {
        id: u64,
        status: i32,
        observation: u64,
    },
}

#[derive(Clone, CandidType, Deserialize)]
pub struct LiveReceipt {
    pub id: u64,
    pub source: Principal,
    pub method: String,
    pub item: String,
    pub argument_hash: Hash,
    pub observed_at: u64,
    pub reply_hash: Option<Hash>,
    pub reply_bytes: u64,
    pub reject: Option<String>,
    pub reused: Option<bool>,
}

#[derive(Clone, CandidType, Deserialize)]
pub struct LiveUsage {
    pub started_at: u64,
    pub finished_at: u64,
    pub calls: u32,
    pub source_bytes: u64,
    pub instructions: u64,
    pub balance_before: u128,
    pub balance_after: u128,
    pub peak_batch_reservation: u128,
    pub cache: Option<CacheUsage>,
}

#[derive(Clone, Default, CandidType, Deserialize)]
pub struct CacheUsage {
    pub record_hits: u32,
    pub record_misses: u32,
    pub reused_receipts: u32,
    pub reused_reply_bytes: u64,
    pub evictions: u32,
    pub retained_record_bytes: u64,
}

#[derive(CandidType, Deserialize)]
pub struct LiveResponse<T> {
    pub registry_version: Option<u64>,
    pub outcome: Result<T, LiveError>,
    pub receipts: Vec<LiveReceipt>,
    pub usage: LiveUsage,
}

#[derive(Debug, CandidType, Deserialize, PartialEq, Eq)]
pub enum CandidateAssignment {
    ListedSubnet(Principal),
    ApiBoundary,
    UnknownOutsideListedSubnets,
    NodeAbsent,
}

#[derive(CandidType, Deserialize)]
pub struct LiveReview {
    pub report: Review,
    /// Listed subnet memberships actually checked.
    pub listed_subnets: u32,
    /// Present for membership previews. The Registry roster may be larger than the checked set.
    pub total_listed_subnets: Option<u32>,
    pub assignments: Vec<(Principal, CandidateAssignment)>,
    pub scopes: Vec<LiveScope>,
    pub proposal_text: Option<Vec<ProposalText>>,
    pub subnet_rules: Option<Vec<SubnetRules>>,
    pub review_context: Option<Hash>,
    pub execution_subnet: Option<Principal>,
    pub review_checks: Option<Vec<ReviewCheck>>,
}

#[derive(CandidType, Deserialize)]
pub struct SubnetRules {
    pub subnet: Principal,
    pub kind: i32,
    pub sev_enabled: bool,
}

#[derive(CandidType, Deserialize)]
pub struct ProposalText {
    pub id: u64,
    pub title: Option<String>,
    pub summary: String,
    pub truncated: bool,
}

#[derive(CandidType, Deserialize)]
pub struct LiveScope {
    pub scenario: ScenarioId,
    pub subnet: Principal,
    pub nodes: Vec<Principal>,
}

#[derive(CandidType, Deserialize)]
pub struct LivePerformance {
    pub subnet: Principal,
    pub start_at_timestamp_nanos: u64,
    pub samples: NodeMetricsHistoryResult,
}

struct Allowance {
    capacity: u64,
    refill_interval: u64,
    available: u64,
    last_refill: Option<u64>,
}

impl Allowance {
    const fn new(capacity: u64, refill_interval: u64) -> Self {
        Self {
            capacity,
            refill_interval,
            available: capacity,
            last_refill: None,
        }
    }

    fn consume(&mut self, now: u64, amount: u64) -> bool {
        self.consume_rate(now, amount, 1)
    }

    fn consume_rate(&mut self, now: u64, amount: u64, rate: u64) -> bool {
        self.consume_preserving(now, amount, rate, 0)
    }

    fn consume_preserving(&mut self, now: u64, amount: u64, rate: u64, reserve: u64) -> bool {
        let last = *self.last_refill.get_or_insert(now);
        let refill = now.saturating_sub(last) / self.refill_interval;
        self.last_refill = Some(last + refill * self.refill_interval);
        self.available = self
            .capacity
            .min(self.available.saturating_add(refill.saturating_mul(rate)));
        if let Some(available) = self
            .available
            .checked_sub(amount)
            .filter(|left| *left >= reserve)
        {
            self.available = available;
            true
        } else {
            false
        }
    }
}

struct RequestGuard(u64);

#[cfg(feature = "prepared-results")]
thread_local! {
    static BACKGROUND_UNTIL: Cell<u64> = const { Cell::new(0) };
    static FOREGROUND_WAIT_UNTIL: Cell<u64> = const { Cell::new(0) };
}

impl RequestGuard {
    fn acquire() -> Result<Self, String> {
        let now = time();
        if BUSY_UNTIL.get() > now {
            #[cfg(feature = "prepared-results")]
            if BACKGROUND_UNTIL.get() > now {
                // Leave time for the existing foreground busy check and one retry.
                FOREGROUND_WAIT_UNTIL.set(now.saturating_add(10 * SECOND));
            }
            return Err("another on-demand request is running".into());
        }
        if canister_liquid_cycle_balance() < FLOOR {
            return Err("The canister has insufficient liquid cycles.".into());
        }
        if !PUBLIC_UPDATES.with_borrow_mut(|budget| budget.consume(now, 1)) {
            return Err(
                "The public request budget is temporarily exhausted. Try again later.".into(),
            );
        }
        let expiry = now.saturating_add(DEADLINE);
        BUSY_UNTIL.set(expiry);
        #[cfg(feature = "prepared-results")]
        FOREGROUND_WAIT_UNTIL.set(0);
        Ok(Self(expiry))
    }

    // Charge an expensive optional acquisition against the shared ingress
    // allowance, preserving enough ordinary admissions for other workflows.
    fn charge_cold_work(amount: u64) -> Result<(), LiveError> {
        if PUBLIC_UPDATES.with_borrow_mut(|budget| budget.consume_preserving(time(), amount, 1, 32))
        {
            Ok(())
        } else {
            Err(LiveError::PublicBudget)
        }
    }

    #[cfg(feature = "prepared-results")]
    fn background(cycle_reservation: u128) -> Result<Self, &'static str> {
        let now = time();
        if BUSY_UNTIL.get() > now || FOREGROUND_WAIT_UNTIL.get() > now {
            return Err("Waiting for interactive review");
        }
        if canister_liquid_cycle_balance() < FLOOR.saturating_add(cycle_reservation) {
            return Err("Waiting for liquid cycle reserve");
        }
        let expiry = now.saturating_add(DEADLINE);
        BUSY_UNTIL.set(expiry);
        BACKGROUND_UNTIL.set(expiry);
        Ok(Self(expiry))
    }
}

impl Drop for RequestGuard {
    fn drop(&mut self) {
        #[cfg(feature = "prepared-results")]
        if BACKGROUND_UNTIL.get() == self.0 {
            BACKGROUND_UNTIL.set(0);
        }
        if BUSY_UNTIL.get() == self.0 {
            BUSY_UNTIL.set(0);
        }
    }
}

// Historical fault fixtures deliberately replace evidence under the same pin.
// Real Registry snapshots are immutable at an exact requested version.
#[cfg(feature = "local-fixtures")]
#[ic_cdk::update(hidden = true, guard = "crate::require_controller")]
fn reset_fixture_evidence_cache() {
    registry::reset_fixture_cache();
    activity::reset_fixture_cache();
}

#[ic_cdk::update]
async fn review_on_demand(ids: Vec<u64>) -> Result<LiveResponse<LiveReview>, String> {
    preview(ids, false).await
}

#[ic_cdk::update]
async fn begin_membership_review(ids: Vec<u64>) -> Result<LiveResponse<LiveReview>, String> {
    if msg_caller() == Principal::anonymous() {
        return Err(
            "A distinct request identity is required for an isolated review session.".into(),
        );
    }
    preview(ids, true).await
}

async fn preview(ids: Vec<u64>, contextual: bool) -> Result<LiveResponse<LiveReview>, String> {
    if !(1..=2).contains(&ids.len()) || ids.contains(&0) || (ids.len() == 2 && ids[0] == ids[1]) {
        return Err("select one or two distinct positive proposal IDs".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let sources = if cfg!(feature = "local-fixtures") {
        store::config().sources
    } else {
        Sources::canonical()
    };
    let mut outcome = review(&mut request, sources, &ids)
        .await
        .map(|(review, _)| review);
    if contextual
        && let Ok(review) = &mut outcome
        && review.report.manifest.proposals.iter().any(|row| {
            matches!(row.lifecycle_status, 1 | 3)
                && row.executed_at_seconds.unwrap_or_default() == 0
        })
    {
        // Include the token in the result-size check before publishing the context.
        review.review_context = Some([0; 32]);
        review.execution_subnet = policy::execution_subnet(
            &review.report,
            review.subnet_rules.as_deref().unwrap_or_default(),
        );
    }
    let mut response = request.finish(outcome);
    if let Ok(review) = &mut response.outcome
        && review.review_context.is_some()
    {
        review.review_context = Some(policy::begin(
            &review.report,
            review.subnet_rules.as_deref().unwrap_or_default(),
        )?);
    }
    Ok(response)
}

#[ic_cdk::update]
async fn node_performance_on_demand(
    subnet: Principal,
    start_at_timestamp_nanos: u64,
    nodes: Option<Vec<Principal>>,
) -> Result<LiveResponse<LivePerformance>, String> {
    const MAX_LOOKBACK: u64 = 60 * 24 * 60 * 60 * SECOND;
    const MAX_FILTER_NODES: usize = 256;
    let now = time();
    if subnet.as_slice().is_empty()
        || start_at_timestamp_nanos > now
        || now - start_at_timestamp_nanos > MAX_LOOKBACK
        || nodes
            .as_ref()
            .is_some_and(|nodes| nodes.len() > MAX_FILTER_NODES)
    {
        return Err("select a subnet, up to 256 nodes and a start within the last 60 days".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let outcome = performance(&mut request, subnet, start_at_timestamp_nanos, nodes).await;
    Ok(request.finish(outcome))
}

async fn review(
    request: &mut Request,
    sources: Sources,
    ids: &[u64],
) -> Result<(LiveReview, Vec<ProposalEvidence>), LiveError> {
    let initial = proposals(request, sources.governance, ids).await?;
    let instructions = initial
        .iter()
        .map(|(proposal, _)| {
            let (adds, removes) = requested_nodes(&proposal.action);
            adds.len() + removes.len()
        })
        .sum::<usize>();
    if instructions > 2 * NODE_LIMIT {
        return Err(LiveError::CallLimit);
    }
    let initial_proposals: Vec<_> = initial
        .iter()
        .map(|(proposal, _)| proposal.clone())
        .collect();
    let (baseline, assignments) =
        registry::resolve(request, sources.registry, &initial_proposals).await?;
    let roster = baseline.roster.value().expect("resolved roster");
    let listed_subnets = roster
        .iter()
        .filter(|id| baseline.subnets.contains_key(id))
        .count() as u32;
    let total_listed_subnets = Some(roster.len() as u32);

    // A status or action can change while Registry reads are in flight.
    let current = proposals(request, sources.governance, ids).await?;
    for ((before, _), (after, _)) in initial.iter().zip(&current) {
        let before = &before.evidence;
        let after = &after.evidence;
        check_proposal(before, after)?;
    }
    let subnet_rules = baseline
        .subnets
        .iter()
        .filter_map(|(&subnet, record)| {
            record.value().map(|row| SubnetRules {
                subnet,
                kind: row.kind,
                sev_enabled: row.sev_enabled,
            })
        })
        .collect();
    let (current, proposal_text): (Vec<_>, Vec<_>) = current.into_iter().unzip();
    let input = ReviewInput::build_membership(
        baseline,
        current
            .into_iter()
            .map(|p| Capture::Full(Box::new(p)))
            .collect(),
    )
    .map_err(LiveError::InvalidEvidence)?;
    let report = analyze(&input);
    let unseen_assignments = assignments
        .iter()
        .filter_map(|(node, assignment)| {
            (Some(listed_subnets) != total_listed_subnets
                && *assignment == CandidateAssignment::UnknownOutsideListedSubnets)
                .then_some(*node)
        })
        .collect();
    let checks = review_checks(&report, &unseen_assignments);
    let mut scopes = vec![];
    for scenario in &report.scenarios {
        for &subnet in scenario.subnets.keys() {
            if let ScopeState::Resolved(scope) = report.scope(scenario.id, subnet) {
                scopes.push(LiveScope {
                    scenario: scenario.id,
                    subnet,
                    nodes: scope.nodes().keys().copied().collect(),
                });
            }
        }
    }
    Ok((
        LiveReview {
            report,
            listed_subnets,
            total_listed_subnets,
            assignments,
            scopes,
            proposal_text: Some(proposal_text),
            subnet_rules: Some(subnet_rules),
            review_context: None,
            execution_subnet: None,
            review_checks: Some(checks),
        },
        initial.into_iter().map(|(row, _)| row.evidence).collect(),
    ))
}

fn check_proposal(before: &ProposalEvidence, after: &ProposalEvidence) -> Result<(), LiveError> {
    if before.lifecycle_status != after.lifecycle_status
        || before.executed_at_seconds != after.executed_at_seconds
        || before.proposed_at_seconds != after.proposed_at_seconds
        || before.function != after.function
        || before.payload_hash != after.payload_hash
    {
        return Err(LiveError::ProposalChanged {
            id: after.id,
            status: after.lifecycle_status,
            observation: after.observation,
        });
    }
    Ok(())
}

async fn proposals(
    request: &mut Request,
    source: Principal,
    ids: &[u64],
) -> Result<Vec<(Proposal, ProposalText)>, LiveError> {
    proposal_instructions(request, source, ids)
        .await?
        .into_iter()
        .map(|(evidence, info)| {
            let id = evidence.id;
            let unsupported = || {
                LiveError::InvalidEvidence(ReviewError::UnsupportedAction {
                    id,
                    observation: evidence.observation,
                    function: Some(evidence.function),
                })
            };
            let action = governance::membership(info.executable().expect("observed executable"))
                .map_err(|_| {
                    LiveError::InvalidEvidence(ReviewError::MalformedPayload {
                        id,
                        observation: evidence.observation,
                    })
                })?
                .ok_or_else(unsupported)?;
            let proposal = Proposal { evidence, action };
            let text = info.proposal.expect("executable proposal");
            fn cap(mut text: String, limit: usize) -> String {
                if text.len() > limit {
                    let end = (0..=limit)
                        .rev()
                        .find(|&index| text.is_char_boundary(index))
                        .expect("start of string");
                    text.truncate(end);
                }
                text
            }
            let truncated = text.summary.len() > 30_000;
            Ok((
                proposal,
                ProposalText {
                    id,
                    title: text.title.map(|title| cap(title, 1024)),
                    summary: cap(text.summary, 30_000),
                    truncated,
                },
            ))
        })
        .collect()
}

async fn proposal_instructions(
    request: &mut Request,
    source: Principal,
    ids: &[u64],
) -> Result<Vec<(ProposalEvidence, ProposalInfo)>, LiveError> {
    let replies = request
        .read(
            source,
            "get_proposal_info",
            ids.iter()
                .map(|id| (id.to_string(), encode_one(id).expect("proposal ID")))
                .collect(),
        )
        .await?;
    ids.iter()
        .zip(replies)
        .map(|(&id, reply)| {
            let raw = reply
                .body
                .map_err(|reason| source_error(reply.id, reason))?;
            let info = decode_candid::<Option<ProposalInfo>>(&raw)
                .map_err(|err| source_error(reply.id, err))?
                .ok_or(LiveError::InvalidEvidence(ReviewError::MissingProposal(id)))?;
            if info.id.map(|p| p.id) != Some(id) {
                return Err(LiveError::InvalidEvidence(ReviewError::InvalidCapture(id)));
            }
            let executable = info.executable();
            let unsupported = || {
                LiveError::InvalidEvidence(ReviewError::UnsupportedAction {
                    id,
                    observation: reply.id,
                    function: executable.map(|action| action.nns_function),
                })
            };
            let executable = executable.ok_or_else(unsupported)?;
            let evidence = ProposalEvidence {
                id,
                observation: reply.id,
                observed_at_nanos: reply.observed_at,
                raw_hash: reply.hash.expect("successful reply hash"),
                payload_hash: sha256(&executable.payload),
                decoder: "on-demand-governance-v1".into(),
                function: executable.nns_function,
                lifecycle_status: info.status,
                proposed_at_seconds: (info.proposal_timestamp_seconds > 0)
                    .then_some(info.proposal_timestamp_seconds),
                executed_at_seconds: (info.executed_timestamp_seconds > 0)
                    .then_some(info.executed_timestamp_seconds),
            };
            Ok((evidence, info))
        })
        .collect()
}

async fn performance(
    request: &mut Request,
    subnet: Principal,
    start: u64,
    nodes: Option<Vec<Principal>>,
) -> Result<LivePerformance, LiveError> {
    let args = NodeMetricsHistoryArgs {
        subnet_id: subnet,
        start_at_timestamp_nanos: start,
    };
    let reply = request
        .one(
            Principal::management_canister(),
            "node_metrics_history",
            subnet.to_text(),
            encode_one(args).expect("metrics args"),
        )
        .await?;
    let data = reply
        .body
        .map_err(|reason| source_error(reply.id, reason))?;
    let mut samples = decode_metrics(&data, start).map_err(|err| source_error(reply.id, err))?;
    let nodes = nodes.map(|nodes| nodes.into_iter().collect::<BTreeSet<_>>());
    for sample in &mut samples {
        let mut seen = BTreeSet::new();
        if sample
            .node_metrics
            .iter()
            .any(|row| !seen.insert(row.node_id))
        {
            return Err(source_error(reply.id, "duplicate counter rows for a node"));
        }
        if let Some(nodes) = &nodes {
            sample
                .node_metrics
                .retain(|row| nodes.contains(&row.node_id));
        }
    }
    Ok(LivePerformance {
        subnet,
        start_at_timestamp_nanos: start,
        samples,
    })
}

struct Reply {
    id: u64,
    observed_at: u64,
    hash: Option<Hash>,
    body: Result<Vec<u8>, String>,
}

#[cfg(feature = "prepared-results")]
#[derive(Clone, CandidType, Deserialize)]
pub struct PreparedSourceReply {
    pub observation: u64,
    pub argument: Vec<u8>,
    pub reply: Option<Vec<u8>>,
}

#[cfg(feature = "prepared-results")]
#[derive(Default)]
struct PreparedSourceArchive {
    bytes: usize,
    overflow: bool,
    replies: Vec<PreparedSourceReply>,
}

#[cfg(feature = "prepared-results")]
impl PreparedSourceArchive {
    fn record(&mut self, reply: PreparedSourceReply) {
        const WIRE_BYTES: usize = 192 * 1024;
        if self.overflow {
            return;
        }
        self.bytes += reply.argument.len() + reply.reply.as_ref().map_or(0, Vec::len);
        if self.bytes > WIRE_BYTES {
            self.replies.clear();
            self.overflow = true;
        } else {
            self.replies.push(reply);
        }
    }

    fn lookup(&self, observation: u64) -> Option<&PreparedSourceReply> {
        let index = self
            .replies
            .binary_search_by_key(&observation, |row| row.observation)
            .ok()?;
        self.replies.get(index)
    }
}

struct Request {
    started_at: u64,
    deadline: u64,
    balance_before: u128,
    peak_batch_reservation: u128,
    version: Option<u64>,
    bytes: u64,
    physical_calls: u32,
    cache: CacheUsage,
    receipts: Vec<LiveReceipt>,
    #[cfg(feature = "prepared-results")]
    prepared_sources: Option<PreparedSourceArchive>,
    #[cfg(feature = "prepared-results")]
    prepared_pin: Option<u64>,
    #[cfg(feature = "prepared-results")]
    retryable_source_rejections: u32,
    #[cfg(feature = "prepared-results")]
    scheduled: Option<prepared_spike::ScheduledRequest>,
}

impl Request {
    fn new(deadline: u64) -> Self {
        Self {
            started_at: time(),
            deadline,
            balance_before: canister_cycle_balance(),
            peak_batch_reservation: 0,
            version: None,
            bytes: 0,
            physical_calls: 0,
            cache: CacheUsage::default(),
            receipts: vec![],
            #[cfg(feature = "prepared-results")]
            prepared_sources: None,
            #[cfg(feature = "prepared-results")]
            prepared_pin: None,
            #[cfg(feature = "prepared-results")]
            retryable_source_rejections: 0,
            #[cfg(feature = "prepared-results")]
            scheduled: None,
        }
    }

    fn needs_wire_replies(&self) -> bool {
        #[cfg(feature = "prepared-results")]
        if self.prepared_sources.is_some() {
            return true;
        }
        false
    }

    fn reuse_receipts(&mut self, receipts: &[LiveReceipt]) -> Result<Vec<u64>, LiveError> {
        if time() >= self.deadline {
            return Err(LiveError::Deadline);
        }
        if self.receipts.len() + receipts.len() > CALL_LIMIT {
            return Err(LiveError::CallLimit);
        }
        let bytes = receipts.iter().map(|row| row.reply_bytes).sum::<u64>();
        if self.bytes + self.cache.reused_reply_bytes + bytes > SOURCE_BYTES {
            return Err(LiveError::SourceBytes);
        }
        self.cache.reused_reply_bytes += bytes;
        self.cache.reused_receipts += receipts.len() as u32;
        Ok(receipts
            .iter()
            .map(|row| {
                let id = self.receipts.len() as u64 + 1;
                self.receipts.push(LiveReceipt {
                    id,
                    reused: Some(true),
                    ..row.clone()
                });
                id
            })
            .collect())
    }

    fn finish<T: CandidType>(self, mut outcome: Result<T, LiveError>) -> LiveResponse<T> {
        if time() >= self.deadline {
            outcome = Err(LiveError::Deadline);
        }
        if outcome.as_ref().is_ok_and(|value| {
            encode_one(value).expect("on-demand result encoding").len() > RESULT_BYTES
        }) {
            outcome = Err(LiveError::ResultLimit);
        }
        LiveResponse {
            registry_version: self.version,
            outcome,
            usage: self.usage(),
            receipts: self.receipts,
        }
    }

    fn usage(&self) -> LiveUsage {
        LiveUsage {
            started_at: self.started_at,
            finished_at: time(),
            calls: self.physical_calls,
            source_bytes: self.bytes,
            instructions: call_context_instruction_counter(),
            balance_before: self.balance_before,
            balance_after: canister_cycle_balance(),
            peak_batch_reservation: self.peak_batch_reservation,
            cache: Some(self.cache.clone()),
        }
    }

    async fn one(
        &mut self,
        source: Principal,
        method: &'static str,
        item: String,
        args: Vec<u8>,
    ) -> Result<Reply, LiveError> {
        Ok(self
            .read(source, method, vec![(item, args)])
            .await?
            .pop()
            .expect("one reply"))
    }

    async fn read(
        &mut self,
        source: Principal,
        method: &'static str,
        requests: Vec<(String, Vec<u8>)>,
    ) -> Result<Vec<Reply>, LiveError> {
        if self.receipts.len() + requests.len() > CALL_LIMIT {
            return Err(LiveError::CallLimit);
        }
        let mut replies = Vec::with_capacity(requests.len());
        let parallel = PARALLEL;
        #[cfg(feature = "prepared-results")]
        let parallel = if self.scheduled.is_some() {
            2
        } else {
            parallel
        };
        for batch in requests.chunks(parallel) {
            let seconds = self.deadline.saturating_sub(time()) / SECOND;
            if seconds == 0 {
                #[cfg(feature = "prepared-results")]
                if let Some(scheduled) = &mut self.scheduled {
                    scheduled.job_deadline = true;
                }
                return Err(LiveError::Deadline);
            }
            let calls: Vec<_> = batch
                .iter()
                .map(|(_, args)| {
                    Call::bounded_wait(source, method)
                        .change_timeout(seconds.min(SOURCE_WAIT_SECONDS) as u32)
                        .with_raw_args(args)
                })
                .collect();
            let reservation = calls.iter().map(Call::get_cost).sum::<u128>();
            #[cfg(feature = "prepared-results")]
            if let Some(scheduled) = &mut self.scheduled {
                scheduled.admit(self.balance_before, reservation)?;
            }
            if canister_liquid_cycle_balance() < reservation.saturating_add(FLOOR) {
                return Err(LiveError::CycleBalance);
            }
            self.peak_batch_reservation = self.peak_batch_reservation.max(reservation);
            self.physical_calls += batch.len() as u32;
            let results = join_all(calls.into_iter().map(|call| async move {
                let response = call.await;
                (time(), response)
            }))
            .await;
            for ((item, args), (observed_at, response)) in batch.iter().zip(results) {
                #[cfg(feature = "prepared-results")]
                if response
                    .as_ref()
                    .err()
                    .is_some_and(ic_cdk::call::CallErrorExt::is_immediately_retryable)
                {
                    self.retryable_source_rejections += 1;
                }
                let id = self.receipts.len() as u64 + 1;
                let body = response
                    .map(|reply| reply.into_bytes())
                    .map_err(|err| bounded_reason(err.to_string()));
                let (size, hash) = body.as_ref().map_or((0, None), |bytes| {
                    let size = bytes.len() as u64;
                    (
                        size,
                        (size <= SOURCE_BYTES
                            && self.bytes + self.cache.reused_reply_bytes + size <= SOURCE_BYTES)
                            .then(|| sha256(bytes)),
                    )
                });
                self.bytes += size;
                self.receipts.push(LiveReceipt {
                    id,
                    source,
                    method: method.into(),
                    item: item.clone(),
                    argument_hash: sha256(args),
                    observed_at,
                    reply_bytes: size,
                    reply_hash: hash,
                    reject: body.as_ref().err().cloned(),
                    reused: None,
                });
                #[cfg(feature = "prepared-results")]
                if let Some(archive) = &mut self.prepared_sources
                    && !archive.overflow
                    && !(method == "get_changes_since" && item == "Recent routing shard keys")
                {
                    archive.record(PreparedSourceReply {
                        observation: id,
                        argument: args.clone(),
                        reply: body.as_ref().ok().cloned(),
                    });
                }
                replies.push(Reply {
                    id,
                    observed_at,
                    hash,
                    body,
                });
            }
            #[cfg(feature = "prepared-results")]
            if let Some(scheduled) = &mut self.scheduled {
                scheduled.check()?;
            }
            if self.bytes + self.cache.reused_reply_bytes > SOURCE_BYTES {
                return Err(LiveError::SourceBytes);
            }
            if time() >= self.deadline {
                #[cfg(feature = "prepared-results")]
                if let Some(scheduled) = &mut self.scheduled {
                    scheduled.job_deadline = true;
                }
                return Err(LiveError::Deadline);
            }
        }
        Ok(replies)
    }
}

fn bounded_reason(reason: String) -> String {
    reason.chars().take(240).collect()
}

fn source_error(observation: u64, reason: impl Into<String>) -> LiveError {
    LiveError::Source {
        observation,
        reason: bounded_reason(reason.into()),
    }
}
