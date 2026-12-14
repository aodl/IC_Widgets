//! Certified prepared catalogue and bounded scheduling.
//! Source fixtures and unmetered controller ticks are confined to fixture builds.

use std::{
    borrow::Cow,
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
};

use candid::{CandidType, decode_one};
use ic_cdk::api::{certified_data_set, data_certificate};
use ic_stable_structures::{StableCell, Storable, storable::Bound};
use nexus_ic_sources::administration::{
    self as administration_source, AdministrationIdentity, UPDATE_OPERATOR,
};
use nexus_ic_sources::governance::{
    Action,
    voting::{VotingObservation, VotingWindow},
};
use nexus_ic_sources::subnet_operations::{MERGE_SUBNETS, UPDATE_SUBNET};
use nexus_review_engine::{
    DataCenter, MembershipComparison, Node, Operator, Record, RecordReference, TopologyEvidence,
    compare_membership,
};

use super::*;

mod schedule;
pub(super) use schedule::ScheduledRequest;
use schedule::{Schedule, ScheduleStatus};

const MAX_AGE: u64 = 30 * SECOND;
// Revisit incomplete captures at their original evidence pin.
const EVIDENCE_RETRY_DELAY: u64 = 15 * 60 * SECOND;
const MAX_RESULT_BYTES: usize = 256 * 1024;
const MAX_ENTRIES: usize = 8;
const HYDRATIONS_PER_SCAN: usize = 2;
const MAX_RESOLUTIONS: usize = 32;
const MAX_VOTING_PAGE_BYTES: usize = 256 * 1024;

#[derive(Clone, CandidType, Deserialize)]
pub struct PreparedObservation {
    pub decision_status: i32,
    pub reward_status: Option<i32>,
    pub deadline_seconds: Option<u64>,
    pub received_at_ns: u64,
    pub receipt_sha256: Hash,
    pub hydrated: Option<bool>,
}

#[derive(Clone, CandidType, Deserialize)]
pub struct PreparedBasis {
    pub registry_version: Option<u64>,
    pub prepared_at_ns: u64,
    pub refresh_after_ns: u64,
    pub analysis_version: u16,
    pub revalidation: Option<PreparedRevalidation>,
}

#[derive(Clone, CandidType, Deserialize)]
pub struct PreparedRevalidation {
    pub checked_at_ns: u64,
    pub registry_reply_sha256: Hash,
}

#[derive(Clone, Default, CandidType, Deserialize)]
pub struct PreparedSnapshot {
    pub proposal: Option<u64>,
    pub observed: Option<PreparedObservation>,
    pub complete_discovery: bool,
    pub result: Option<Vec<u8>>,
    pub result_sha256: Option<Hash>,
    pub result_schema: Option<u16>,
    pub prepared_status: Option<String>,
    pub state: String,
    pub source_calls: u32,
    pub source_bytes: u64,
    pub latest_tick_instructions: u64,
}

#[derive(Clone, CandidType, Deserialize)]
enum ListedVoting {
    Accepting(PreparedObservation),
    Recheck,
}

#[derive(Clone, CandidType, Deserialize)]
struct Entry {
    title: Option<String>,
    family: Option<String>,
    last_attempt: u64,
    failures: Option<u8>,
    retry_at: Option<u64>,
    action: Option<(i32, Hash)>,
    provider: Option<Hash>,
    evidence_basis: Option<PreparedBasis>,
    snapshot: PreparedSnapshot,
    snapshot_sha256: Option<Hash>,
    listed_voting: Option<ListedVoting>,
    recheck_identity: Option<Hash>,
    // Optional in stable state. Older entries never infer permission to retry.
    evidence_retry_at: Option<u64>,
}

impl Entry {
    fn refreshable(&self) -> bool {
        !self.decided_and_closed() && !self.inactive_without_result()
    }

    fn inactive_without_result(&self) -> bool {
        self.snapshot.result.is_none()
            && (self.family.as_deref() == Some("Install code")
                || matches!(
                    self.snapshot.state.as_str(),
                    "Outside public voting scope"
                        | "No prepared analysis for this action"
                        | "Historical before-state unavailable"
                        | "Proposal instruction unverified"
                        | "Proposal executable payload unavailable"
                        | "Family or executable not yet verified"
                )
                || self.snapshot.observed.as_ref().is_some_and(|row| {
                    row.hydrated == Some(true)
                        && matches!(row.decision_status, 2..=5)
                        && self.snapshot.state != "Voting closed"
                }))
    }

    fn decided_and_closed(&self) -> bool {
        self.snapshot.state == "Voting closed"
            && self
                .snapshot
                .observed
                .as_ref()
                .is_some_and(|row| matches!(row.decision_status, 2..=5))
    }

    fn commit_snapshot(&mut self) {
        self.snapshot_sha256 = self
            .snapshot
            .result
            .as_ref()
            .map(|_| sha256(&snapshot_bytes(&self.snapshot)));
    }

    fn listed_accepting(&self) -> Option<&PreparedObservation> {
        match &self.listed_voting {
            Some(ListedVoting::Accepting(row)) => Some(row),
            _ => None,
        }
    }

    fn catalogue_observation(&self) -> Option<PreparedObservation> {
        if let Some(listed) = self.listed_accepting() {
            return Some(listed.clone());
        }
        let mut verified = self.snapshot.observed.clone()?;
        if matches!(self.listed_voting, Some(ListedVoting::Recheck)) {
            verified.reward_status = None;
        }
        Some(verified)
    }

    // Existing wire-qualified entries already persist this marker. Keep the
    // stable field and the original result even if the Registry head changes.
    fn capture_due(&self, now: u64) -> bool {
        self.snapshot.result.is_none() || self.evidence_retry_at.is_some_and(|at| now >= at)
    }

    fn clear_result(&mut self) {
        self.snapshot.result = None;
        self.snapshot.result_sha256 = None;
        self.snapshot.result_schema = None;
        self.snapshot.prepared_status = None;
        self.evidence_basis = None;
        self.recheck_identity = None;
        self.evidence_retry_at = None;
    }
}

#[derive(Clone, CandidType, Deserialize)]
enum Work {
    Discover,
    Voting,
    Refresh(u64),
}

#[derive(Clone, Default, CandidType, Deserialize)]
struct State {
    generation: u64,
    work: Option<Work>,
    entries: BTreeMap<u64, Entry>,
    complete_discovery: bool,
    scanned_at_ns: Option<u64>,
    schedule: Option<Schedule>,
    coverage: Option<DiscoveryCoverage>,
    resolutions: Option<BTreeMap<u64, Resolution>>,
    hydration_cursor: Option<u64>,
}

impl State {
    fn fence(&mut self) {
        self.generation = self.generation.checked_add(1).expect("spike generation");
        self.work = None;
    }
}

#[derive(CandidType, Deserialize)]
struct LegacyState {
    generation: u64,
    action: Option<(i32, Hash)>,
    snapshot: PreparedSnapshot,
}

impl Storable for State {
    const BOUND: Bound = Bound::Unbounded;

    fn to_bytes(&self) -> Cow<'_, [u8]> {
        Cow::Owned(encode_one(self).expect("encode prepared spike"))
    }

    fn into_bytes(self) -> Vec<u8> {
        encode_one(self).expect("encode prepared spike")
    }

    fn from_bytes(bytes: Cow<'_, [u8]>) -> Self {
        decode_one(&bytes).unwrap_or_else(|_| {
            let LegacyState {
                generation,
                action,
                snapshot,
            } = decode_one(&bytes).expect("decode previous prepared spike");
            let complete_discovery = snapshot.complete_discovery;
            let entries = snapshot
                .proposal
                .into_iter()
                .map(|id| {
                    (
                        id,
                        Entry {
                            title: None,
                            family: family(action.map(|(function, _)| function)),
                            last_attempt: 0,
                            failures: None,
                            retry_at: None,
                            action,
                            provider: None,
                            evidence_basis: None,
                            listed_voting: None,
                            recheck_identity: None,
                            evidence_retry_at: None,
                            snapshot_sha256: snapshot
                                .result
                                .as_ref()
                                .map(|_| sha256(&snapshot_bytes(&snapshot))),
                            snapshot: snapshot.clone(),
                        },
                    )
                })
                .collect();
            Self {
                generation,
                entries,
                complete_discovery,
                ..Self::default()
            }
        })
    }
}

thread_local! {
    static STATE: RefCell<StableCell<State, store::Memory>> =
        RefCell::new(StableCell::init(store::memory(25), State::default()));
}

#[derive(CandidType, Deserialize)]
pub struct PreparedRead {
    pub snapshot_bytes: Vec<u8>,
    pub certificate: Option<Vec<u8>>,
    pub catalogue_bytes: Option<Vec<u8>>,
}

#[derive(Clone, Copy, CandidType, Deserialize)]
enum Resolution {
    Unsupported,
    RecognisedOnly,
    HistoricalUnavailable,
    MissingPayload,
    UnknownInstruction,
    RetryAfter(u64),
}

impl Resolution {
    fn count(self, coverage: &mut DiscoveryCoverage) {
        match self {
            Self::Unsupported => coverage.unsupported += 1,
            Self::RecognisedOnly => coverage.recognised_only += 1,
            Self::HistoricalUnavailable => coverage.historical_unavailable += 1,
            Self::MissingPayload => coverage.missing_payload += 1,
            Self::UnknownInstruction | Self::RetryAfter(_) => coverage.unresolved += 1,
        }
    }
}

#[derive(Clone, Default, CandidType, Deserialize)]
pub struct DiscoveryCoverage {
    pub proposals_observed: u32,
    pub eligible_not_admitted: u32,
    pub unsupported: u32,
    pub recognised_only: u32,
    pub historical_unavailable: u32,
    pub unresolved: u32,
    pub missing_payload: u32,
    pub hydration_failures: u32,
    pub source_issues: Vec<String>,
}

#[derive(CandidType, Deserialize)]
pub struct PreparedCatalogue {
    pub rows: Vec<PreparedCatalogueRow>,
    pub complete_discovery: bool,
    pub scanned_at_ns: Option<u64>,
    pub service: Option<ScheduleStatus>,
    pub coverage: Option<DiscoveryCoverage>,
}

#[derive(CandidType, Deserialize)]
pub struct PreparedCatalogueRow {
    pub id: u64,
    pub title: Option<String>,
    pub family: Option<String>,
    pub observed: Option<PreparedObservation>,
    pub state: String,
    pub result_sha256: Option<Hash>,
    pub snapshot_sha256: Option<Hash>,
    pub evidence_basis: Option<PreparedBasis>,
}

fn snapshot_bytes(snapshot: &PreparedSnapshot) -> Vec<u8> {
    encode_one(snapshot).expect("encode prepared snapshot")
}

fn catalogue_bytes(state: &State) -> Vec<u8> {
    encode_one(PreparedCatalogue {
        rows: state
            .entries
            .iter()
            .rev()
            .map(|(&id, entry)| PreparedCatalogueRow {
                id,
                title: entry.title.clone(),
                family: entry.family.clone(),
                observed: entry.catalogue_observation(),
                state: entry.snapshot.state.clone(),
                result_sha256: entry.snapshot.result_sha256,
                snapshot_sha256: entry.snapshot_sha256,
                evidence_basis: entry.evidence_basis.clone(),
            })
            .collect(),
        complete_discovery: state.complete_discovery,
        scanned_at_ns: state.scanned_at_ns,
        coverage: state.coverage.clone(),
        service: Some(
            state
                .schedule
                .as_ref()
                .map_or_else(|| Schedule::default().status(), Schedule::status),
        ),
    })
    .expect("encode prepared catalogue")
}

pub fn restore_prepared_certificate() {
    schedule::restore();
}

#[ic_cdk::query]
fn prepared_catalogue() -> PreparedRead {
    STATE.with_borrow(|cell| PreparedRead {
        snapshot_bytes: catalogue_bytes(cell.get()),
        certificate: data_certificate(),
        catalogue_bytes: None,
    })
}

#[ic_cdk::query]
fn prepared_result(id: u64, revision: Hash) -> Result<PreparedRead, String> {
    STATE.with_borrow(|cell| {
        let state = cell.get();
        let entry = state
            .entries
            .get(&id)
            .filter(|entry| entry.snapshot.result_sha256 == Some(revision))
            .ok_or("This revision is no longer active. Refresh the proposal list.")?;
        Ok(PreparedRead {
            snapshot_bytes: snapshot_bytes(&entry.snapshot),
            certificate: data_certificate(),
            catalogue_bytes: Some(catalogue_bytes(state)),
        })
    })
}

fn publish(cell: &mut StableCell<State, store::Memory>, state: State) {
    certified_data_set(sha256(&catalogue_bytes(&state)));
    cell.set(state);
}

fn begin(work: Work, automatic: bool) -> u64 {
    STATE.with_borrow_mut(|cell| {
        let mut state = cell.get().clone();
        state.fence();
        state.work = Some(work);
        let generation = state.generation;
        if automatic {
            state
                .schedule
                .as_mut()
                .expect("automatic schedule")
                .reserve(time());
            publish(cell, state);
        } else {
            cell.set(state);
        }
        generation
    })
}

fn settle(generation: u64, apply: impl FnOnce(&mut State)) {
    STATE.with_borrow_mut(|cell| {
        if cell.get().generation != generation {
            return;
        }
        let mut state = cell.get().clone();
        apply(&mut state);
        state.work = None;
        publish(cell, state);
    });
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum PreparedAction {
    Executable(i32, Hash),
    Provider(Hash),
}

fn executable(action: Option<PreparedAction>) -> Option<(i32, Hash)> {
    match action {
        Some(PreparedAction::Executable(function, hash)) => Some((function, hash)),
        _ => None,
    }
}

fn proposal_family(row: &ProposalInfo) -> Option<String> {
    match row.proposal.as_ref()?.action.as_ref()? {
        Action::AddOrRemoveNodeProvider(_) => Some("Administration".into()),
        Action::InstallCode(_) => Some("Install code".into()),
        Action::ExecuteNnsFunction(action) => family(Some(action.nns_function)),
        _ => None,
    }
}

struct ObservedProposal {
    voting: VotingObservation,
    receipt: Hash,
    action: Option<PreparedAction>,
    family: Option<String>,
    has_action: bool,
    missing_payload: bool,
    review_identity: Hash,
}

impl ObservedProposal {
    fn unavailable_analysis(&self) -> Option<&'static str> {
        match self.family.as_deref() {
            Some("Install code") => Some("Recognised instruction; no code analysis"),
            None if self.has_action => Some("No prepared analysis for this action"),
            _ if self.missing_payload => Some("Proposal executable payload unavailable"),
            _ if self.action.is_none() => Some("Proposal instruction unverified"),
            _ => None,
        }
    }
}

async fn observe(
    request: &mut Request,
    governance: Principal,
    id: u64,
) -> Result<ObservedProposal, LiveError> {
    let reply = request
        .one(
            governance,
            "get_proposal_info",
            id.to_string(),
            encode_one(id).unwrap(),
        )
        .await?;
    let raw = reply
        .body
        .map_err(|reason| source_error(reply.id, reason))?;
    let row = decode_candid::<Option<ProposalInfo>>(&raw)
        .map_err(|reason| source_error(reply.id, reason))?
        .ok_or(LiveError::InvalidEvidence(ReviewError::MissingProposal(id)))?;
    if row.id.map(|proposal| proposal.id) != Some(id) {
        return Err(LiveError::InvalidEvidence(ReviewError::InvalidCapture(id)));
    }
    // Keep voting rewards, tallies and deadline updates out of the evidence
    // identity. Executable identity is checked independently.
    let review_identity = sha256(
        &encode_one((
            row.proposal
                .as_ref()
                .map(|proposal| (&proposal.title, &proposal.summary)),
            row.topic,
            row.proposal_timestamp_seconds,
            row.decided_timestamp_seconds,
            row.executed_timestamp_seconds,
            row.failed_timestamp_seconds,
        ))
        .expect("Governance review identity"),
    );
    let missing_payload = row
        .executable()
        .is_some_and(|action| action.payload.is_empty());
    let action = row
        .executable()
        .filter(|action| !action.payload.is_empty())
        .map(|action| PreparedAction::Executable(action.nns_function, sha256(&action.payload)))
        .or_else(|| match administration_source::instruction(&row) {
            Ok(Some((AdministrationIdentity::AddOrRemoveNodeProvider(hash), _))) => {
                Some(PreparedAction::Provider(hash))
            }
            _ => None,
        });
    Ok(ObservedProposal {
        voting: VotingObservation::new(&row, reply.observed_at),
        receipt: sha256(&raw),
        action,
        family: proposal_family(&row),
        has_action: row
            .proposal
            .as_ref()
            .is_some_and(|proposal| proposal.action.is_some()),
        missing_payload,
        review_identity,
    })
}

fn apply_observation(entry: &mut Entry, observation: &ObservedProposal) -> VotingWindow {
    entry.listed_voting = None;
    entry.snapshot.observed = Some(metadata(observation.voting, Some(observation.receipt)));
    let window = observation.voting.voting_window(time(), MAX_AGE);
    let provider = match observation.action {
        Some(PreparedAction::Provider(hash)) => Some(hash),
        _ => None,
    };
    let action = executable(observation.action);
    // An omitted response instruction cannot invalidate a prior exact identity.
    let verified_instruction = observation.action.is_some()
        || (observation.has_action
            && (observation.family.is_none()
                || observation.family.as_deref() == Some("Install code")));
    if (verified_instruction && (entry.action != action || entry.provider != provider))
        || matches!(
            window,
            VotingWindow::ConfirmedClosed | VotingWindow::Ineligible
        )
    {
        entry.clear_result();
    }
    if verified_instruction {
        entry.action = action;
        entry.provider = provider;
    }
    window
}

fn metadata(observation: VotingObservation, receipt_sha256: Option<Hash>) -> PreparedObservation {
    PreparedObservation {
        decision_status: observation.decision_status,
        reward_status: observation.reward_status,
        deadline_seconds: observation.effective_deadline_seconds,
        received_at_ns: observation.received_at_ns,
        receipt_sha256: receipt_sha256.unwrap_or_default(),
        hydrated: Some(receipt_sha256.is_some()),
    }
}

#[derive(CandidType, Deserialize)]
struct MembershipProfiles {
    comparisons: BTreeMap<Principal, MembershipComparison>,
    nodes: BTreeMap<Principal, Record<Node>>,
    operators: BTreeMap<Principal, Record<Operator>>,
    data_centers: BTreeMap<String, Record<DataCenter>>,
}

async fn membership_profiles(
    request: &mut Request,
    source: Principal,
    review: &LiveReview,
) -> Option<MembershipProfiles> {
    let pin = review.report.manifest.registry_version;
    let scenario = review.report.scenarios.first()?;
    let rules = review.subnet_rules.as_ref()?;
    let mut members = BTreeSet::new();
    let mut selected = Vec::new();
    for (subnet, view) in &scenario.subnets {
        let Some(result) = view.after_steps.first().and_then(Option::as_ref) else {
            continue;
        };
        let Some(rule) = rules.iter().find(|row| row.subnet == *subnet) else {
            continue;
        };
        let scope: BTreeSet<_> = view
            .baseline
            .members
            .iter()
            .chain(&result.members)
            .copied()
            .collect();
        if members.union(&scope).take(NODE_LIMIT + 1).count() > NODE_LIMIT {
            continue;
        }
        members.extend(scope);
        selected.push((*subnet, &view.baseline.members, &result.members, rule.kind));
    }
    if selected.is_empty() {
        return None;
    }
    let mut base_archive = request.prepared_sources.take()?;
    if base_archive.overflow {
        request.prepared_sources = Some(base_archive);
        return None;
    }
    let first_receipt = request.receipts.len();
    request.prepared_sources = Some(PreparedSourceArchive {
        bytes: base_archive.bytes,
        ..PreparedSourceArchive::default()
    });
    let mut graph = detail::RegistryGraph::default();
    let resolved = graph
        .resolve(
            &mut registry::Resolver {
                request,
                source,
                version: pin,
                chunks: BTreeMap::new(),
                pinned: true,
            },
            members,
            None,
        )
        .await;
    let mut profiles_archive = request.prepared_sources.take().expect("membership archive");
    if profiles_archive.overflow || resolved.is_err() {
        // The roster remains reviewable if the optional graph exceeds the
        // prepared evidence budget. Resource counters still include those calls.
        request.receipts.truncate(first_receipt);
        request.prepared_sources = Some(base_archive);
        return None;
    }
    base_archive.bytes = profiles_archive.bytes;
    base_archive.replies.append(&mut profiles_archive.replies);
    request.prepared_sources = Some(base_archive);
    let evidence = TopologyEvidence {
        nodes: &graph.nodes,
        operators: &graph.operators,
        data_centers: &graph.data_centers,
    };
    let comparisons = selected
        .into_iter()
        .map(|(subnet, before, after, kind)| {
            (subnet, compare_membership(&evidence, before, after, kind))
        })
        .collect();
    Some(MembershipProfiles {
        comparisons,
        nodes: graph.nodes,
        operators: graph.operators,
        data_centers: graph.data_centers,
    })
}

enum PreparedAnalysis {
    Membership(Box<(LiveReview, Option<MembershipProfiles>)>),
    Split(Box<SplitObservation>),
    SubnetOperation(Box<ProposalInspection>),
    Boundary(Box<BoundaryReview>),
    Firewall(Box<firewall::PreparedFirewall>),
    Administration(Box<administration::AdministrationObservation>),
}

fn family(function: Option<i32>) -> Option<String> {
    match function {
        Some(governance::SPLIT_SUBNET_FUNCTION) => Some("Split".into()),
        Some(MERGE_SUBNETS) => Some("Merge".into()),
        Some(UPDATE_SUBNET) => Some("Subnet configuration".into()),
        Some(43 | 44) => Some("Boundary".into()),
        Some(25..=27) => Some("Firewall".into()),
        Some(UPDATE_OPERATOR) => Some("Administration".into()),
        Some(function) if governance::is_membership(function) => Some("Membership".into()),
        _ => None,
    }
}

#[cfg(feature = "local-fixtures")]
#[ic_cdk::update]
async fn prepared_spike_discover() -> Result<(), String> {
    crate::require_controller()?;
    schedule::manual_available()?;
    let guard = RequestGuard::acquire()?;
    let generation = begin(Work::Discover, false);
    discover(generation, Request::new(guard.0)).await;
    Ok(())
}

fn listed_entry(row: &ProposalInfo, observation: VotingObservation) -> Entry {
    let id = row.id.expect("validated discovery page").id;
    Entry {
        title: row
            .proposal
            .as_ref()
            .and_then(|proposal| proposal.title.as_ref())
            .map(|title| title.chars().take(180).collect()),
        family: proposal_family(row),
        last_attempt: 0,
        failures: None,
        retry_at: None,
        action: None,
        provider: None,
        evidence_basis: None,
        listed_voting: None,
        recheck_identity: None,
        evidence_retry_at: None,
        snapshot_sha256: None,
        snapshot: PreparedSnapshot {
            proposal: Some(id),
            observed: Some(metadata(observation, None)),
            state: if row
                .executable()
                .is_some_and(|action| action.payload.is_empty())
            {
                "Awaiting preparation · Listed payload omitted"
            } else {
                "Awaiting preparation"
            }
            .into(),
            ..PreparedSnapshot::default()
        },
    }
}

fn replacing(entry: &Entry) -> bool {
    entry.decided_and_closed()
        || entry.inactive_without_result()
        || (entry.snapshot.result.is_none() && entry.failures.unwrap_or(0) >= 3)
}

fn admit_entry(state: &mut State, id: u64, entry: Entry, now: u64) -> bool {
    if state.entries.contains_key(&id) {
        return true;
    }
    if state.entries.len() >= MAX_ENTRIES {
        let Some(victim) = state
            .entries
            .iter()
            .find(|(_, entry)| replacing(entry))
            .map(|(&id, _)| id)
        else {
            return false;
        };
        let previous = state.entries.remove(&victim).expect("replacement exists");
        if previous.failures.unwrap_or(0) >= 3 {
            remember_resolution(
                state.resolutions.get_or_insert_with(BTreeMap::new),
                victim,
                Resolution::RetryAfter(now.saturating_add(300 * SECOND)),
            );
        }
    }
    state.entries.insert(id, entry);
    true
}

fn remember_resolution(resolutions: &mut BTreeMap<u64, Resolution>, id: u64, outcome: Resolution) {
    if !resolutions.contains_key(&id) && resolutions.len() >= MAX_RESOLUTIONS {
        resolutions.pop_first();
    }
    resolutions.insert(id, outcome);
}

async fn discover(generation: u64, mut request: Request) {
    let governance = store::config().sources.governance;
    let (pending, voting) = activity::discover(&mut request, governance, true).await;
    let voting = voting.expect("voting scan requested");
    let complete = pending.complete && voting.complete;
    let mut coverage = DiscoveryCoverage {
        source_issues: pending
            .issues
            .into_iter()
            .chain(voting.issues)
            .take(4)
            .map(|reason| reason.chars().take(240).collect())
            .collect(),
        ..DiscoveryCoverage::default()
    };
    let mut found = pending.rows;
    for (id, row) in voting.rows {
        if found.get(&id).is_none_or(|(_, at)| *at <= row.1) {
            found.insert(id, row);
        }
    }
    coverage.proposals_observed = found.len() as u32;
    let now = time();
    let (mut resolutions, cursor, retained, accepted) = STATE.with_borrow(|cell| {
        let state = cell.get();
        (
            state.resolutions.clone().unwrap_or_default(),
            state.hydration_cursor,
            state
                .entries
                .iter()
                .filter(|(_, entry)| !entry.inactive_without_result())
                .map(|(&id, _)| id)
                .collect::<BTreeSet<_>>(),
            state
                .entries
                .iter()
                .filter(|(_, entry)| entry.snapshot.result.is_some())
                .map(|(&id, _)| id)
                .collect::<BTreeSet<_>>(),
        )
    });
    if complete {
        resolutions.retain(|id, _| found.contains_key(id));
    }
    let mut known = Vec::new();
    let mut unresolved = Vec::new();
    let mut excluded = BTreeSet::new();
    for (id, (row, received)) in found {
        let observation = VotingObservation::new(&row, received);
        if observation.voting_window(received, MAX_AGE) == VotingWindow::Ineligible {
            excluded.insert(id);
            continue;
        }
        let has_action = row.proposal.as_ref().is_some_and(|p| p.action.is_some());
        let family = proposal_family(&row);
        match (family.as_deref(), has_action) {
            (Some("Install code"), _) => {
                coverage.recognised_only += 1;
                excluded.insert(id);
            }
            (None, true) => {
                coverage.unsupported += 1;
                excluded.insert(id);
            }
            (_, _) if !observation.awaiting_decision() => {
                excluded.insert(id);
                if family.is_some() && !accepted.contains(&id) {
                    coverage.historical_unavailable += 1;
                } else if !has_action {
                    coverage.unresolved += 1;
                }
            }
            (Some(_), _)
                if observation.voting_window(received, MAX_AGE) == VotingWindow::AcceptingVotes
                    && observation
                        .effective_deadline_seconds
                        .is_some_and(|end| end > now / SECOND) =>
            {
                let omitted_payload = row
                    .executable()
                    .is_some_and(|action| action.payload.is_empty());
                coverage.missing_payload += u32::from(omitted_payload);
                let entry = listed_entry(&row, observation);
                if !retained.contains(&id) {
                    match resolutions.get(&id) {
                        Some(Resolution::RetryAfter(at)) if *at > now => {
                            coverage.eligible_not_admitted += 1
                        }
                        Some(Resolution::MissingPayload | Resolution::UnknownInstruction)
                            if omitted_payload => {}
                        _ => known.push((id, entry)),
                    }
                }
            }
            (_, _) if !retained.contains(&id) => match resolutions.get(&id).copied() {
                Some(Resolution::RetryAfter(at)) if at <= now => {
                    coverage.unresolved += 1;
                    unresolved.push((id, listed_entry(&row, observation)));
                }
                Some(outcome) => outcome.count(&mut coverage),
                None => {
                    coverage.unresolved += 1;
                    unresolved.push((id, listed_entry(&row, observation)));
                }
            },
            _ => {}
        }
    }
    // Existing confirmed results and the oldest known eligible work go first.
    // Only spare capacity justifies exact reads for ambiguous list rows.
    let spare = STATE.with_borrow(|cell| {
        MAX_ENTRIES.saturating_sub(
            cell.get()
                .entries
                .iter()
                .filter(|(id, entry)| {
                    !replacing(entry) && (!excluded.contains(id) || entry.snapshot.result.is_some())
                })
                .count(),
        )
    });
    let mut next_cursor = cursor;
    unresolved.sort_by_key(|(id, _)| (cursor.is_some_and(|previous| *id <= previous), *id));
    let hydration_limit = spare.saturating_sub(known.len()).min(HYDRATIONS_PER_SCAN);
    for (id, mut entry) in unresolved.into_iter().take(hydration_limit) {
        if schedule::interrupted(&request) {
            break;
        }
        next_cursor = Some(id);
        match observe(&mut request, governance, id).await {
            Ok(observation)
                if observation.voting.awaiting_decision()
                    && observation.voting.voting_window(time(), MAX_AGE)
                        == VotingWindow::AcceptingVotes
                    && observation.unavailable_analysis().is_none() =>
            {
                entry.family.clone_from(&observation.family);
                apply_observation(&mut entry, &observation);
                known.push((id, entry));
                coverage.unresolved -= 1;
                resolutions.remove(&id);
            }
            Ok(observation) => {
                let outcome = match observation.unavailable_analysis() {
                    Some("Recognised instruction; no code analysis") => Resolution::RecognisedOnly,
                    Some("No prepared analysis for this action") => Resolution::Unsupported,
                    Some("Proposal executable payload unavailable") => Resolution::MissingPayload,
                    Some(_) => Resolution::UnknownInstruction,
                    None if !observation.voting.awaiting_decision() => {
                        Resolution::HistoricalUnavailable
                    }
                    None => Resolution::RetryAfter(now.saturating_add(120 * SECOND)),
                };
                coverage.unresolved -= 1;
                outcome.count(&mut coverage);
                remember_resolution(&mut resolutions, id, outcome);
            }
            Err(_) => {
                coverage.hydration_failures += 1;
                remember_resolution(
                    &mut resolutions,
                    id,
                    Resolution::RetryAfter(now.saturating_add(120 * SECOND)),
                );
            }
        }
    }
    settle(generation, |state| {
        if schedule::interrupted(&request) {
            schedule::settled(state, &request, false);
            return;
        }
        state.complete_discovery = complete;
        state.scanned_at_ns = Some(time());
        state.entries.retain(|id, entry| {
            !entry.inactive_without_result()
                && (!excluded.contains(id)
                    || entry.snapshot.result.is_some()
                    || entry.decided_and_closed())
        });
        state.resolutions = Some(resolutions);
        state.hydration_cursor = next_cursor;
        for (id, entry) in known {
            if !admit_entry(state, id, entry, now) {
                coverage.eligible_not_admitted += 1;
            }
        }
        state.coverage = Some(coverage);
        schedule::settled(state, &request, complete);
    });
}

async fn observe_voting_page(generation: u64, mut request: Request) {
    let governance = store::config().sources.governance;
    let (label, args) = activity::Scan::new(true).page();
    let page = match request.one(governance, "list_proposals", label, args).await {
        Ok(reply) => reply.body.ok().and_then(|raw| {
            if raw.len() > MAX_VOTING_PAGE_BYTES {
                return None;
            }
            let rows = governance::decode_page(&raw, None, governance::INITIAL_LIST_LIMIT).ok()?;
            let hash = sha256(&raw);
            Some((rows, reply.observed_at, hash))
        }),
        Err(_) => None,
    };
    settle(generation, |state| {
        schedule::settled(state, &request, page.is_some());
        if schedule::interrupted(&request) {
            return;
        }
        if let Some((rows, received, hash)) = page {
            let now = time();
            for row in rows {
                let id = row.id.expect("validated pagination").id;
                if let Some(entry) = state.entries.get_mut(&id) {
                    apply_listed_voting(entry, VotingObservation::new(&row, received), hash, now);
                }
            }
        }
    });
}

fn apply_listed_voting(entry: &mut Entry, observation: VotingObservation, hash: Hash, now: u64) {
    let Some(verified) = entry.snapshot.observed.as_ref() else {
        return;
    };
    if entry.snapshot.result.is_none()
        || observation.received_at_ns <= verified.received_at_ns
        || now
            .checked_sub(observation.received_at_ns)
            .is_none_or(|age| age > MAX_AGE)
    {
        return;
    }
    // A page can corroborate voting and refresh its deadline. It cannot
    // authorise retirement, establish executable identity, or change the
    // decision recorded against the accepted result.
    entry.listed_voting = Some(
        if verified.reward_status == Some(1)
            && observation.decision_status == verified.decision_status
            && observation.voting_window(now, MAX_AGE) == VotingWindow::AcceptingVotes
        {
            let mut listed = metadata(observation, Some(hash));
            listed.hydrated = Some(false);
            ListedVoting::Accepting(listed)
        } else {
            ListedVoting::Recheck
        },
    );
}

#[cfg(feature = "local-fixtures")]
#[ic_cdk::update]
async fn prepared_spike_tick() -> Result<(), String> {
    crate::require_controller()?;
    schedule::manual_available()?;
    let guard = RequestGuard::acquire()?;
    let candidate = STATE.with_borrow(|cell| {
        cell.get()
            .entries
            .iter()
            .filter(|(_, entry)| entry.refreshable())
            .min_by_key(|(_, entry)| entry.last_attempt)
            .map(|(&id, entry)| (id, entry.clone()))
    });
    let Some((id, entry)) = candidate else {
        return Ok(());
    };
    let generation = begin(Work::Refresh(id), false);
    tick(generation, Request::new(guard.0), id, entry).await
}

async fn tick(
    generation: u64,
    mut request: Request,
    id: u64,
    mut entry: Entry,
) -> Result<(), String> {
    let outcome = refresh(&mut request, &mut entry, id).await;
    if schedule::interrupted(&request) {
        settle(generation, |state| {
            schedule::settled(state, &request, false);
            let retained = state.entries.get_mut(&id).expect("scheduled entry");
            if request.prepared_pin.is_some() {
                retained.evidence_retry_at = None;
                if let Some(basis) = &mut retained.evidence_basis {
                    basis.refresh_after_ns = u64::MAX;
                }
            }
            schedule::update_retry(retained, &request, false);
        });
        return Ok(());
    }
    if let Err(error) = &outcome {
        let reason: String = format!("{error:?}").chars().take(220).collect();
        entry.snapshot.state = format!("Refresh failed: {reason}");
    }
    let healthy = outcome.is_ok() && entry.snapshot.state != "Voting window unverified";
    schedule::update_retry(&mut entry, &request, healthy);
    let usage = request.usage();
    entry.last_attempt = time();
    entry.snapshot.source_calls = entry.snapshot.source_calls.saturating_add(usage.calls);
    entry.snapshot.source_bytes = entry
        .snapshot
        .source_bytes
        .saturating_add(usage.source_bytes);
    entry.snapshot.latest_tick_instructions = usage.instructions;
    settle(generation, |state| {
        entry.snapshot.complete_discovery = state.complete_discovery;
        entry.commit_snapshot();
        if entry.inactive_without_result() {
            remember_resolution(
                state.resolutions.get_or_insert_with(BTreeMap::new),
                id,
                match entry.snapshot.state.as_str() {
                    "No prepared analysis for this action" => Resolution::Unsupported,
                    "Recognised instruction; no code analysis" => Resolution::RecognisedOnly,
                    "Historical before-state unavailable" => Resolution::HistoricalUnavailable,
                    "Proposal executable payload unavailable" => Resolution::MissingPayload,
                    _ => Resolution::UnknownInstruction,
                },
            );
        }
        state.entries.insert(id, entry);
        schedule::settled(state, &request, healthy);
    });
    outcome.map_err(|error| format!("{error:?}"))
}

fn membership_evidence_sufficient(review: &LiveReview, profiles: &MembershipProfiles) -> bool {
    review.report.scenarios.first().is_some_and(|scenario| {
        scenario.completed && scenario.subnets.len() == profiles.comparisons.len()
    }) && !review
        .report
        .manifest
        .registry
        .values()
        .any(|row| matches!(row, RecordReference::Unavailable { .. }))
        && !profiles
            .nodes
            .values()
            .any(|row| matches!(row, Record::Unavailable { .. }))
        && !profiles
            .operators
            .values()
            .any(|row| matches!(row, Record::Unavailable { .. }))
        && !profiles
            .data_centers
            .values()
            .any(|row| matches!(row, Record::Unavailable { .. }))
}

async fn refresh(request: &mut Request, entry: &mut Entry, id: u64) -> Result<(), LiveError> {
    let sources = store::config().sources;
    let capture_due = entry.capture_due(time());
    // The opening Governance reply is part of any source archive we publish.
    if capture_due {
        request.prepared_sources = Some(PreparedSourceArchive::default());
    }
    let initial = observe(request, sources.governance, id).await?;
    let action = initial.action;
    entry.family.clone_from(&initial.family);
    let unavailable = initial.unavailable_analysis();
    match apply_observation(entry, &initial) {
        VotingWindow::ConfirmedClosed => entry.snapshot.state = "Voting closed".into(),
        VotingWindow::Unknown => entry.snapshot.state = "Voting window unverified".into(),
        VotingWindow::Ineligible => entry.snapshot.state = "Outside public voting scope".into(),
        VotingWindow::AcceptingVotes if let Some(status) = unavailable => {
            entry.snapshot.state = status.into();
        }
        VotingWindow::AcceptingVotes
            if initial.voting.decision_status != 1 && entry.snapshot.result.is_some() =>
        {
            entry.snapshot.state = "Prepared before the decision · Historical evidence".into();
        }
        VotingWindow::AcceptingVotes if !capture_due && entry.snapshot.result.is_some() => {
            if entry.evidence_retry_at.is_none() {
                if let Some(basis) = &mut entry.evidence_basis {
                    basis.refresh_after_ns = u64::MAX;
                }
                if let Some(scheduled) = &mut request.scheduled {
                    scheduled.retain_accepted_snapshot();
                }
            }
            entry.snapshot.state = entry
                .snapshot
                .prepared_status
                .clone()
                .unwrap_or_else(|| "Prepared".into());
        }
        VotingWindow::AcceptingVotes
            if initial.voting.decision_status == 1 && request.needs_wire_replies() =>
        {
            // apply_observation has already removed any result with a
            // demonstrably different executable. Retry incomplete evidence
            // against the admitted pin if this is still the same comparison.
            request.prepared_pin = entry
                .evidence_basis
                .as_ref()
                .and_then(|basis| basis.registry_version);
            let retrying = entry.snapshot.result.is_some();
            if retrying {
                entry.evidence_retry_at = None;
                if let Some(basis) = &mut entry.evidence_basis {
                    basis.refresh_after_ns = u64::MAX;
                }
            }
            let first = request.receipts.len();
            let previous_rejections = request.retryable_source_rejections;
            let administration_identity = match action {
                Some(PreparedAction::Provider(hash)) => {
                    Some(AdministrationIdentity::AddOrRemoveNodeProvider(hash))
                }
                Some(PreparedAction::Executable(UPDATE_OPERATOR, payload_hash)) => {
                    Some(AdministrationIdentity::ExecuteNnsFunction {
                        function: UPDATE_OPERATOR,
                        payload_hash,
                    })
                }
                _ => None,
            };
            let analysis = match (administration_identity, executable(action)) {
                (Some(identity), _) => administration::prepare(request, sources, id, identity)
                    .await
                    .map(|review| PreparedAnalysis::Administration(Box::new(review))),
                (_, Some((governance::SPLIT_SUBNET_FUNCTION, _))) => {
                    split::observe(request, sources, &[id])
                        .await
                        .map(|split| PreparedAnalysis::Split(Box::new(split)))
                }
                (_, Some((MERGE_SUBNETS | UPDATE_SUBNET, _))) => {
                    subnet_operations::inspect(request, sources, id)
                        .await
                        .map(|operation| PreparedAnalysis::SubnetOperation(Box::new(operation)))
                }
                (_, Some((43 | 44, _))) => boundary::review(request, sources, &[id])
                    .await
                    .map(|review| PreparedAnalysis::Boundary(Box::new(review))),
                (_, Some((25..=27, _))) => firewall::prepare(request, sources, id)
                    .await
                    .map(|review| PreparedAnalysis::Firewall(Box::new(review))),
                (_, Some((function, _))) if governance::is_membership(function) => {
                    match review(request, sources, &[id]).await {
                        Ok((review, _)) => {
                            let profiles =
                                membership_profiles(request, sources.registry, &review).await;
                            Ok(PreparedAnalysis::Membership(Box::new((review, profiles))))
                        }
                        Err(error) => Err(error),
                    }
                }
                _ => {
                    entry.snapshot.state = "No prepared analysis for this action".into();
                    return Ok(());
                }
            };
            let end = request.receipts.len();
            let recoverable = request.retryable_source_rejections > previous_rejections;
            let current = observe(request, sources.governance, id).await?;
            let window = apply_observation(entry, &current);
            if window == VotingWindow::ConfirmedClosed {
                entry.snapshot.state = "Voting closed".into();
                return Ok(());
            }
            if window != VotingWindow::AcceptingVotes
                || current.action != action
                || current.voting.decision_status != initial.voting.decision_status
                || current.review_identity != initial.review_identity
            {
                entry.snapshot.state = "Analysis stopped because the proposal changed".into();
                return Ok(());
            }
            let analysis = analysis?;
            let renewing = entry.snapshot.result.is_some();
            if renewing {
                if let Some(failed) = request.receipts.iter().find(|row| row.reject.is_some()) {
                    return Err(source_error(
                        failed.id,
                        "A source call failed during the evidence refresh",
                    ));
                }
                if entry
                    .evidence_basis
                    .as_ref()
                    .and_then(|basis| basis.registry_version)
                    .is_some_and(|version| request.version != Some(version))
                {
                    let head = request.receipts.iter().rev().find(|row| {
                        row.source == sources.registry && row.method == "get_latest_version"
                    });
                    return Err(head.map_or(
                        LiveError::InvalidEvidence(ReviewError::InvalidCapture(id)),
                        |receipt| {
                            source_error(
                                receipt.id,
                                "The evidence retry did not establish its original Registry pin",
                            )
                        },
                    ));
                }
            }
            let action = executable(action);
            let archive = request
                .prepared_sources
                .as_ref()
                .expect("preparation captures source replies");
            if archive.overflow {
                if renewing {
                    return Err(LiveError::SourceBytes);
                }
                entry.snapshot.state = "Source evidence exceeds the spike byte limit".into();
                return Ok(());
            }
            let source_replies = Some(&archive.replies);
            let version = nexus_review_engine::ANALYSIS_VERSION;
            let mut status = "Prepared";
            let mut sufficient = false;
            let (schema, bytes) = match analysis {
                PreparedAnalysis::Membership(review) => {
                    let (review, profiles) = *review;
                    let with_profiles = profiles.map(|profiles| {
                        sufficient = membership_evidence_sufficient(&review, &profiles);
                        candid::encode_args((
                            version,
                            sources,
                            &review,
                            &request.receipts,
                            source_replies,
                            profiles,
                        ))
                    });
                    match with_profiles {
                        Some(Ok(bytes)) if bytes.len() <= MAX_RESULT_BYTES => (7, Ok(bytes)),
                        Some(Err(error)) => (7, Err(error)),
                        _ => (
                            1,
                            candid::encode_args((
                                version,
                                sources,
                                &review,
                                &request.receipts,
                                source_replies,
                            )),
                        ),
                    }
                }
                PreparedAnalysis::Split(split) => {
                    sufficient = split.has_resulting_committees();
                    if !sufficient {
                        status = "Prepared · Split comparison limited";
                    }
                    (
                        2,
                        encode_specialist(request, sources, split, &archive.replies),
                    )
                }
                PreparedAnalysis::SubnetOperation(operation) => {
                    if !operation.matches_preparation(action) {
                        entry.snapshot.state =
                            "Analysis stopped because the operation changed".into();
                        return Ok(());
                    }
                    sufficient = operation.has_pinned_context();
                    status = if !sufficient {
                        "Prepared instruction · Registry context incomplete"
                    } else if action.is_some_and(|(function, _)| function == MERGE_SUBNETS) {
                        "Prepared · bounded routing coverage"
                    } else {
                        "Prepared"
                    };
                    (
                        3,
                        encode_specialist(request, sources, operation, &archive.replies),
                    )
                }
                PreparedAnalysis::Boundary(review) => {
                    if !review.matches_preparation(id, action) {
                        entry.snapshot.state =
                            "Analysis stopped because the Boundary proposal changed".into();
                        return Ok(());
                    }
                    sufficient = review.publication_ready();
                    if !sufficient {
                        status = "Prepared · Boundary eligibility or verification incomplete";
                    }
                    (
                        4,
                        encode_specialist(request, sources, review, &archive.replies),
                    )
                }
                PreparedAnalysis::Firewall(review) => {
                    sufficient = review.projected();
                    if !review.matches_preparation(action) {
                        entry.snapshot.state =
                            "Analysis stopped because the Firewall proposal changed".into();
                        return Ok(());
                    }
                    if !review.projected() {
                        status = "Prepared · Firewall comparison unavailable";
                    }
                    (
                        5,
                        encode_specialist(request, sources, review, &archive.replies),
                    )
                }
                PreparedAnalysis::Administration(review) => {
                    sufficient = review.accepted();
                    status = if sufficient {
                        "Prepared · proposal-specified records"
                    } else {
                        "Prepared · Administration evidence incomplete"
                    };
                    (
                        6,
                        encode_administration(request, sources, review, first..end),
                    )
                }
            };
            let bytes = bytes.expect("encode factual result");
            let sufficient = sufficient
                && matches!(schema, 2..=7)
                && request.version.is_some()
                && request.receipts.iter().all(|row| row.reject.is_none());
            if renewing && !sufficient {
                entry.snapshot.state = entry
                    .snapshot
                    .prepared_status
                    .clone()
                    .unwrap_or_else(|| "Prepared".into());
                return Ok(());
            }
            if bytes.len() > MAX_RESULT_BYTES {
                if renewing {
                    return Err(LiveError::ResultLimit);
                }
                entry.snapshot.state = "Analysis exceeds the spike byte limit".into();
            } else {
                entry.snapshot.result_sha256 = Some(sha256(&bytes));
                entry.snapshot.result_schema = Some(schema);
                entry.snapshot.result = Some(bytes);
                entry.snapshot.prepared_status = Some(status.into());
                let prepared_at_ns = time();
                // Administration includes an unversioned Governance provider
                // register. A later read cannot complete that original bracket.
                entry.evidence_retry_at =
                    (!retrying && schema != 6 && request.version.is_some() && recoverable)
                        .then(|| prepared_at_ns.saturating_add(EVIDENCE_RETRY_DELAY));
                entry.evidence_basis = Some(PreparedBasis {
                    registry_version: request.version,
                    prepared_at_ns,
                    refresh_after_ns: entry.evidence_retry_at.unwrap_or(u64::MAX),
                    analysis_version: version,
                    revalidation: None,
                });
                entry.recheck_identity = sufficient.then_some(current.review_identity);
                entry.snapshot.state = status.into();
            }
        }
        VotingWindow::AcceptingVotes if initial.voting.decision_status == 1 => {
            entry.snapshot.state = "Action changed; waiting to prepare the new revision".into();
        }
        VotingWindow::AcceptingVotes => {
            entry.snapshot.state = "Historical before-state unavailable".into();
        }
    }
    Ok(())
}

fn encode_specialist<T: CandidType>(
    request: &Request,
    sources: Sources,
    result: T,
    archive: &[PreparedSourceReply],
) -> candid::Result<Vec<u8>> {
    candid::encode_args((
        nexus_review_engine::ANALYSIS_VERSION,
        sources,
        LiveResponse {
            registry_version: request.version,
            outcome: Ok(result),
            receipts: request.receipts.clone(),
            usage: request.usage(),
        },
        Some(archive),
    ))
}

fn encode_administration(
    request: &Request,
    sources: Sources,
    review: Box<administration::AdministrationObservation>,
    capture: std::ops::Range<usize>,
) -> candid::Result<Vec<u8>> {
    // Portable validation replays the specialist's capture sequence.
    // The outer lifecycle reads still count against the shared budget.
    let offset = capture.start as u64;
    let end = capture.end as u64;
    let receipts: Vec<_> = request.receipts[capture]
        .iter()
        .cloned()
        .map(|mut row| {
            row.id -= offset;
            row
        })
        .collect();
    let replies: Vec<_> = request
        .prepared_sources
        .as_ref()
        .expect("preparation captures source replies")
        .replies
        .iter()
        .filter(|row| row.observation > offset && row.observation <= end)
        .map(|row| PreparedSourceReply {
            observation: row.observation - offset,
            argument: row.argument.clone(),
            reply: row.reply.clone(),
        })
        .collect();
    let mut usage = request.usage();
    usage.calls = receipts.len() as u32;
    usage.source_bytes = receipts.iter().map(|row| row.reply_bytes).sum();
    candid::encode_args((
        nexus_review_engine::ANALYSIS_VERSION,
        sources,
        LiveResponse {
            registry_version: request.version,
            outcome: Ok(review),
            receipts,
            usage,
        },
        Some(replies),
    ))
}
