"""Two real monitoring processes, with a file-based transport for deterministic faults."""
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import signal
import subprocess
import sys
import time
from types import SimpleNamespace

import attend
from liquidity import TIMER_WORKING_CAPITAL

root = attend.ROOT
kind = sys.argv[1]
phase = 0
attend.STREAM_LIMIT = 8  # Shorten only the fault replay, not production.
settings = {"freezing_threshold":"2592000"}
if len(sys.argv) > 2:
    deadline = attend.read(root/"activation.json")["scheduler"]["pilot"]["deadlineNs"]
else:
    deadline = int((time.time()+600)*1e9)
gate = dict(certifiedModule="ab", settings=settings, stableBytes=10, stableGrowthRemainingBytes=0,
            foregroundPrepay=925_000_000_000, foregroundContingency=100_000_000_000,
            protectedOperatingRollback=1_628_385_296_192, projectedIdleCyclesPerDay=15_563_859_503,
            pilotAllowance=500_000_000_000, pilotDeadlineNs=deadline, timerWorkingCapital=TIMER_WORKING_CAPITAL,
            fundedAt=time.time()-1)
status = dict(module_hash=[[171]], settings=settings, status={"running":None},
              memory_metrics={"stable_memory_size":10}, idle_cycles_burned_per_day=15_563_859_503,
              cycles=3_391_600_000_000, reserved_cycles=0)


def catalogue():
    resume = not (root/"fixture-paused").exists()
    batches = (phase + 1) // 2
    counted = (batches // 2) * 2_000_000_000 + batches % 2 * 250_000_000_000
    return dict(trust="IC root", checkedAt=datetime.now(timezone.utc).isoformat(), entries=[],
                discovery={"observedAtNs":None}, scheduler=dict(enabled=resume,
                dailyAllowanceCycles=960_000_000_000, lastSettledAtNs=batches // 2,
                pilot=dict(allowanceCycles=500_000_000_000, accountedCycles=counted, deadlineNs=deadline)))


def pause():
    (root/"fixture-paused").touch()


attend.live_transport = lambda: SimpleNamespace(observe=catalogue, pause=pause, sleep=lambda _:time.sleep(0.1),
    certified=lambda row:attend.atomic(root/"certified-pause.json", row),
    log=lambda event, detail:attend.record("stop.jsonl", {"event":event,"detail":detail}),
    activation_known=lambda:True, owned_window=lambda _:True)


if len(sys.argv)>2:
    attend.watchdog()
    raise SystemExit


def next_observation(_gate, _deadline):
    row = catalogue()
    if (root/"fault").exists():
        if kind=="malformed":
            attend.fetch = lambda _args, _timeout: {"trust":"IC root","reviewer":attend.REVIEWER,"checkedAt":"invalid"}
            attend.observed()
        elif kind=="reserve":
            return {**status, "cycles":1_600_000_000_000}, row, time.time()
        elif kind=="malformed-heartbeat":
            attend.atomic(root/"heartbeat.json", {"at":[]})
            for _ in range(32):
                if (root/"certified-pause.json").exists():
                    return status, catalogue(), time.time()
                delay(0.25)
            raise RuntimeError("watchdog did not act on a malformed heartbeat")
        elif kind=="stale":
            attend.fetch = lambda _args, _timeout: {"trust":"IC root","reviewer":attend.REVIEWER,
                "checkedAt":datetime.fromtimestamp(time.time()-40, timezone.utc).isoformat()}
            attend.observed()
    return status, row, time.time()


def turnover(args, timeout):
    global phase
    if args == attend.PUBLIC:
        return {**catalogue(), "reviewer":attend.REVIEWER}
    assert args == attend.MANAGEMENT and timeout > 0
    phase += 1
    batches = (phase + 1) // 2
    if phase > 12:
        return {**status, "cycles":1_600_000_000_000}
    debit = (batches // 2) * 2_000_000_000
    held = batches % 2 * 330_463_000_000
    return {**status, "cycles":status["cycles"] - debit - held}


attend.atomic(root/"activation.json", catalogue())
attend.atomic(root/"heartbeat.json", {"at":time.time(),"verdict":"dispatching"})
watcher=subprocess.Popen([sys.executable, __file__,kind,"watchdog"],start_new_session=True,
                         stdin=subprocess.DEVNULL)
for _ in range(50):
    if (root/"watchdog-heartbeat.json").exists():
        break
    time.sleep(0.05)
else:
    raise RuntimeError("watchdog did not initialise")
if kind == "turnover":
    attend.fetch = turnover
else:
    attend.aligned = next_observation
# Accelerate only the sampling cadence, leaving both checks and the stop path intact.
delay=time.sleep
attend.time.sleep=lambda seconds:delay(min(seconds,0.35))
attend.atomic(root/"pids.json", {"supervisor":os.getpid(),"watchdog":watcher.pid})
try:
    attend.supervise(gate,None,watcher)
finally:
    watcher.wait(timeout=15)
