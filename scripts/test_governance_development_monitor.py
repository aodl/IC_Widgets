import fcntl
import importlib.util
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

SPEC = importlib.util.spec_from_file_location(
    "monitor", Path(__file__).with_name("governance-development-monitor.py")
)
monitor = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(monitor)
NOW = datetime(2026, 12, 17, tzinfo=timezone.utc)


def proposal(pid, function, status=1, reward=1, payload=(68, 73, 68, 76)):
    return {
        "id": [{"id": str(pid)}], "status": status, "reward_status": reward,
        "proposal_timestamp_seconds": str(int(NOW.timestamp()) - 10),
        "deadline_timestamp_seconds": ["1797510000"],
        "proposal": [{"action": [{"ExecuteNnsFunction": {
            "nns_function": function, "payload": list(payload),
        }}]}],
    }


def reader(**scopes):
    return lambda scope, before, limit: [
        row for row in scopes.get(scope, [])
        if before is None or int(row["id"][0]["id"]) < before
    ][:limit]


class MonitorTests(unittest.TestCase):
    def test_initial_discovery_and_quiet_repeat(self):
        relevant, code, unknown = proposal(12, 54), proposal(11, 4), proposal(10, 101)
        read = reader(history=[relevant, code, unknown], undecided=[relevant], accepting=[relevant])
        state, report = monitor.observe(read, {}, NOW, 8, lambda pid: None)
        self.assertEqual(report["source_queries"], 6)
        self.assertEqual([(row["id"], row["classification"]) for row in report["changes"]],
                         [(10, "needs_classification"), (12, "relevant_unsupported")])
        self.assertEqual(state["history_watermark"], 12)
        repeated, report = monitor.observe(read, state, NOW, 8, lambda pid: None)
        self.assertEqual(report["changes"], [])
        self.assertEqual(repeated["unverified_lifecycle_ids"], [10])

    def test_history_catches_a_closed_operation_and_directed_observation(self):
        old = proposal(12, 31)
        read = reader(history=[old], undecided=[old], accepting=[old])
        previous, _ = monitor.observe(read, {}, NOW, 8, lambda pid: None)
        missed = proposal(16, 1, status=4, reward=2)
        observed, report = monitor.observe(
            reader(history=[missed, old]), previous, NOW, 8,
            lambda pid: proposal(pid, 31, status=4, reward=2),
        )
        self.assertEqual(observed["history_watermark"], 16)
        self.assertEqual([(row["id"], row["decision"], row["reward_status"]) for row in report["changes"]],
                         [(12, 4, 2), (16, 4, 2)])

    def test_omitted_payload_does_not_erase_digest_and_replacement_is_distinct(self):
        first = proposal(12, 31)
        previous, _ = monitor.observe(reader(history=[first], accepting=[first]), {}, NOW, 8, lambda pid: None)
        _, silent = monitor.observe(reader(history=[first], accepting=[proposal(12, 31, payload=())]),
                                     previous, NOW, 8, lambda pid: None)
        self.assertEqual(silent["changes"], [])
        _, report = monitor.observe(reader(history=[first], accepting=[proposal(12, 31, payload=(17,))]),
                                     previous, NOW, 8, lambda pid: None)
        self.assertEqual(len(report["changes"]), 1)
        self.assertNotEqual(report["changes"][0]["payload_sha256"], previous["proposals"][0]["payload_sha256"])

    def test_invalid_or_incomplete_source_keeps_durable_state(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "observation.json"
            path.write_text('{"history_watermark": 12}')
            before = path.read_bytes()
            with self.assertRaisesRegex(ValueError, "invalid pagination"):
                monitor.run(path, reader(history=[proposal(13, 1), proposal(13, 1)]), 2, True, lambda pid: None)
            self.assertEqual(path.read_bytes(), before)
            with self.assertRaisesRegex(ValueError, "observation limit"):
                monitor.run(path, reader(history=[proposal(i, 1) for i in range(90, 12, -1)]),
                            2, True, lambda pid: None)
            self.assertEqual(path.read_bytes(), before)

    def test_overlapping_run_exits_without_observation(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "observation.json"
            with path.with_suffix(".json.lock").open("a") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                def unexpected(*args):
                    self.fail("A second run queried Governance")
                self.assertEqual(monitor.run(path, unexpected, 8, True, unexpected), 0)
                self.assertFalse(path.exists())


if __name__ == "__main__":
    unittest.main()
