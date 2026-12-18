"""Run the accounting bracket against live reads from the disposable IC fixture."""
from datetime import datetime, timezone
import json
import sys
import time
from types import SimpleNamespace

import attend
from liquidity import TIMER_WORKING_CAPITAL


def request(read):
    print(read, flush=True)
    return json.loads(sys.stdin.readline())


def run():
    opening = json.loads(sys.stdin.readline())
    gate = dict(certifiedModule=opening["module"], settings=opening["status"]["settings"],
                stableBytes=opening["status"]["memory_metrics"]["stable_memory_size"], stableGrowthRemainingBytes=8 * 1024**2,
                foregroundPrepay=925_000_000_000, foregroundContingency=100_000_000_000,
                protectedOperatingRollback=1_628_385_296_192, projectedIdleCyclesPerDay=15_563_859_503,
                pilotAllowance=500_000_000_000, pilotDeadlineNs=opening["deadline"], timerWorkingCapital=TIMER_WORKING_CAPITAL)
    op = attend.Attendance(gate)
    op.monitor.last_fully_funded_at = opening["at"]
    op.working.provisioned = True
    replica_time = opening["at"]

    def certified(_timeout):
        nonlocal replica_time
        row = request("catalogue")
        replica_time = row.pop("at")
        row["checkedAt"] = datetime.fromtimestamp(replica_time, timezone.utc).isoformat()
        return row

    def management(_args, _timeout):
        nonlocal replica_time
        reply = request("management")
        replica_time = reply["at"]
        return reply["status"]

    attend.observed = certified
    attend.fetch = management
    attend.time = SimpleNamespace(time=lambda: replica_time, monotonic=time.monotonic)

    verdict = None
    foreground_complete = False
    for line in sys.stdin:
        event = json.loads(line)
        if event.get("event") == "foreground":
            assert op.admits_foreground(verdict, requested=True, useful=True)
            op.foreground_started = event["at"]
            foreground_complete = False
            print("launched", flush=True)
            continue
        if event.get("event") == "foreground-complete":
            foreground_complete = True
            print("settled", flush=True)
            continue
        try:
            status, row, at = attend.aligned(gate, time.monotonic() + attend.STREAM_LIMIT - 3)
            verdict, _ = op.assess(status, row, at)
        except (ValueError, KeyError) as error:
            print(str(error), flush=True)
            continue
        if foreground_complete and verdict == "funded":
            op.foreground_started = None
        print(verdict, flush=True)


if __name__ == "__main__":
    run()
