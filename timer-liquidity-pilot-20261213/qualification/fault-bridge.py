"""Inject transport faults while the actual watchdog/supervisor controls PocketIC."""
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

import attend
from liquidity import TIMER_WORKING_CAPITAL

sample = json.loads(input())
now = sample["at"]
settings = {"freezing_threshold": "2592000"}
deadline_ns = sample["deadline"]
gate = dict(certifiedModule=sample["module"], settings=settings, stableBytes=sample["stable"],
            stableGrowthRemainingBytes=0, foregroundPrepay=925_000_000_000,
            foregroundContingency=100_000_000_000, protectedOperatingRollback=1_628_385_296_192,
            projectedIdleCyclesPerDay=15_563_859_503, pilotAllowance=500_000_000_000,
            pilotDeadlineNs=deadline_ns, timerWorkingCapital=TIMER_WORKING_CAPITAL,
            fundedAt=now-1)
status = dict(module_hash=[list(bytes.fromhex(sample["module"]))], settings=settings, status={"running":None},
              memory_metrics={"stable_memory_size": sample["stable"]}, idle_cycles_burned_per_day=sample["idle"],
              cycles=sample["liquid"], reserved_cycles=sample["reserved"])

def rpc(method):
    print(method, flush=True)
    return json.loads(input())

def catalogue(enabled):
    return dict(trust="IC root", checkedAt=datetime.fromtimestamp(now, timezone.utc).isoformat(),
                entries=[], discovery={"observedAtNs":None}, scheduler=dict(dailyAllowanceCycles="960000000000",
                enabled=enabled, pilot=dict(allowanceCycles=500_000_000_000, accountedCycles=0,
                                           deadlineNs=deadline_ns)))

with TemporaryDirectory(dir=".local/pilot-fifth") as path:
    root = Path(path)
    transport = SimpleNamespace(observe=lambda: catalogue(rpc("probe")),
        pause=lambda: rpc("pause"), certified=lambda row: attend.atomic(root/"certified-pause.json", row),
        log=lambda **_:None, sleep=lambda _:None, activation_known=lambda:True, owned_window=lambda _:True)
    transport.log = lambda *_: None
    with patch.object(attend, "ROOT", root), patch.object(attend.time, "time", return_value=now), patch.object(attend,"live_transport",return_value=transport):
        if sample["fault"] == "loss":
            print(f"Fault pre-loss authenticated liquid={status['cycles']} idle={status['idle_cycles_burned_per_day']}", file=sys.stderr)
            assert attend.Attendance(gate).assess(status, catalogue(True), now)[0] == "funded"
            attend.atomic(root/"heartbeat.json", {"at":now-56,"verdict":"funded"})
            attend.watchdog()
        else:
            assert status["cycles"] < gate["protectedOperatingRollback"]
            with patch.object(attend,"aligned",return_value=(status,catalogue(True),now)):
                attend.supervise(gate, None, SimpleNamespace(poll=lambda:None))
    reason = attend.read(root/"stop-intent.json")["reason"]
    assert not attend.read(root/"certified-pause.json")["scheduler"]["enabled"]
    print("done " + reason, flush=True)
