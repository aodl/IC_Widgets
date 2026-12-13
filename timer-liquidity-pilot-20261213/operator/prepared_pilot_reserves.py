"""Conservative attended-pilot reserve check. Amounts are cycles and times are seconds."""
import json
import sys
from dataclasses import asdict, dataclass
from datetime import datetime
from math import ceil


@dataclass(frozen=True)
class ReserveSample:
    liquid: int
    protected: int
    background_remaining: int
    foreground_provision: int
    foreground_contingency: int
    idle_remaining: int
    management_reserved: int = 0
    verified_foreground_prepaid: int = 0

    @property
    def committed_floor(self) -> int:
        return self.protected + self.background_remaining + self.foreground_contingency + self.idle_remaining

    @property
    def unused_foreground_provision(self) -> int:
        return self.foreground_provision - self.verified_foreground_prepaid


@dataclass
class ReserveMonitor:
    settlement_seconds: int
    last_fully_funded_at: float | None = None
    pending_until: float | None = None

    def __post_init__(self):
        if not 120 <= self.settlement_seconds <= 150:
            raise ValueError("settlement must cover the request deadline with bounded slack")

    def assess(self, sample: ReserveSample, now: float, foreground_started_at: float | None = None) -> str:
        """The optional start time comes from a timed attended request.

        A pending verdict suspends further operator-initiated foreground work.
        Only a verified prepayment can reduce the unused foreground provision.
        Production currently supplies no verified individual prepayment amount.
        """
        if any(amount < 0 for amount in vars(sample).values()):
            raise ValueError("cycle values must be nonnegative")
        if sample.verified_foreground_prepaid > sample.foreground_provision:
            raise ValueError("verified foreground prepayment exceeds its provision")
        if sample.management_reserved != 0:
            return "management-reservation-changed"
        if sample.liquid < sample.protected:
            return "protected-reserve-shortfall"
        if sample.liquid < sample.committed_floor:
            return "committed-reserve-shortfall"
        if sample.liquid >= sample.committed_floor + sample.unused_foreground_provision:
            if sample.verified_foreground_prepaid == 0:
                self.last_fully_funded_at = now
                self.pending_until = None
            return "funded"
        if self.pending_until is None:
            if (
                self.last_fully_funded_at is None
                or foreground_started_at is None
                or not self.last_fully_funded_at <= foreground_started_at <= now
                or now >= foreground_started_at + self.settlement_seconds
            ):
                return "foreground-provision-shortfall"
            self.pending_until = foreground_started_at + self.settlement_seconds
        if now >= self.pending_until:
            return "foreground-provision-shortfall"
        return "await-foreground-settlement"


def live_reserve_sample(gate, status, catalogue, now):
    """Adapt authenticated management status and the existing certified operator report."""
    def number(value):
        return int(str(value).replace("_", ""))

    verified_at = datetime.fromisoformat(catalogue["checkedAt"].replace("Z", "+00:00")).timestamp()
    if catalogue["trust"] != "IC root" or abs(now - verified_at) > 30:
        raise ValueError("the certified operator observation is unavailable or too far from the resource sample")
    if bytes(status["module_hash"][0]).hex() != gate["certifiedModule"] or status["settings"] != gate["settings"]:
        raise ValueError("the module identity or management settings changed")
    if status["status"] != {"running": None}:
        raise ValueError("Reviewer is not running")
    stable = number(status["memory_metrics"]["stable_memory_size"])
    if stable > gate["stableBytes"] + gate["stableGrowthRemainingBytes"]:
        raise ValueError("stable allocation exceeds the protected growth provision")

    service = catalogue["scheduler"]
    pilot = service["pilot"]
    allowance = number(pilot["allowanceCycles"])
    accounted = number(pilot["accountedCycles"])
    if allowance != gate["pilotAllowance"] or not 0 <= accounted <= allowance:
        raise ValueError("unexpected pilot accounting")
    deadline = number(pilot["deadlineNs"]) / 1e9
    if number(pilot["deadlineNs"]) != gate["pilotDeadlineNs"]:
        raise ValueError("the authorised pilot window changed")
    baseline_idle = gate["projectedIdleCyclesPerDay"]
    idle = max(baseline_idle, number(status["idle_cycles_burned_per_day"]))
    added_idle = idle - baseline_idle
    freezing_seconds = number(gate["settings"]["freezing_threshold"])
    added_freezing = (added_idle * freezing_seconds + 86_399) // 86_400
    protected = gate["protectedOperatingRollback"] + added_idle * 21 + added_freezing
    idle_seconds = ceil(max(0, deadline - now))
    idle_remaining = (idle * idle_seconds + 86_399) // 86_400
    active = service["enabled"]
    return ReserveSample(
        liquid=number(status["cycles"]),
        protected=protected,
        background_remaining=allowance - accounted if active else 0,
        foreground_provision=gate["foregroundPrepay"] if active else 0,
        foreground_contingency=gate["foregroundContingency"],
        idle_remaining=idle_remaining if active else 0,
        management_reserved=number(status["reserved_cycles"]),
    )


def monitor_stream(lines, output, settlement_seconds=135):
    """Emit the operator verdict and both floors for each chronological observation."""
    monitor = ReserveMonitor(settlement_seconds)
    previous = float("-inf")
    for line in lines:
        item = json.loads(line)
        now = item["at"]
        if now < previous:
            raise ValueError("observations must be chronological")
        previous = now
        sample = ReserveSample(**item["cycles"])
        verdict = monitor.assess(sample, now, item.get("foreground_started_at"))
        print(json.dumps({
            "at": now,
            "verdict": verdict,
            "cycles": asdict(sample),
            "committed_floor": sample.committed_floor,
            "unused_foreground_provision": sample.unused_foreground_provision,
            "pending_until": monitor.pending_until,
        }), file=output, flush=True)
        if verdict not in ("funded", "await-foreground-settlement"):
            return 2
    # Losing the observation stream while awaiting settlement is a stop.
    return 2 if monitor.pending_until is not None else 0


if __name__ == "__main__":
    raise SystemExit(monitor_stream(sys.stdin, sys.stdout))
