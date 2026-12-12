"""Conservative attended-pilot reserve check. Amounts are cycles and times are seconds."""
import json
import sys
from dataclasses import asdict, dataclass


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


def monitor_stream(lines, output, settlement_seconds=135):
    """Emit the operator verdict and both floors for each chronological observation."""
    if not 120 <= settlement_seconds <= 150:
        raise ValueError("settlement must cover the request deadline with bounded slack")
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
