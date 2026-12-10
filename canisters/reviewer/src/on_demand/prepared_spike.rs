//! Disposable-replica feasibility slice. The feature is excluded from release
//! builds. Controller-driven ticks measure reuse of the native Reviewer path;
//! a production scheduler and wide catalogue are outside this experiment.

use std::{borrow::Cow, cell::RefCell};

use candid::{CandidType, decode_one};
use ic_cdk::api::{certified_data_set, data_certificate};
use ic_stable_structures::{StableCell, Storable, storable::Bound};
use nexus_ic_sources::governance::voting::{VotingObservation, VotingWindow};

use super::*;

const MAX_AGE: u64 = 30 * SECOND;
const MAX_RESULT_BYTES: usize = 256 * 1024;

#[derive(Clone, CandidType, Deserialize)]
pub struct PreparedObservation {
    pub decision_status: i32,
    pub reward_status: Option<i32>,
    pub deadline_seconds: Option<u64>,
    pub received_at_ns: u64,
    pub receipt_sha256: Hash,
}

#[derive(Clone, Default, CandidType, Deserialize)]
pub struct PreparedSnapshot {
    pub proposal: Option<u64>,
    pub observed: Option<PreparedObservation>,
    pub complete_discovery: bool,
    pub result: Option<Vec<u8>>,
    pub result_sha256: Option<Hash>,
    pub result_schema: Option<u16>,
    pub state: String,
    pub source_calls: u32,
    pub source_bytes: u64,
    pub latest_tick_instructions: u64,
}

#[derive(Clone, Default, CandidType, Deserialize)]
struct State {
    generation: u64,
    pending: bool,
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
        decode_one(&bytes).expect("decode prepared spike")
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
}

fn snapshot_bytes(snapshot: &PreparedSnapshot) -> Vec<u8> {
    encode_one(snapshot).expect("encode prepared catalogue snapshot")
}

pub fn restore_prepared_certificate() {
    STATE.with_borrow(|cell| certified_data_set(sha256(&snapshot_bytes(&cell.get().snapshot))));
}

#[ic_cdk::query]
fn prepared_spike_read() -> PreparedRead {
    STATE.with_borrow(|cell| PreparedRead {
        snapshot_bytes: snapshot_bytes(&cell.get().snapshot),
        certificate: data_certificate(),
    })
}

fn load_state() -> State {
    STATE.with_borrow(|cell| cell.get().clone())
}

fn commit(state: State) {
    let digest = sha256(&snapshot_bytes(&state.snapshot));
    STATE.with_borrow_mut(|cell| cell.set(state));
    certified_data_set(digest);
}

async fn observe(
    request: &mut Request,
    governance: Principal,
    id: u64,
) -> Result<(VotingObservation, Hash, Option<(i32, Hash)>), LiveError> {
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
    Ok((
        VotingObservation::new(&row, reply.observed_at),
        sha256(&raw),
        row.executable()
            .map(|action| (action.nns_function, sha256(&action.payload))),
    ))
}

fn apply_observation(
    state: &mut State,
    observation: VotingObservation,
    receipt_sha256: Hash,
    action: Option<(i32, Hash)>,
) -> VotingWindow {
    state.snapshot.observed = Some(PreparedObservation {
        decision_status: observation.decision_status,
        reward_status: observation.reward_status,
        deadline_seconds: observation.effective_deadline_seconds,
        received_at_ns: observation.received_at_ns,
        receipt_sha256,
    });
    let window = observation.voting_window(time(), MAX_AGE);
    if state.action != action || window == VotingWindow::ConfirmedClosed {
        state.snapshot.result = None;
        state.snapshot.result_sha256 = None;
        state.snapshot.result_schema = None;
    }
    state.action = action;
    window
}

enum PreparedAnalysis {
    Membership(Box<LiveReview>),
    Split(Box<SplitObservation>),
}

fn supported(function: i32) -> bool {
    governance::is_membership(function) || function == governance::SPLIT_SUBNET_FUNCTION
}

#[ic_cdk::update]
async fn prepared_spike_tick() -> Result<(), String> {
    crate::require_controller()?;
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let mut state = load_state();
    state.generation = state.generation.checked_add(1).expect("spike generation");
    let generation = state.generation;
    state.pending = true;
    commit(state.clone());

    let decided_and_closed = state.snapshot.state == "Voting closed"
        && state
            .snapshot
            .observed
            .as_ref()
            .is_some_and(|row| matches!(row.decision_status, 2..=5));
    if state.snapshot.proposal.is_none() || decided_and_closed {
        let retired = state.snapshot.proposal;
        let sources = store::config().sources;
        let (pending, voting) = activity::discover(&mut request, sources.governance, true).await;
        let voting = voting.expect("voting scan requested");
        state.snapshot.complete_discovery = pending.complete && voting.complete;
        let selected = voting
            .rows
            .into_iter()
            .rev()
            .find_map(|(id, (row, received))| {
                let window = VotingObservation::new(&row, received).voting_window(time(), MAX_AGE);
                (window == VotingWindow::AcceptingVotes
                    && Some(id) != retired
                    && row
                        .executable()
                        .is_some_and(|action| supported(action.nns_function)))
                .then_some(id)
            });
        if selected.is_some() {
            state.snapshot.proposal = selected;
            state.snapshot.observed = None;
        }
    }
    let outcome = if decided_and_closed && state.snapshot.observed.is_some() {
        // Keep serving the closed observation until discovery selects a replacement.
        Ok(())
    } else if let Some(id) = state.snapshot.proposal {
        refresh(&mut request, &mut state, id).await
    } else {
        state.snapshot.state = "No supported accepting-votes proposal in scanned scope".into();
        Ok(())
    };

    if let Err(error) = &outcome {
        state.snapshot.state = format!("Paused after source or analysis error: {error:?}");
    }
    let usage = request.finish(Ok(())).usage;
    state.snapshot.source_calls = state.snapshot.source_calls.saturating_add(usage.calls);
    state.snapshot.source_bytes = state
        .snapshot
        .source_bytes
        .saturating_add(usage.source_bytes);
    state.snapshot.latest_tick_instructions = usage.instructions;
    state.pending = false;
    if load_state().generation == generation {
        commit(state);
    }
    outcome.map_err(|error| format!("{error:?}"))
}

async fn refresh(request: &mut Request, state: &mut State, id: u64) -> Result<(), LiveError> {
    let sources = store::config().sources;
    if state.snapshot.result.is_none() {
        request.prepared_sources = Some(PreparedSourceArchive::default());
    }
    let (initial, receipt, action) = observe(request, sources.governance, id).await?;
    match apply_observation(state, initial, receipt, action) {
        VotingWindow::ConfirmedClosed => state.snapshot.state = "Voting closed".into(),
        VotingWindow::Unknown => state.snapshot.state = "Voting window unverified".into(),
        VotingWindow::Ineligible => state.snapshot.state = "Outside public voting scope".into(),
        VotingWindow::AcceptingVotes if state.snapshot.result.is_some() => {
            state.snapshot.state = "Prepared".into();
        }
        VotingWindow::AcceptingVotes
            if initial.decision_status == 1 && request.needs_wire_replies() =>
        {
            let analysis = match action.map(|(function, _)| function) {
                Some(governance::SPLIT_SUBNET_FUNCTION) => split::observe(request, sources, &[id])
                    .await
                    .map(|split| PreparedAnalysis::Split(Box::new(split))),
                Some(function) if governance::is_membership(function) => {
                    review(request, sources, &[id])
                        .await
                        .map(|(review, _)| PreparedAnalysis::Membership(Box::new(review)))
                }
                _ => {
                    state.snapshot.state = "This executable has no prepared analysis".into();
                    return Ok(());
                }
            };
            let (current, receipt, current_action) =
                observe(request, sources.governance, id).await?;
            let window = apply_observation(state, current, receipt, current_action);
            if window == VotingWindow::ConfirmedClosed {
                state.snapshot.state = "Voting closed".into();
                return Ok(());
            }
            if window != VotingWindow::AcceptingVotes
                || current_action != action
                || current.decision_status != initial.decision_status
            {
                state.snapshot.state = "Analysis stopped because the proposal changed".into();
                return Ok(());
            }
            let analysis = analysis?;
            let archive = request
                .prepared_sources
                .as_ref()
                .expect("preparation captures source replies");
            if archive.overflow {
                state.snapshot.state = "Source evidence exceeds the spike byte limit".into();
                return Ok(());
            }
            let source_replies = Some(&archive.replies);
            let version = nexus_review_engine::ANALYSIS_VERSION;
            let (schema, bytes) = match analysis {
                PreparedAnalysis::Membership(review) => (
                    1,
                    candid::encode_args((
                        version,
                        sources,
                        review,
                        &request.receipts,
                        source_replies,
                    )),
                ),
                PreparedAnalysis::Split(split) => (
                    2,
                    candid::encode_args((
                        version,
                        sources,
                        LiveResponse {
                            registry_version: request.version,
                            outcome: Ok(split),
                            receipts: request.receipts.clone(),
                            usage: request.usage(),
                        },
                        source_replies,
                    )),
                ),
            };
            let bytes = bytes.expect("encode factual result");
            if bytes.len() > MAX_RESULT_BYTES {
                state.snapshot.state = "Analysis exceeds the spike byte limit".into();
            } else {
                state.snapshot.result_sha256 = Some(sha256(&bytes));
                state.snapshot.result_schema = Some(schema);
                state.snapshot.result = Some(bytes);
                state.snapshot.state = "Prepared".into();
            }
        }
        VotingWindow::AcceptingVotes if initial.decision_status == 1 => {
            state.snapshot.state = "Action changed; waiting to prepare the new revision".into();
        }
        VotingWindow::AcceptingVotes => {
            state.snapshot.state = "Historical before-state unavailable".into();
        }
    }
    Ok(())
}
