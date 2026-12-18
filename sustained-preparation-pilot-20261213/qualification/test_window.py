from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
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
                    attend.run(gate, root/"missing-opportunity.json")
            observed.assert_not_called()
            management.assert_not_called()
            self.assertEqual(list(root.iterdir()), [gate])

    def test_existing_window_is_never_reused(self):
        with TemporaryDirectory() as directory, patch.object(attend, "ROOT", Path(directory)):
            intent = attend.ROOT/"activation-intent.json"
            attend.atomic(intent, {"oldDeadline": "earlier"})
            original = intent.read_bytes()
            with self.assertRaisesRegex(RuntimeError, "already has an activation intent"):
                attend.run(attend.ROOT/"missing-gate.json", attend.ROOT/"missing-opportunity.json")
            self.assertEqual(intent.read_bytes(), original)

    def test_funded_launch_without_current_governance_candidate_never_dispatches(self):
        with TemporaryDirectory() as directory, patch.object(attend, "ROOT", Path(directory)):
            root = attend.ROOT
            gate = root/"gate.json"
            opportunity = root/"opportunity.json"
            attend.atomic(gate, {"finishedAt": "1970-01-01T00:01:40+00:00",
                                 "targets": {"reviewer": {"isCandidate": True, "pilotMargin": 1}}})
            attend.atomic(opportunity, {"observed_at": "1970-01-01T00:01:40+00:00",
                                        "status": "none", "candidates": [], "unresolved": []})
            with patch.object(attend.time, "time", return_value=101), \
                 patch.object(attend, "observed") as observed, patch.object(attend, "fetch") as management:
                with self.assertRaisesRegex(RuntimeError, "fresh native preparation opportunity"):
                    attend.run(gate, opportunity)
            observed.assert_not_called()
            management.assert_not_called()
            self.assertFalse((root/"activation-intent.json").exists())

    def test_opportunity_expires_on_scan_age_or_last_voting_deadline(self):
        report = {"observed_at": "1970-01-01T00:01:40+00:00", "status": "candidates",
                  "candidates": [{"id": 12, "family": "Membership", "deadline_seconds": 1001}]}
        attend.eligible_opportunity(report, 999)
        for now in (99, 1000):
            with self.assertRaisesRegex(RuntimeError, "fresh native preparation opportunity"):
                attend.eligible_opportunity(report, now)
        report["candidates"][0]["deadline_seconds"] = 101
        with self.assertRaisesRegex(RuntimeError, "fresh native preparation opportunity"):
            attend.eligible_opportunity(report, 101)

    def test_fresh_opportunity_reaches_one_bounded_dispatch(self):
        with TemporaryDirectory() as directory, patch.object(attend, "ROOT", Path(directory)):
            root = attend.ROOT
            gate = root/"gate.json"
            opportunity = root/"opportunity.json"
            settings = {"controllers": ["reviewer"]}
            attend.atomic(gate, {"finishedAt": "1970-01-01T00:01:40+00:00", "targets": {"reviewer": {
                "isCandidate": True, "pilotMargin": 1, "certifiedModule": "01"*32,
                "settings": settings, "pilotRequired": 10, "projectedIdleCyclesPerDay": 20, "stableBytes": 30,
            }}})
            report = {"observed_at": "1970-01-01T00:01:40+00:00", "status": "candidates",
                      "candidates": [{"id": 12, "family": "Membership", "deadline_seconds": 4000}]}
            attend.atomic(opportunity, report)
            attend.atomic(root/"pre-pilot-collector.json", {"Ok": {"enabled": False, "in_flight": []}})
            fresh = {"module_hash": [[1]*32], "settings": settings, "status": {"running": None},
                     "cycles": "11", "reserved_cycles": "0", "idle_cycles_burned_per_day": "20",
                     "memory_metrics": {"stable_memory_size": "30"}}
            paused = row("old") | {"discovery": {"observedAtNs": "99"}}
            active = row(str((101 + attend.DURATION)*10**9), True)
            active["scheduler"]["pilot"]["allowanceCycles"] = attend.ALLOWANCE
            watcher = SimpleNamespace(pid=123)
            attend.atomic(root/"watchdog-ready.json", {"pid": watcher.pid})
            attend.atomic(root/"watchdog-heartbeat.json", {"pid": watcher.pid, "at": 101})
            with patch.object(attend.time, "time", return_value=101), \
                 patch.object(attend, "observed", side_effect=[paused, active]), \
                 patch.object(attend, "fetch", return_value=fresh), \
                 patch.object(attend.subprocess, "Popen", return_value=watcher), \
                 patch.object(attend.subprocess, "run", return_value=SimpleNamespace(returncode=0)) as dispatch, \
                 patch.object(attend, "check_watchdog"), patch.object(attend, "supervise") as supervise:
                attend.run(gate, opportunity)
            dispatch.assert_called_once()
            self.assertEqual(dispatch.call_args.args[0][-2:], [
                "start_prepared_pilot", f"({attend.DURATION} : nat64, {attend.ALLOWANCE} : nat)",
            ])
            supervise.assert_called_once()
            self.assertEqual(attend.read(root/"pre-activation-opportunity.json"), report)
            self.assertEqual(attend.read(root/"activation.json"), active)

    def test_stale_catalogue_entries_cannot_stand_in_for_a_pilot_result(self):
        archive = Path(__file__).resolve().parents[1]/"production"
        row = attend.read(archive/"first-revalidation.json")
        start = 1797171824077000000
        results = attend.current_results(attend.current_entries(row, start))
        self.assertEqual([item["proposal"] for item in results], ["145679"])
        self.assertLess(int(results[0]["preparedAt"]), start)
        self.assertEqual(attend.current_entries(row, start + 100*10**9), [])
        expired = row | {"checkedAt": "2026-12-18T00:00:00Z"}
        self.assertEqual(attend.current_entries(expired, start), [])

    def test_foreground_evidence_binds_independent_reads_to_current_revision_and_pin(self):
        entry = {"proposal": "12", "result": "a"*64, "registry": "67274"}
        proof = {"proposal": "12", "revision": entry["result"], "originalRegistry": "67274",
                 "identicalCertifiedBytes": True, "independentReaders": 2,
                 "startedAt": "1970-01-01T00:01:41+00:00", "finishedAt": "1970-01-01T00:01:42+00:00"}
        self.assertTrue(attend.independently_read(proof, [entry], 100*10**9, 103))
        self.assertFalse(attend.independently_read(proof, [entry], 102*10**9, 103))
        self.assertFalse(attend.independently_read(proof, [entry], 100*10**9, 101))
        for mismatched in ({"proposal": "13"}, {"result": "b"*64}, {"registry": "67275"}):
            self.assertFalse(attend.independently_read(proof, [entry | mismatched], 100*10**9, 103))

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
