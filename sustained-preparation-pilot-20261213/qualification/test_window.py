from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import unittest
import attend


def row(deadline, enabled=False):
    return {"scheduler":{"enabled":enabled,"pilot":{"deadlineNs":deadline}}}


class PauseWindow(unittest.TestCase):
    def test_launch_rejects_stale_explicit_gate_before_reading_or_dispatching(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            gate = root/"independent-gate.json"
            attend.atomic(gate, {"finishedAt": "1970-01-01T00:00:00+00:00",
                                 "targets": {"reviewer": {"isCandidate": True, "pilotMargin": 1}}})
            with patch.object(attend, "ROOT", root), patch.object(attend.time, "time", return_value=96), \
                 patch.object(attend, "observed") as observed, patch.object(attend, "fetch") as management:
                with self.assertRaisesRegex(RuntimeError, "fresh resource gate"):
                    attend.run(gate)
            observed.assert_not_called()
            management.assert_not_called()
            self.assertEqual(list(root.iterdir()), [gate])

    def test_existing_window_is_never_reused(self):
        with TemporaryDirectory() as directory, patch.object(attend, "ROOT", Path(directory)):
            intent = attend.ROOT/"activation-intent.json"
            attend.atomic(intent, {"oldDeadline": "earlier"})
            original = intent.read_bytes()
            with self.assertRaisesRegex(RuntimeError, "already has an activation intent"):
                attend.run(attend.ROOT/"missing-gate.json")
            self.assertEqual(intent.read_bytes(), original)

    def test_reject_paused_certificate_from_previous_window(self):
        with TemporaryDirectory() as directory, patch.object(attend, "ROOT", Path(directory)):
            attend.atomic(attend.ROOT/"activation.json", row("new", True))
            with patch.object(attend, "observed", return_value=row("old")):
                with self.assertRaisesRegex(ValueError, "different window"):
                    attend.pause_observation()
            with patch.object(attend, "observed", return_value=row("new")):
                self.assertFalse(attend.pause_observation()["scheduler"]["enabled"])

    def test_heartbeat_rejects_malformed_and_future_timestamps(self):
        for value in ([1], {}, True, float("nan"), float("inf"), 101, 0):
            with self.subTest(value=value):
                self.assertTrue(attend.stop_reason(value, 100))
        self.assertIsNone(attend.stop_reason(98, 100))


if __name__ == "__main__":
    unittest.main(verbosity=2)
