from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import Mock

from gate import read
from preflight import preflight


def opportunity(observed=1000, *, status="candidates", proposal=12, deadline=9000):
    return {"observed_at": datetime.fromtimestamp(observed, timezone.utc).isoformat(),
            "status": status, "candidates": [{"id": proposal, "family": "Membership", "deadline_seconds": deadline}]}


gate = {"finishedAt": "finish", "targets": {"reviewer": {
    "certifiedModule": "a"*64, "liquid": 10, "pilotRequired": 12, "pilotMargin": -2,
}}}


class ScheduledPreflight(TestCase):
    def test_empty_stale_expired_and_incomplete_scans_never_sample_resources(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)/"preflight"
            sample = Mock()
            for report, now in ((opportunity(status="none"), 1001), (opportunity(), 1900),
                                (opportunity(deadline=1001), 1001), (opportunity(status="unavailable"), 1001)):
                with self.subTest(report=report, now=now):
                    self.assertIsNone(preflight(report, root, sample, lambda: now))
            sample.assert_not_called()
            self.assertFalse(root.exists())

    def test_fresh_eligible_work_is_sampled_once_until_the_cohort_changes(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            sample = Mock(return_value=gate)
            report = opportunity()
            result = preflight(report, root, sample, lambda: 1001)
            self.assertEqual(result["status"], "sampled")
            self.assertEqual(result["pilotMarginCycles"], -2)
            self.assertEqual(read(root/result["directory"]/"opportunity.json"), report)
            self.assertIsNone(preflight(opportunity(2000), root, sample, lambda: 2001))
            sample.assert_called_once()
            later = preflight(opportunity(3000, proposal=13), root, sample, lambda: 3001)
            self.assertEqual(later["attempts"], 1)
            self.assertEqual(sample.call_count, 2)

    def test_failed_sample_is_retained_and_only_one_later_scan_can_retry(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            sample = Mock(side_effect=OSError("source unavailable"))
            with self.assertRaisesRegex(OSError, "source unavailable"):
                preflight(opportunity(), root, sample, lambda: 1001)
            self.assertEqual(read(root/"latest.json")["status"], "failed")
            self.assertIsNone(preflight(opportunity(), root, sample, lambda: 1002))
            with self.assertRaisesRegex(OSError, "source unavailable"):
                preflight(opportunity(2000), root, sample, lambda: 2001)
            self.assertIsNone(preflight(opportunity(3000), root, sample, lambda: 3001))
            self.assertEqual(sample.call_count, 2)
