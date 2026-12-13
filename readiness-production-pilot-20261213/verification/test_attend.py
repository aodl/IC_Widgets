import json
import tempfile
import time
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import attend

NOW = 1_797_100_000
SETTINGS = {"freezing_threshold":"2_592_000"}
DEADLINE = (NOW + 7000)*10**9
GATE = dict(certifiedModule="ab", settings=SETTINGS, stableBytes=10,
    stableGrowthRemainingBytes=2, foregroundPrepay=925, foregroundContingency=100,
    protectedOperatingRollback=1628, projectedIdleCyclesPerDay=24,
    pilotAllowance=500, pilotDeadlineNs=DEADLINE)
STATUS = dict(module_hash=[[171]], settings=SETTINGS, status={"running":None},
    memory_metrics={"stable_memory_size":10}, idle_cycles_burned_per_day=24,
    cycles=3162, reserved_cycles=0)


def catalogue(now=NOW, enabled=True):
    return dict(trust="IC root", checkedAt=datetime.fromtimestamp(now,timezone.utc).isoformat(),
        entries=[], discovery={"observedAtNs":None}, scheduler=dict(dailyAllowanceCycles="960000000000",
        enabled=enabled, pilot=dict(allowanceCycles="500", accountedCycles="2", deadlineNs=str(DEADLINE))))


class OperationalTests(unittest.TestCase):
    def setUp(self):
        self.directory=tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root=Path(self.directory.name)
        path_patch=patch.object(attend,"ROOT",self.root)
        path_patch.start()
        self.addCleanup(path_patch.stop)
        self.pause_sent=0
        self.transport=SimpleNamespace(observe=lambda:catalogue(enabled=self.pause_sent==0),
            pause=self.pause, certified=lambda row:attend.atomic(self.root/"certified-pause.json",row),
            sleep=lambda _:None, log=lambda *_:None, activation_known=lambda:True, owned_window=lambda _:True)

    def pause(self):
        self.pause_sent+=1

    def test_watchdog_stops_lost_stream_even_after_funded_observation(self):
        attend.atomic(self.root/"heartbeat.json",{"at":NOW-56, "verdict":"funded"})
        with patch.object(attend.time,"time",return_value=NOW), patch.object(attend,"live_transport",return_value=self.transport):
            attend.watchdog()
        self.assertEqual(self.pause_sent,1)
        self.assertFalse(attend.read(self.root/"certified-pause.json")["scheduler"]["enabled"])

    def test_invalid_stream_and_reserves_have_working_pause(self):
        state = attend.Attendance(GATE)
        for status, row, expected in (
            (STATUS,catalogue(NOW-31),"certified"),
            ({**STATUS,"cycles":1500},catalogue(),"protected-reserve-shortfall"),
            ({**STATUS,"reserved_cycles":1},catalogue(),"management-reservation-changed"),
        ):
            with self.subTest(expected):
                self.pause_sent=0
                for name in ("stop-intent.json","certified-pause.json"):
                    (self.root/name).unlink(missing_ok=True)
                with patch.object(attend,"aligned",return_value=(status,row,NOW)),patch.object(attend,"live_transport",return_value=self.transport):
                    if expected=="certified":
                        with self.assertRaisesRegex(ValueError,expected):
                            attend.supervise(GATE,None,SimpleNamespace(poll=lambda:None))
                    else:
                        attend.supervise(GATE,None,SimpleNamespace(poll=lambda:None))
                        self.assertEqual(attend.read(self.root/"stop-intent.json")["reason"],expected)
                self.assertEqual(self.pause_sent,1)
                self.assertFalse(attend.read(self.root/"certified-pause.json")["scheduler"]["enabled"])

    def test_foreground_wait_uses_active_gate_and_cannot_extend(self):
        op=attend.Attendance(GATE)
        funded=op.assess(STATUS,catalogue(),NOW)[0]
        self.assertTrue(op.admits_foreground(funded,True,True))
        self.assertFalse(op.admits_foreground(funded,True,False))
        op.foreground_started=NOW+1
        dip={**STATUS,"cycles":2940}
        pending=op.assess(dip,catalogue(NOW+10),NOW+10)[0]
        self.assertEqual(pending,"await-foreground-settlement")
        self.assertFalse(op.admits_foreground(pending,True,True))
        self.assertEqual(op.assess(dip,catalogue(NOW+15,False),NOW+15)[0],"paused")
        self.assertEqual(op.monitor.pending_until,NOW+136)
        op.foreground_started=NOW+100
        self.assertEqual(op.assess(dip,catalogue(NOW+136),NOW+136)[0],"foreground-provision-shortfall")
        self.assertEqual(op.assess(STATUS,catalogue(NOW+130),NOW+130)[0],"funded")
        self.assertIsNone(op.monitor.pending_until)

    def test_ambiguous_dispatch_requires_own_certified_pause(self):
        rows=iter([catalogue(enabled=False),catalogue(enabled=True),catalogue(enabled=False)])
        self.transport.observe=lambda:next(rows)
        self.transport.activation_known=lambda:False
        probes=iter([False,True])
        self.transport.owned_window=lambda _:next(probes)
        attend.confirm_pause(self.transport,"ambiguous",False)
        self.assertEqual(self.pause_sent,2)


if __name__=="__main__":
    unittest.main(verbosity=2)
