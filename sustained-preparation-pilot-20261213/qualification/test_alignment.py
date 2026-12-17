"""Replay the stop predicate with constructed observations, not missing pilot samples."""
from datetime import datetime, timezone
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import time
from unittest.mock import patch
import unittest

import attend

NOW = 1797172400
SETTINGS = {"freezing_threshold": "2592000"}
DEADLINE = (NOW+6500)*10**9
GATE = dict(certifiedModule="ab", settings=SETTINGS, stableBytes=10, stableGrowthRemainingBytes=0,
            foregroundPrepay=925_000_000_000, foregroundContingency=100_000_000_000,
            protectedOperatingRollback=1_628_385_296_192, projectedIdleCyclesPerDay=15_563_859_503,
            pilotAllowance=500_000_000_000, pilotDeadlineNs=DEADLINE)
STATUS = dict(module_hash=[[171]], settings=SETTINGS, status={"running":None},
              memory_metrics={"stable_memory_size":10}, idle_cycles_burned_per_day=15_563_859_503,
              cycles=3_391_000_000_000, reserved_cycles=0)
PRODUCTION = Path(__file__).resolve().parents[1] / "production"


def catalogue(accounted, settled):
    return dict(trust="IC root", checkedAt=datetime.fromtimestamp(NOW, timezone.utc).isoformat(),
                scheduler=dict(enabled=True, lastSettledAtNs=settled,
                               pilot=dict(allowanceCycles=500_000_000_000,
                                          accountedCycles=accounted, deadlineNs=DEADLINE)))


class PairingReplay(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.log = Path(temp.name) / "alignment-rejections.jsonl"
        root = patch.object(attend, "ROOT", Path(temp.name))
        root.start()
        self.addCleanup(root.stop)

    def rejected(self):
        return [json.loads(line) for line in self.log.read_text().splitlines()]

    def test_three_transitions_refuse_an_unpaired_active_verdict(self):
        before=catalogue(10_000_000_000, "old")
        after=catalogue(260_000_000_000, "new")
        with patch.object(attend.time,"time",return_value=NOW), patch.object(attend,"fetch",return_value=STATUS) as fetch, patch.object(attend,"observed",side_effect=[before,after,before,after]) as cert:
            with self.assertRaisesRegex(ValueError, "could not align"):
                attend.aligned(GATE, time.monotonic() + 30)
        self.assertEqual(fetch.call_count,3)
        self.assertEqual(cert.call_count,4)
        rows = self.rejected()
        self.assertEqual([row["attempt"] for row in rows], [1, 2, 3])
        self.assertEqual(rows[0]["before"]["lastSettledAtNs"], "old")
        self.assertEqual(rows[0]["after"]["accountedCycles"], 260_000_000_000)
        self.assertEqual(rows[0]["liquid"], STATUS["cycles"])
        self.assertEqual(rows[0]["reserved"], 0)
        self.assertEqual([row["reusedOpeningObservation"] for row in rows], [False, True, True])
        self.assertTrue(all(value >= 0 for value in rows[0]["elapsedSeconds"].values()))

    def test_aligned_third_sample_is_returned(self):
        first=catalogue(10_000_000_000,"first")
        final=catalogue(11_000_000_000,"final")
        with patch.object(attend.time,"time",return_value=NOW), patch.object(attend,"fetch",return_value=STATUS), patch.object(attend,"observed",side_effect=[first,final,first,first]):
            status, row, _=attend.aligned(GATE, time.monotonic() + 30)
        self.assertEqual(status,STATUS)
        self.assertEqual(row,first)
        self.assertEqual(len(self.rejected()), 2)

    def test_hard_reserve_breach_stops_before_closing_read(self):
        first=catalogue(10_000_000_000,"first")
        with patch.object(attend.time,"time",return_value=NOW), patch.object(attend,"fetch",return_value={**STATUS,"cycles":1_600_000_000_000}) as fetch, patch.object(attend,"observed",return_value=first) as cert:
            with self.assertRaisesRegex(ValueError, "hard reserve failure"):
                attend.aligned(GATE, time.monotonic() + 30)
        self.assertEqual(fetch.call_count,1)
        self.assertEqual(cert.call_count,1)
        rejection = json.loads(self.log.with_name("hard-reserve-rejections.jsonl").read_text())
        self.assertEqual(rejection["cycles"]["liquid"], 1_600_000_000_000)

    def test_retries_cannot_outlive_the_supervision_window(self):
        phase = 0
        deadlines = []
        before = catalogue(500_000_000, "opening")
        after = catalogue(250_500_000_000, "reservation")

        def read_with_delay(value, delay, timeout):
            nonlocal phase
            deadlines.append(timeout)
            self.assertGreaterEqual(timeout, delay)
            phase += delay
            return value

        def cert(timeout):
            return read_with_delay(after if phase else before, 6, timeout)

        def management(_args, timeout):
            return read_with_delay(STATUS, 9, timeout)

        with patch.object(attend.time,"time",return_value=NOW), patch.object(attend.time,"monotonic",side_effect=lambda:phase), patch.object(attend,"fetch",side_effect=management), patch.object(attend,"observed",side_effect=cert):
            with self.assertRaisesRegex(ValueError, "exceeded the supervision window"):
                attend.aligned(GATE, 30)
        self.assertEqual(deadlines, [17,17,15,9])
        self.assertEqual(len(self.rejected()), 1)

    def test_preserves_verdicts_during_replayed_production_turnover(self):
        """Use saved balances and policy, injecting an earlier policy from the preceding sample."""
        resources = [json.loads(line) for line in (PRODUCTION/"resources.jsonl").read_text().splitlines()]
        catalogues = [json.loads(line) for line in (PRODUCTION/"catalogue.jsonl").read_text().splitlines()]
        gate = json.loads((PRODUCTION/"activation-gate.json").read_text())["targets"]["reviewer"]
        gate.update(pilotDeadlineNs=int(catalogues[0]["scheduler"]["pilot"]["deadlineNs"]),
                    pilotAllowance=500_000_000_000)
        op = attend.Attendance(gate)
        op.monitor.last_fully_funded_at = resources[0]["at"] - 1
        op.working.provisioned = True
        self.assertEqual(len(resources), len(catalogues))
        prior = catalogues[0]
        changed = 0
        for saved, row in zip(resources, catalogues):
            with self.subTest(at=saved["at"]):
                at = saved["at"]
                self.assertEqual(saved["catalogueAt"], row["checkedAt"])
                status = dict(module_hash=[list(bytes.fromhex(gate["certifiedModule"]))], settings=gate["settings"],
                    status={"running":None}, memory_metrics={"stable_memory_size":saved["stableBytes"]},
                    idle_cycles_burned_per_day=gate["observedIdleCyclesPerDay"], cycles=saved["cycles"]["liquid"],
                    reserved_cycles=saved["cycles"]["management_reserved"])
                injected = {**prior, "checkedAt":datetime.fromtimestamp(at-1, timezone.utc).isoformat()}
                retries = int(attend.policy_key(prior) != attend.policy_key(row))
                with patch.object(attend.time,"time",return_value=at), patch.object(attend,"fetch",return_value=status) as manage, patch.object(attend,"observed",side_effect=[injected,row,row]) as cert:
                    paired, verified, observed_at = attend.aligned(gate, time.monotonic() + 30)
                verdict, _ = op.assess(paired, verified, observed_at)
                self.assertEqual(verdict, saved["verdict"])
                self.assertEqual((manage.call_count, cert.call_count), (1 + retries, 2 + retries))
                changed += retries
                prior = row
        self.assertEqual(len(self.rejected()), changed)
        self.assertGreater(changed, 10)


if __name__=="__main__":
    unittest.main(verbosity=2)
