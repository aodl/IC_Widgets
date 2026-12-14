//! Disposable automatic admission policy for the prepared catalogue.

use std::{cell::Cell, time::Duration};

use super::*;

const DAY: u64 = 86_400 * SECOND;
const DISCOVERY_INTERVAL: u64 = 120 * SECOND;
const LIFECYCLE_INTERVAL: u64 = 90 * SECOND;
const VOTING_INTERVAL: u64 = 25 * SECOND;
// Allow a queued or briefly contended shared poll to settle before fanning
// out individual checks. The catalogue still uses the 30-second freshness
// label, and observed deadlines and conflicts still prompt individual work.
const VOTING_FALLBACK_AGE: u64 = VOTING_INTERVAL + 15 * SECOND;
const LIGHT_LOCAL_ALLOWANCE: u128 = 100_000_000;
const BOUNDED_PUBLICATION_ALLOWANCE: u128 = 150_000_000;
const BOUNDED_PUBLICATION_RESULT_BYTES: usize = 512 * 1024;
const RETRY: u64 = 15 * SECOND;
const MAX_RETRY: u64 = 300 * SECOND;
// The production 34-node subnet quoted 220,228,534,766 cycles for a
// two-call discovery batch. Reserve space for that prepayment, prior debit
// in the same job and local work. Each batch still uses its actual quote.
const RESERVE_PER_JOB: u128 = 250_000_000_000;
const DAILY_ALLOWANCE: u128 = 960_000_000_000;
const MAX_PILOT_CYCLES: u128 = 500_000_000_000;
const MAX_PILOT_SECONDS: u64 = 2 * 60 * 60;
const PILOT_DEADLINE: &str = "Pilot deadline reached";
const PILOT_ALLOWANCE: &str = "Pilot allowance reached";
const BATCH_PREPAYMENT_LIMIT: &str =
    "Source batch prepayment exceeds the background job reservation";
const JOB_CYCLE_LIMIT: &str = "Background job reservation exhausted";
const LOCAL_WORK_ALLOWANCE: u128 = 500_000_000;
const INSTRUCTION_LIMIT: u64 = 200_000_000;

thread_local! {
    static TIMER: Cell<Option<ic_cdk_timers::TimerId>> = const { Cell::new(None) };
}

#[derive(Clone, Default, CandidType, Deserialize)]
pub(super) struct Schedule {
    enabled: bool,
    next_scan: u64,
    scan_failures: u8,
    next_voting: Option<u64>,
    voting_failures: Option<u8>,
    day: u64,
    reserved_today: u128,
    jobs_started: u64,
    calls: u64,
    reply_bytes: u64,
    last_settled_at: Option<u64>,
    observed_cycle_decrease: u128,
    peak_batch_prepayment: u128,
    state: String,
    pilot: Option<PilotWindow>,
    acquisition: Option<AcquisitionCounts>,
}

#[derive(Clone, CandidType, Deserialize)]
pub struct PilotWindow {
    pub deadline_ns: u64,
    pub cycle_allowance: u128,
    pub accounted_cycles: u128,
}

impl PilotWindow {
    fn stop_reason(&self, now: u64) -> Option<&'static str> {
        if now >= self.deadline_ns {
            Some(PILOT_DEADLINE)
        } else if self.accounted_cycles.saturating_add(RESERVE_PER_JOB) > self.cycle_allowance {
            Some(PILOT_ALLOWANCE)
        } else {
            None
        }
    }
}

#[derive(Clone, Default, CandidType, Deserialize)]
pub struct AcquisitionCounts {
    pub call_deadlines_by_method: BTreeMap<String, u64>,
    pub other_source_rejects: u64,
    pub job_deadlines: u64,
    pub foreground_yields: u64,
}

#[derive(CandidType, Deserialize)]
pub struct ScheduleStatus {
    pub enabled: bool,
    pub jobs_started: u64,
    pub source_calls: u64,
    pub source_reply_bytes: u64,
    pub reserved_today: u128,
    pub daily_allowance: u128,
    pub observed_cycle_decrease: u128,
    pub peak_batch_prepayment: u128,
    pub last_settled_at: Option<u64>,
    pub state: String,
    pub pilot: Option<PilotWindow>,
    pub acquisition: Option<AcquisitionCounts>,
}

impl Schedule {
    pub(super) fn status(&self) -> ScheduleStatus {
        ScheduleStatus {
            enabled: self.enabled,
            jobs_started: self.jobs_started,
            source_calls: self.calls,
            source_reply_bytes: self.reply_bytes,
            reserved_today: self.reserved_today,
            daily_allowance: DAILY_ALLOWANCE,
            observed_cycle_decrease: self.observed_cycle_decrease,
            peak_batch_prepayment: self.peak_batch_prepayment,
            last_settled_at: self.last_settled_at,
            pilot: self.pilot.clone(),
            acquisition: self.acquisition.clone(),
            state: if !self.state.is_empty() {
                self.state.clone()
            } else {
                "Paused".into()
            },
        }
    }

    fn can_reserve(&self, now: u64) -> bool {
        self.day != now / DAY
            || self.reserved_today.saturating_add(RESERVE_PER_JOB) <= DAILY_ALLOWANCE
    }

    pub(super) fn reserve(&mut self, now: u64) {
        if self.day != now / DAY {
            self.day = now / DAY;
            self.reserved_today = 0;
        }
        self.reserved_today += RESERVE_PER_JOB;
        if let Some(pilot) = &mut self.pilot {
            pilot.accounted_cycles += RESERVE_PER_JOB;
        }
        self.jobs_started = self.jobs_started.saturating_add(1);
        self.state = "Checking proposal sources".into();
    }
}

pub(super) fn enabled(state: &State) -> bool {
    state.schedule.as_ref().is_some_and(|policy| policy.enabled)
}

#[cfg(feature = "local-fixtures")]
pub(super) fn manual_available() -> Result<(), String> {
    if STATE.with_borrow(|cell| enabled(cell.get())) {
        Err("Pause the prepared schedule before requesting a manual tick.".into())
    } else {
        Ok(())
    }
}

#[ic_cdk::update]
fn start_prepared_pilot(duration_seconds: u64, cycle_allowance: u128) -> Result<(), String> {
    crate::require_controller()?;
    if !(1..=MAX_PILOT_SECONDS).contains(&duration_seconds) {
        return Err("Pilot duration must be between 1 and 7200 seconds.".into());
    }
    if !(RESERVE_PER_JOB..=MAX_PILOT_CYCLES).contains(&cycle_allowance) {
        return Err(format!(
            "Pilot allowance must be between {} and {} billion cycles.",
            RESERVE_PER_JOB / 1_000_000_000,
            MAX_PILOT_CYCLES / 1_000_000_000
        ));
    }
    let now = time();
    change_schedule(
        true,
        Some(PilotWindow {
            deadline_ns: now.saturating_add(duration_seconds * SECOND),
            cycle_allowance,
            accounted_cycles: 0,
        }),
        now,
    )
}

#[ic_cdk::update]
fn set_prepared_schedule(enabled: bool) -> Result<(), String> {
    crate::require_controller()?;
    change_schedule(enabled, None, time())
}

fn change_schedule(enabled: bool, pilot: Option<PilotWindow>, now: u64) -> Result<(), String> {
    let changed = STATE.with_borrow_mut(|cell| {
        let mut state = cell.get().clone();
        let policy = state.schedule.get_or_insert_with(Schedule::default);
        if pilot.is_some() && policy.enabled {
            return Err("Pause the running schedule before starting a new pilot.".to_owned());
        }
        if policy.enabled == enabled {
            return Ok(false);
        }
        if let Some(pilot) = pilot {
            policy.pilot = Some(pilot);
        }
        if enabled {
            if let Some(reason) = policy
                .pilot
                .as_ref()
                .and_then(|window| window.stop_reason(now))
            {
                return Err(reason.into());
            }
            policy.next_scan = now;
            policy.next_voting = None;
        }
        policy.enabled = enabled;
        policy.state = if enabled { "Scheduled" } else { "Paused" }.into();
        state.fence();
        publish(cell, state);
        Ok(true)
    })?;
    if changed {
        cancel_timer();
        if enabled {
            arm(SECOND);
        }
    }
    Ok(())
}

pub(super) fn restore() {
    STATE.with_borrow_mut(|cell| {
        if cell.get().work.is_some() {
            let mut state = cell.get().clone();
            state.fence();
            if let Some(policy) = &mut state.schedule
                && policy.enabled
            {
                policy.state = "Resuming after upgrade".into();
            }
            publish(cell, state);
        } else {
            certified_data_set(sha256(&catalogue_bytes(cell.get())));
        }
    });
    if STATE.with_borrow(|cell| enabled(cell.get())) {
        arm(SECOND);
    }
}

fn cancel_timer() {
    if let Some(id) = TIMER.take() {
        ic_cdk_timers::clear_timer(id);
    }
}

fn arm(delay: u64) {
    let (generation, deadline) = STATE.with_borrow(|cell| {
        let state = cell.get();
        let deadline = state
            .schedule
            .as_ref()
            .and_then(|policy| policy.pilot.as_ref())
            .map(|pilot| pilot.deadline_ns);
        (state.generation, deadline)
    });
    let delay = delay
        .max(SECOND)
        .min(deadline.map_or(u64::MAX, |end| end.saturating_sub(time())));
    cancel_timer();
    TIMER.set(Some(ic_cdk_timers::set_timer(
        Duration::from_nanos(delay),
        run(generation),
    )));
}

async fn run(generation: u64) {
    let now = time();
    let stopped = STATE.with_borrow_mut(|cell| {
        let current = cell.get();
        if current.generation != generation || !enabled(current) {
            return false;
        }
        let Some(reason) = current
            .schedule
            .as_ref()
            .and_then(|policy| policy.pilot.as_ref())
            .and_then(|pilot| pilot.stop_reason(now))
        else {
            return false;
        };
        let mut state = current.clone();
        let policy = state.schedule.as_mut().expect("active pilot");
        policy.enabled = false;
        policy.state = reason.into();
        state.fence();
        publish(cell, state);
        true
    });
    if stopped {
        TIMER.take();
        return;
    }
    let next = STATE.with_borrow(|cell| {
        let state = cell.get();
        let policy = state.schedule.as_ref().filter(|policy| policy.enabled)?;
        if state.generation != generation {
            return None;
        }
        if !policy.can_reserve(now) {
            return Some((None, (now / DAY + 1) * DAY, "Daily work allowance reached"));
        }
        let (at, work) = next_work(state, policy, now);
        Some(((at <= now).then_some(work), at, "Scheduled"))
    });
    let Some((work, at, waiting)) = next else {
        return;
    };
    TIMER.take();
    let Some(work) = work else {
        if waiting != "Scheduled" {
            show_wait(generation, waiting);
        }
        arm(at.saturating_sub(now));
        return;
    };
    let guard = match RequestGuard::background(RESERVE_PER_JOB) {
        Ok(guard) => guard,
        Err(waiting) => {
            show_wait(generation, waiting);
            arm(RETRY);
            return;
        }
    };
    let generation = begin(work.clone(), true);
    arm(DEADLINE + SECOND);
    let mut request = Request::new(guard.0);
    request.scheduled = Some(ScheduledRequest::new(generation));
    match work {
        Work::Discover => discover(generation, request).await,
        Work::Voting => observe_voting_page(generation, request).await,
        Work::Refresh(id) => {
            let entry = STATE.with_borrow(|cell| cell.get().entries[&id].clone());
            let _ = tick(generation, request, id, entry).await;
        }
    }
    drop(guard);
    if STATE.with_borrow(|cell| cell.get().generation == generation) {
        cancel_timer();
        if STATE.with_borrow(|cell| enabled(cell.get())) {
            arm(SECOND);
        }
    }
}

fn show_wait(generation: u64, waiting: &str) {
    STATE.with_borrow_mut(|cell| {
        let current = cell.get();
        if current.generation != generation
            || current
                .schedule
                .as_ref()
                .is_none_or(|policy| policy.state == waiting)
        {
            return;
        }
        let mut state = current.clone();
        state.schedule.as_mut().expect("schedule exists").state = waiting.into();
        publish(cell, state);
    });
}

fn next_work(state: &State, policy: &Schedule, now: u64) -> (u64, Work) {
    let refreshes = state
        .entries
        .iter()
        .filter(|(_, entry)| entry.refreshable())
        .map(|(&id, entry)| {
            let listed = entry.listed_accepting();
            let deadline = listed
                .or(entry.snapshot.observed.as_ref())
                .and_then(|row| row.deadline_seconds)
                .map(|seconds| seconds.saturating_mul(SECOND));
            let fallback = entry.last_attempt.saturating_add(LIFECYCLE_INTERVAL);
            let interval =
                listed
                    .zip(entry.evidence_basis.as_ref())
                    .map_or(fallback, |(row, basis)| {
                        // A successful page moves this deadline. If the page
                        // backs off, exact work still wakes when its grace ends.
                        let page_due = row.received_at_ns.saturating_add(VOTING_FALLBACK_AGE);
                        let lifecycle = fallback.max(page_due);
                        if entry.has_sufficient_evidence() {
                            lifecycle
                        } else {
                            basis.refresh_after_ns.min(lifecycle)
                        }
                    });
            let check = if entry.last_attempt == 0
                || matches!(entry.listed_voting, Some(ListedVoting::Recheck))
            {
                0
            } else if let Some(deadline) =
                deadline.filter(|&deadline| deadline > entry.last_attempt)
            {
                interval.min(deadline)
            } else {
                interval
            };
            let at = entry.retry_at.unwrap_or(check);
            let expiry_due =
                deadline.is_some_and(|end| end <= now && end > entry.last_attempt && at <= now);
            (if expiry_due { 0 } else { at }, Work::Refresh(id))
        });
    let voting = state
        .entries
        .values()
        .any(|entry| entry.snapshot.result.is_some())
        .then_some((policy.next_voting.unwrap_or(now), Work::Voting));
    std::iter::once((policy.next_scan, Work::Discover))
        .chain(refreshes)
        .chain(voting)
        .min_by_key(|(at, _)| *at)
        .expect("discovery is scheduled")
}

fn retry_delay(failures: u8) -> u64 {
    (RETRY << failures.saturating_sub(1).min(5)).min(MAX_RETRY)
}

fn publication_allowance(state: &State, scheduled: &ScheduledRequest, healthy: bool) -> u128 {
    if matches!(state.work, Some(Work::Voting)) || scheduled.retained_snapshot {
        return LIGHT_LOCAL_ALLOWANCE;
    }
    let result_bytes: usize = state
        .entries
        .values()
        .filter_map(|entry| entry.snapshot.result.as_ref().map(Vec::len))
        .sum();
    if healthy && scheduled.stop.is_none() && result_bytes <= BOUNDED_PUBLICATION_RESULT_BYTES {
        BOUNDED_PUBLICATION_ALLOWANCE
    } else {
        LOCAL_WORK_ALLOWANCE
    }
}

pub(super) fn settled(state: &mut State, request: &Request, healthy: bool) {
    let Some(scheduled) = &request.scheduled else {
        return;
    };
    // Size the margin from the updated state before encoding, certification
    // and stable publication. The balance sample records the observed debit.
    // An interrupted job that cannot settle keeps its full reservation.
    let local_allowance = publication_allowance(state, scheduled, healthy);
    let Some(policy) = &mut state.schedule else {
        return;
    };
    let now = time();
    let usage = request.usage();
    policy.calls = policy.calls.saturating_add(u64::from(usage.calls));
    policy.reply_bytes = policy.reply_bytes.saturating_add(usage.source_bytes);
    let debit = usage.balance_before.saturating_sub(usage.balance_after);
    policy.observed_cycle_decrease = policy.observed_cycle_decrease.saturating_add(debit);
    policy.peak_batch_prepayment = policy
        .peak_batch_prepayment
        .max(scheduled.peak_batch_prepayment);
    let accounted = debit.saturating_add(local_allowance);
    policy.reserved_today = policy
        .reserved_today
        .saturating_sub(RESERVE_PER_JOB)
        .saturating_add(accounted);
    if let Some(pilot) = &mut policy.pilot {
        pilot.accounted_cycles = pilot
            .accounted_cycles
            .saturating_sub(RESERVE_PER_JOB)
            .saturating_add(accounted);
    }
    let acquisition = policy
        .acquisition
        .get_or_insert_with(AcquisitionCounts::default);
    for receipt in &request.receipts {
        if let Some(reason) = &receipt.reject {
            if reason.starts_with("call rejected: 6 - Call deadline has expired") {
                let count = acquisition
                    .call_deadlines_by_method
                    .entry(receipt.method.clone())
                    .or_default();
                *count = count.saturating_add(1);
            } else {
                acquisition.other_source_rejects =
                    acquisition.other_source_rejects.saturating_add(1);
            }
        }
    }
    acquisition.job_deadlines = acquisition
        .job_deadlines
        .saturating_add(u64::from(scheduled.job_deadline));
    acquisition.foreground_yields = acquisition.foreground_yields.saturating_add(u64::from(
        scheduled.stop == Some("Yielded to interactive review"),
    ));
    policy.last_settled_at = Some(now);
    if matches!(
        scheduled.stop,
        Some(BATCH_PREPAYMENT_LIMIT | JOB_CYCLE_LIMIT)
    ) {
        // A retry under the same reservation can hit the same hard limit.
        // Preserve the certified reason and require deliberate operator action.
        policy.enabled = false;
    }
    policy.state = scheduled
        .stop
        .unwrap_or(if healthy {
            "Scheduled"
        } else {
            "Retry scheduled"
        })
        .into();
    if matches!(state.work, Some(Work::Discover)) {
        policy.scan_failures = if healthy {
            0
        } else {
            policy.scan_failures.saturating_add(1)
        };
        policy.next_scan = now.saturating_add(if healthy {
            DISCOVERY_INTERVAL
        } else {
            retry_delay(policy.scan_failures)
        });
    }
    if matches!(state.work, Some(Work::Voting)) {
        let failures = if healthy {
            0
        } else {
            policy.voting_failures.unwrap_or(0).saturating_add(1)
        };
        policy.voting_failures = Some(failures);
        policy.next_voting = Some(now.saturating_add(if healthy {
            VOTING_INTERVAL
        } else {
            retry_delay(failures)
        }));
    }
}

pub(super) fn update_retry(entry: &mut Entry, request: &Request, healthy: bool) {
    if request.scheduled.is_none() {
        return;
    }
    let failures = if healthy {
        0
    } else {
        entry.failures.unwrap_or(0).saturating_add(1)
    };
    entry.failures = Some(failures);
    entry.retry_at = (failures > 0).then(|| time().saturating_add(retry_delay(failures)));
}

pub(super) fn interrupted(request: &Request) -> bool {
    request
        .scheduled
        .as_ref()
        .is_some_and(|scheduled| scheduled.stop.is_some())
}

pub(in crate::on_demand) struct ScheduledRequest {
    generation: u64,
    peak_batch_prepayment: u128,
    retained_snapshot: bool,
    pub(in crate::on_demand) job_deadline: bool,
    stop: Option<&'static str>,
}

impl ScheduledRequest {
    fn new(generation: u64) -> Self {
        Self {
            generation,
            peak_batch_prepayment: 0,
            retained_snapshot: false,
            job_deadline: false,
            stop: None,
        }
    }

    pub(super) fn retain_accepted_snapshot(&mut self) {
        self.retained_snapshot = true;
    }

    pub(in crate::on_demand) fn check(&mut self) -> Result<(), LiveError> {
        if self.stop.is_none() {
            self.stop = if FOREGROUND_WAIT_UNTIL.get() > time() {
                Some("Yielded to interactive review")
            } else if let Some(reason) = STATE.with_borrow(|cell| {
                let state = cell.get();
                if state.generation != self.generation {
                    return Some("Schedule changed");
                }
                state
                    .schedule
                    .as_ref()
                    .and_then(|policy| policy.pilot.as_ref())
                    .filter(|pilot| time() >= pilot.deadline_ns)
                    .map(|_| PILOT_DEADLINE)
            }) {
                Some(reason)
            } else if call_context_instruction_counter() >= INSTRUCTION_LIMIT {
                Some("Background instruction allowance reached")
            } else {
                None
            };
        }
        match self.stop {
            Some(_) => Err(LiveError::PublicBudget),
            None => Ok(()),
        }
    }

    pub(in crate::on_demand) fn admit(
        &mut self,
        balance_before: u128,
        prepayment: u128,
    ) -> Result<(), LiveError> {
        self.check()?;
        self.peak_batch_prepayment = self.peak_batch_prepayment.max(prepayment);
        let debit = balance_before.saturating_sub(canister_cycle_balance());
        if let Some(reason) = cycle_stop(debit, prepayment) {
            self.stop = Some(reason);
            return Err(LiveError::CycleBalance);
        }
        Ok(())
    }
}

fn cycle_stop(debit: u128, prepayment: u128) -> Option<&'static str> {
    let batch_budget = prepayment.saturating_add(LOCAL_WORK_ALLOWANCE);
    if batch_budget > RESERVE_PER_JOB {
        Some(BATCH_PREPAYMENT_LIMIT)
    } else if debit.saturating_add(batch_budget) > RESERVE_PER_JOB {
        Some(JOB_CYCLE_LIMIT)
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bounded_publication_margin_requires_healthy_work_and_small_active_results() {
        let mut state = State {
            work: Some(Work::Discover),
            ..State::default()
        };
        let mut request = ScheduledRequest::new(1);
        assert_eq!(
            publication_allowance(&state, &request, true),
            BOUNDED_PUBLICATION_ALLOWANCE
        );
        assert_eq!(
            publication_allowance(&state, &request, false),
            LOCAL_WORK_ALLOWANCE
        );
        request.stop = Some("Paused");
        assert_eq!(
            publication_allowance(&state, &request, true),
            LOCAL_WORK_ALLOWANCE
        );
        request.stop = None;

        let entry = |size| Entry {
            title: None,
            family: None,
            last_attempt: 0,
            failures: None,
            retry_at: None,
            action: None,
            provider: None,
            evidence_basis: None,
            listed_voting: None,
            recheck_identity: None,
            snapshot_sha256: None,
            snapshot: PreparedSnapshot {
                result: Some(vec![0; size]),
                ..PreparedSnapshot::default()
            },
        };
        state.work = Some(Work::Refresh(1));
        state.entries.insert(1, entry(MAX_RESULT_BYTES));
        state.entries.insert(2, entry(MAX_RESULT_BYTES));
        assert_eq!(
            publication_allowance(&state, &request, true),
            BOUNDED_PUBLICATION_ALLOWANCE
        );
        state.entries.insert(3, entry(1));
        assert_eq!(
            publication_allowance(&state, &request, true),
            LOCAL_WORK_ALLOWANCE
        );
    }

    #[test]
    fn admission_accounts_for_production_prepayment_and_consumed_cycles_separately() {
        let production_quote = 220_228_534_766;
        let remaining = RESERVE_PER_JOB - production_quote - LOCAL_WORK_ALLOWANCE;
        assert_eq!(cycle_stop(0, production_quote), None);
        assert_eq!(cycle_stop(remaining, production_quote), None);
        assert_eq!(
            cycle_stop(remaining + 1, production_quote),
            Some(JOB_CYCLE_LIMIT)
        );
        assert_eq!(
            cycle_stop(0, RESERVE_PER_JOB - LOCAL_WORK_ALLOWANCE + 1),
            Some(BATCH_PREPAYMENT_LIMIT)
        );
    }

    #[test]
    fn reservations_are_charged_once_and_reset_at_the_next_utc_day() {
        let mut schedule = Schedule {
            day: 4,
            reserved_today: DAILY_ALLOWANCE - RESERVE_PER_JOB,
            ..Schedule::default()
        };
        assert!(schedule.can_reserve(4 * DAY));
        schedule.reserve(4 * DAY);
        assert!(!schedule.can_reserve(5 * DAY - 1));
        assert!(schedule.can_reserve(5 * DAY));
        schedule.reserve(5 * DAY);
        assert_eq!(schedule.reserved_today, RESERVE_PER_JOB);
        assert_eq!(schedule.jobs_started, 2);
    }

    #[test]
    fn short_page_delay_defers_fallback_but_expiry_and_conflicts_do_not_wait() {
        let row = PreparedObservation {
            decision_status: 1,
            reward_status: Some(1),
            deadline_seconds: Some(240),
            received_at_ns: 200 * SECOND,
            receipt_sha256: [1; 32],
            hydrated: Some(false),
        };
        let mut state = State::default();
        state.entries.insert(
            1,
            Entry {
                title: None,
                family: None,
                last_attempt: 100 * SECOND,
                failures: None,
                retry_at: None,
                action: None,
                provider: None,
                evidence_basis: Some(PreparedBasis {
                    registry_version: Some(1),
                    prepared_at_ns: 100 * SECOND,
                    refresh_after_ns: 900 * SECOND,
                    analysis_version: nexus_review_engine::ANALYSIS_VERSION,
                    revalidation: None,
                }),
                snapshot: PreparedSnapshot {
                    result: Some(vec![1]),
                    ..PreparedSnapshot::default()
                },
                snapshot_sha256: None,
                recheck_identity: None,
                listed_voting: Some(ListedVoting::Accepting(row.clone())),
            },
        );
        let policy = Schedule {
            next_scan: 299 * SECOND,
            next_voting: Some(225 * SECOND),
            ..Schedule::default()
        };
        assert!(matches!(
            next_work(&state, &policy, 231 * SECOND),
            (_, Work::Voting)
        ));
        assert!(matches!(
            next_work(&state, &policy, 240 * SECOND),
            (0, Work::Refresh(1))
        ));
        let entry = state.entries.get_mut(&1).unwrap();
        entry.listed_voting = Some(ListedVoting::Accepting(PreparedObservation {
            deadline_seconds: Some(270),
            ..row
        }));
        assert!(matches!(
            next_work(&state, &policy, 241 * SECOND),
            (at, Work::Voting) if at == 225 * SECOND
        ));
        let voting_backoff = Schedule {
            next_voting: Some(275 * SECOND),
            ..policy.clone()
        };
        assert!(matches!(
            next_work(&state, &voting_backoff, 231 * SECOND),
            (at, Work::Refresh(1)) if at == 240 * SECOND
        ));
        state.entries.get_mut(&1).unwrap().listed_voting = Some(ListedVoting::Recheck);
        assert!(matches!(
            next_work(&state, &policy, 201 * SECOND),
            (0, Work::Refresh(1))
        ));
    }

    #[test]
    fn discovery_retries_back_off_with_a_cap() {
        assert_eq!(retry_delay(1), 15 * SECOND);
        assert_eq!(retry_delay(2), 30 * SECOND);
        assert_eq!(retry_delay(u8::MAX), MAX_RETRY);
    }
}
