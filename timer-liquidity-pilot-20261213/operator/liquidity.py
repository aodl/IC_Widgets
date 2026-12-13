"""Attended working capital for the frozen 34-node Reviewer."""
from dataclasses import dataclass
from prepared_pilot_reserves import ReserveMonitor

TIMER_WORKING_CAPITAL = 230_000_000_000
TIMER_SETTLEMENT_SECONDS = 145


@dataclass
class WorkingCapitalMonitor:
    reserve: ReserveMonitor
    provisioned: bool = False
    timer_until: float | None = None

    def assess(self, sample, now, foreground_started_at=None):
        full = sample.committed_floor + sample.unused_foreground_provision + TIMER_WORKING_CAPITAL
        verdict = self.reserve.assess(sample, now, foreground_started_at)
        if verdict not in ("funded", "await-foreground-settlement"):
            return verdict
        if sample.liquid >= full:
            self.provisioned = True
            self.timer_until = None
            return "funded"
        if self.timer_until is None:
            # This is dedicated working capital funded before dispatch. A
            # lower observation carries no credit or assumed refund.
            if not self.provisioned:
                return "timer-working-capital-was-not-established"
            self.timer_until = now + TIMER_SETTLEMENT_SECONDS
        if now >= self.timer_until:
            return "timer-working-capital-did-not-settle"
        return verdict if verdict == "await-foreground-settlement" else "timer-working-capital-in-use"
