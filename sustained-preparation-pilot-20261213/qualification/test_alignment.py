"""Replay the stop predicate with constructed observations, not missing pilot samples."""
from datetime import datetime, timezone
import json
from pathlib import Path
from tempfile import TemporaryDirectory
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
        with patch.object(attend.time,"time",return_value=NOW), patch.object(attend,"fetch",return_value=STATUS) as fetch, patch.object(attend,"observed",side_effect=[before,after]*3):
            with self.assertRaisesRegex(ValueError, "could not align"):
                attend.aligned(GATE)
        self.assertEqual(fetch.call_count,3)
        rows = self.rejected()
        self.assertEqual([row["attempt"] for row in rows], [1, 2, 3])
        self.assertEqual(rows[0]["before"]["lastSettledAtNs"], "old")
        self.assertEqual(rows[0]["after"]["accountedCycles"], 260_000_000_000)
        self.assertEqual(rows[0]["liquid"], STATUS["cycles"])
        self.assertEqual(rows[0]["reserved"], 0)
        self.assertTrue(all(value >= 0 for value in rows[0]["elapsedSeconds"].values()))

    def test_aligned_third_sample_is_returned(self):
        first=catalogue(10_000_000_000,"first")
        final=catalogue(11_000_000_000,"final")
        with patch.object(attend.time,"time",return_value=NOW), patch.object(attend,"fetch",return_value=STATUS), patch.object(attend,"observed",side_effect=[first,final,first,final,final,final]):
            status, row, _=attend.aligned(GATE)
        self.assertEqual(status,STATUS)
        self.assertEqual(row,final)
        self.assertEqual(len(self.rejected()), 2)

    def test_hard_reserve_breach_remains_visible_during_transition(self):
        first=catalogue(10_000_000_000,"first")
        final=catalogue(11_000_000_000,"final")
        with patch.object(attend.time,"time",return_value=NOW), patch.object(attend,"fetch",return_value={**STATUS,"cycles":1_600_000_000_000}) as fetch, patch.object(attend,"observed",side_effect=[first,final]):
            with self.assertRaisesRegex(ValueError, "hard reserve failure"):
                attend.aligned(GATE)
        self.assertEqual(fetch.call_count,1)
        self.assertEqual(self.rejected()[0]["liquid"], 1_600_000_000_000)


if __name__=="__main__":
    unittest.main(verbosity=2)
