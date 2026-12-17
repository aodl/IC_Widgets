//! Interpret a recent public Governance reply without inferring closure from
//! decision status, list omission, ballots, or the browser clock alone.

use super::ProposalInfo;

const NANOS_PER_SECOND: u64 = 1_000_000_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum VotingWindow {
    AcceptingVotes,
    ConfirmedClosed,
    Ineligible,
    Unknown,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct VotingObservation {
    pub decision_status: i32,
    pub reward_status: Option<i32>,
    pub effective_deadline_seconds: Option<u64>,
    pub executed_seconds: u64,
    pub failed_seconds: Option<u64>,
    pub received_at_ns: u64,
}

impl VotingObservation {
    pub fn new(proposal: &ProposalInfo, received_at_ns: u64) -> Self {
        Self {
            decision_status: proposal.status,
            reward_status: proposal.reward_status,
            effective_deadline_seconds: proposal.deadline_timestamp_seconds,
            executed_seconds: proposal.executed_timestamp_seconds,
            failed_seconds: proposal.failed_timestamp_seconds,
            received_at_ns,
        }
    }

    pub fn awaiting_decision(self) -> bool {
        self.decision_status == 1
    }

    /// Used at reconciliation time for a fresh, authoritative reply. A stale
    /// observation may be displayed as history but cannot authorise retirement.
    pub fn voting_window(self, now_ns: u64, max_age_ns: u64) -> VotingWindow {
        let Some(age) = now_ns.checked_sub(self.received_at_ns) else {
            return VotingWindow::Unknown;
        };
        if age > max_age_ns {
            return VotingWindow::Unknown;
        }
        if self.reward_status == Some(4) {
            return VotingWindow::Ineligible;
        }
        match (self.reward_status, self.effective_deadline_seconds) {
            (Some(1), Some(deadline)) if deadline != 0 && now_ns / NANOS_PER_SECOND < deadline => {
                VotingWindow::AcceptingVotes
            }
            (Some(2 | 3), Some(deadline))
                if deadline != 0 && self.received_at_ns / NANOS_PER_SECOND >= deadline =>
            {
                VotingWindow::ConfirmedClosed
            }
            _ => VotingWindow::Unknown,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn observed(
        decision_status: i32,
        reward: Option<i32>,
        deadline: Option<u64>,
    ) -> VotingObservation {
        VotingObservation {
            decision_status,
            reward_status: reward,
            effective_deadline_seconds: deadline,
            executed_seconds: if decision_status == 4 { 5 } else { 0 },
            failed_seconds: (decision_status == 5).then_some(5),
            received_at_ns: 10 * NANOS_PER_SECOND,
        }
    }

    fn at(row: VotingObservation, seconds: u64) -> VotingWindow {
        row.voting_window(seconds * NANOS_PER_SECOND, 10 * NANOS_PER_SECOND)
    }

    #[test]
    fn decided_public_proposals_can_still_accept_votes() {
        for status in [2, 3, 4, 5] {
            let row = observed(status, Some(1), Some(18));
            assert!(!row.awaiting_decision());
            assert_eq!(at(row, 14), VotingWindow::AcceptingVotes);
        }
    }

    #[test]
    fn fresh_closure_can_coexist_with_an_open_decision() {
        for status in [2, 3] {
            let row = observed(1, Some(status), Some(10));
            assert!(row.awaiting_decision());
            assert_eq!(at(row, 11), VotingWindow::ConfirmedClosed);
            assert_eq!(at(row, 21), VotingWindow::Unknown);
        }
    }

    #[test]
    fn a_deadline_can_prompt_refresh_but_never_confirms_closure() {
        let row = observed(4, Some(1), Some(12));
        assert_eq!(at(row, 12), VotingWindow::Unknown);
        let extended = VotingObservation {
            received_at_ns: 12 * NANOS_PER_SECOND,
            effective_deadline_seconds: Some(20),
            ..row
        };
        assert_eq!(at(extended, 12), VotingWindow::AcceptingVotes);
    }

    #[test]
    fn missing_conflicting_and_from_the_future_are_unknown() {
        for (reward, deadline) in [
            (None, Some(1)),
            (Some(2), None),
            (Some(2), Some(11)),
            (Some(3), Some(0)),
        ] {
            assert_eq!(at(observed(1, reward, deadline), 11), VotingWindow::Unknown);
        }
        assert_eq!(at(observed(1, Some(1), Some(18)), 9), VotingWindow::Unknown);
    }

    #[test]
    fn ineligible_has_its_own_public_scope() {
        assert_eq!(at(observed(1, Some(4), None), 11), VotingWindow::Ineligible);
    }
}
