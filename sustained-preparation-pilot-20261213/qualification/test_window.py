from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import unittest
import attend


def row(deadline, enabled=False):
    return {"scheduler":{"enabled":enabled,"pilot":{"deadlineNs":deadline}}}


class PauseWindow(unittest.TestCase):
    def test_reject_paused_certificate_from_previous_window(self):
        with TemporaryDirectory(dir=attend.ROOT) as directory, patch.object(attend, "ROOT", Path(directory)):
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
