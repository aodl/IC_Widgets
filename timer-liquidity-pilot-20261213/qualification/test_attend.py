import json
import tempfile
import time
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import attend
from liquidity import TIMER_WORKING_CAPITAL
from prepared_pilot_reserves import ReserveSample

NOW = 1_797_100_000
SETTINGS = {"freezing_threshold":"2_592_000"}
DEADLINE = (NOW + 7000)*10**9
GATE = dict(certifiedModule="ab", settings=SETTINGS, stableBytes=10,
    stableGrowthRemainingBytes=2, foregroundPrepay=925, foregroundContingency=100,
    protectedOperatingRollback=1628, projectedIdleCyclesPerDay=24,
    pilotAllowance=500, pilotDeadlineNs=DEADLINE, fundedAt=NOW-1, timerWorkingCapital=TIMER_WORKING_CAPITAL)
STATUS = dict(module_hash=[[171]], settings=SETTINGS, status={"running":None},
    memory_metrics={"stable_memory_size":10}, idle_cycles_burned_per_day=24,
    cycles=3162 + TIMER_WORKING_CAPITAL, reserved_cycles=0)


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

    def test_timer_drawdown_recovers_and_window_does_not_extend(self):
        op = attend.Attendance(GATE)
        def sample(liquid):
            return ReserveSample(liquid, 1_628_000_000_000, 250_000_000_000,
                                 925_000_000_000, 100_000_000_000, 1_000_000_000)
        full = sample(3_135_000_000_000)
        held = sample(3_025_000_000_000)
        self.assertEqual(op.evaluate(held, True, NOW)[0],
                         "timer-working-capital-was-not-established")
        self.assertEqual(op.evaluate(full, True, NOW)[0], "funded")
        self.assertEqual(op.evaluate(held, True, NOW+1)[0], "timer-working-capital-in-use")
        self.assertEqual(op.evaluate(held, True, NOW+101)[0], "timer-working-capital-in-use")
        self.assertFalse(op.admits_foreground("timer-working-capital-in-use", True, True))
        self.assertEqual(op.evaluate(held, True, NOW+146)[0], "timer-working-capital-did-not-settle")
        self.assertEqual(op.evaluate(held, False, NOW+147)[0], "paused")
        self.assertEqual(op.working.timer_until, NOW+146)
        self.assertEqual(op.evaluate(full, True, NOW+148)[0], "funded")
        self.assertIsNone(op.working.timer_until)

    def test_dispatch_before_ledger_and_two_timer_overlap(self):
        op = attend.Attendance(GATE)
        opening = 3_391_682_284_484
        timer = 110_235_000_000
        source = 220_228_534_766
        def check(liquid, remaining, at):
            return op.evaluate(ReserveSample(liquid, 1_628_385_296_192, remaining,
                               925_000_000_000, 100_000_000_000, 1_296_988_292),
                               True, NOW+at)[0]
        self.assertEqual(check(opening, 500_000_000_000, 0), "funded")
        self.assertEqual(check(opening-timer, 500_000_000_000, 1), "timer-working-capital-in-use")
        self.assertEqual(check(opening-timer-source, 250_000_000_000, 2), "timer-working-capital-in-use")
        self.assertEqual(check(opening-2*timer-source, 250_000_000_000, 3), "timer-working-capital-in-use")
        self.assertEqual(check(opening-3*timer-source, 250_000_000_000, 4), "foreground-provision-shortfall")
        self.assertEqual(check(opening-2_000_000_000, 498_000_000_000, 5), "funded")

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
