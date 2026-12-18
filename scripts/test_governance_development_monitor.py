import fcntl
import importlib.util
import io
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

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
    def test_pilot_opportunity_distinguishes_preparation_from_ordinary_review(self):
        open_membership = proposal(12, 31)
        executed_votable = proposal(11, 31, status=4)
        instruction_only = proposal(10, 54)
        unresolved = proposal(9, 2, payload=())
        undecided_only = proposal(8, 56)
        creation = proposal(7, 1)
        accepting = [open_membership, executed_votable, instruction_only, unresolved, creation]
        undecided = [open_membership, instruction_only, unresolved, undecided_only, creation]
        state, _ = monitor.observe(reader(undecided=undecided, accepting=accepting), {}, NOW, 8, lambda _: None)
        creation_row = next(row for row in state["proposals"] if row["id"] == 7)
        self.assertEqual(creation_row["classification"], "relevant_supported")
        attempt = {"started_at": NOW.isoformat(), "status": "observed_with_directed_errors"}
        result = monitor.preparation_opportunity(state, attempt, NOW)
        self.assertEqual(result["candidates"], [
            {"id": 12, "family": "Membership", "deadline_seconds": 1797510000},
        ])
        self.assertEqual(result["unresolved"], [9])
        self.assertEqual(result["status"], "candidates")
        state["accepting_ids"].remove(12)
        self.assertEqual(monitor.preparation_opportunity(state, attempt, NOW)["status"], "unresolved")
        state["accepting_ids"].remove(9)
        self.assertEqual(monitor.preparation_opportunity(state, attempt, NOW)["status"], "none")

    def test_pilot_opportunity_refuses_stale_or_interrupted_observations(self):
        item = proposal(12, 31)
        state, _ = monitor.observe(reader(undecided=[item], accepting=[item]), {}, NOW, 8, lambda _: None)
        attempt = {"started_at": NOW.isoformat(), "status": "observed"}
        self.assertEqual(monitor.preparation_opportunity(state, attempt, NOW + timedelta(minutes=16)),
                         {"status": "stale", "observed_at": NOW.isoformat(), "candidates": [], "unresolved": []})
        for status in ("started", "incomplete"):
            latest = {"started_at": (NOW + timedelta(minutes=1)).isoformat(), "status": status}
            self.assertEqual(monitor.preparation_opportunity(state, latest, NOW)["status"], "unavailable")
        state["proposals"][0]["effective_deadline_seconds"] = int(NOW.timestamp())
        self.assertEqual(monitor.preparation_opportunity(state, attempt, NOW)["status"], "none")

    def test_initial_discovery_and_quiet_repeat(self):
        relevant, code, unknown = proposal(12, 55), proposal(11, 4), proposal(10, 101)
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

    def test_listing_omission_hydrates_once_and_keeps_later_status(self):
        omitted = proposal(12, 31, payload=())
        excluded = proposal(11, 4, payload=())
        listing = reader(history=[omitted, excluded], accepting=[omitted, excluded])
        directed = []

        def complete(pid):
            directed.append(pid)
            return proposal(pid, 31, status=4, payload=(1,) * 2048)

        state, report = monitor.observe(listing, {}, NOW, 8, complete)
        self.assertEqual(directed, [12])
        row, = report["changes"]
        self.assertEqual((row["decision"], row["classification"]), (4, "relevant_supported"))
        self.assertEqual(row["payload_sha256"], monitor.hashlib.sha256(bytes([1]) * 2048).hexdigest())

        # A later accepted-votes page can still omit the payload or the action.
        thinner = proposal(12, 31, status=4)
        thinner["proposal"][0]["action"] = []
        state, report = monitor.observe(reader(history=[thinner], accepting=[thinner]), state,
                                        NOW + timedelta(hours=6), 8, complete)
        self.assertEqual(directed, [12])
        self.assertEqual(report["changes"], [])
        self.assertEqual(state["proposals"][0]["payload_sha256"], row["payload_sha256"])

    def test_shared_directed_cap_rotates_between_history_and_missing_lifecycle(self):
        old = proposal(5, 31)
        prior, _ = monitor.observe(reader(history=[old], accepting=[old]), {}, NOW, 8, lambda _: None)
        closed = [proposal(i, 54, status=4, reward=2, payload=()) for i in range(19, 10, -1)]
        listing = reader(history=[*closed, old])
        seen = []

        def follow_up(pid):
            seen.append(pid)
            if pid == 5:
                return proposal(pid, 31, status=4, reward=2)
            return None

        state, _ = monitor.observe(listing, prior, NOW + timedelta(hours=6), 8, follow_up)
        self.assertEqual(seen, [5, 11, 12, 13, 14, 15, 16, 17])
        self.assertEqual(state["unverified_lifecycle_ids"], [])
        self.assertEqual(state["history_watermark"], 19)
        seen.clear()

        def read_empty(pid):
            seen.append(pid)
            return proposal(pid, 54, status=4, reward=2, payload=())

        state, report = monitor.observe(listing, state, NOW + timedelta(hours=12), 8, read_empty)
        self.assertEqual(seen, [18, 19, 11, 12, 13, 14, 15, 16])
        self.assertEqual(len(report["changes"]), 8)
        self.assertEqual(report["changes"][0]["payload_sha256"], monitor.hashlib.sha256(b"").hexdigest())
        leads = monitor.review_leads(state, None, Path("unused"))["review_leads"]
        self.assertEqual([row["id"] for row in leads if row["executable_recheck_needed"]], [17])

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

    def test_attempt_status_preserves_successful_state_and_clears_on_recovery(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "observation.json"
            current = proposal(22, 31)
            good = reader(history=[current], accepting=[current])
            stdout = io.StringIO()
            with redirect_stdout(stdout):
                self.assertEqual(monitor.run(path, good, 8, True, lambda _: None), 0)
            attempt = monitor.attempt_path(path)
            first = json.loads(path.read_text())["last_attempt"]
            self.assertEqual(first["status"], "observed")
            self.assertEqual(json.loads(attempt.read_text()), {"started_at": first["started_at"], "status": "started"})
            retained = path.read_bytes()

            def unavailable(*_):
                raise ValueError("list reply unavailable")

            with self.assertRaisesRegex(ValueError, "list reply unavailable"):
                monitor.run(path, unavailable, 8, True, lambda _: None)
            self.assertEqual(path.read_bytes(), retained)
            status = attempt.read_bytes()
            failed = json.loads(status)
            self.assertEqual(failed["status"], "incomplete")
            self.assertEqual(failed["reason"], "history listing failed at the first page. list reply unavailable")

            stdout = io.StringIO()
            argv = ["monitor", "--state", str(path), "--review-leads"]
            with patch.object(monitor.sys, "argv", argv), redirect_stdout(stdout):
                with patch.object(monitor, "query", side_effect=AssertionError("Offline read called Governance")):
                    self.assertEqual(monitor.main(), 0)
            handoff = json.loads(stdout.getvalue())
            self.assertEqual(handoff["last_attempt"], failed)
            self.assertEqual(handoff["last_successful_check"], json.loads(retained)["last_successful_check"])
            self.assertEqual(attempt.read_bytes(), status)

            stdout = io.StringIO()
            with redirect_stdout(stdout):
                self.assertEqual(monitor.run(path, good, 8, True, lambda _: None), 0)
            self.assertEqual(stdout.getvalue(), "")
            self.assertEqual(json.loads(path.read_text())["last_attempt"]["status"], "observed")
            stdout = io.StringIO()
            with patch.object(monitor.sys, "argv", argv), redirect_stdout(stdout):
                self.assertEqual(monitor.main(), 0)
            self.assertEqual(json.loads(stdout.getvalue())["last_attempt"]["status"], "observed")

    def test_interrupted_run_leaves_visible_start_and_does_not_erase_review_leads(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "observation.json"
            relevant = proposal(22, 31)
            good = reader(history=[relevant], accepting=[relevant])

            def interrupted(*_):
                raise KeyboardInterrupt()

            def handoff():
                out = io.StringIO()
                argv = ["monitor", "--state", str(path), "--review-leads"]
                with patch.object(monitor.sys, "argv", argv), redirect_stdout(out):
                    self.assertEqual(monitor.main(), 0)
                return json.loads(out.getvalue())

            with self.assertRaises(KeyboardInterrupt):
                monitor.run(path, interrupted, 8, True, lambda _: None)
            first = handoff()
            self.assertEqual(first["last_attempt"]["status"], "started")
            self.assertIsNone(first["last_successful_check"])
            self.assertEqual(first["review_leads"], [])

            with redirect_stdout(io.StringIO()):
                monitor.run(path, good, 8, True, lambda _: None)
            self.assertEqual(handoff()["last_attempt"]["status"], "observed")
            retained = path.read_bytes()
            with self.assertRaises(KeyboardInterrupt):
                monitor.run(path, interrupted, 8, True, lambda _: None)
            self.assertEqual(path.read_bytes(), retained)
            second = handoff()
            self.assertEqual(second["last_attempt"]["status"], "started")
            self.assertEqual([row["id"] for row in second["review_leads"]], [22])

    def test_directed_failure_does_not_claim_a_complete_attempt(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "observation.json"
            omitted = proposal(22, 47, payload=())

            def timed_out(_):
                raise TimeoutError("directed read timed out")

            with redirect_stdout(io.StringIO()):
                self.assertEqual(monitor.run(path, reader(history=[omitted], accepting=[omitted]),
                                             8, True, timed_out), 0)
            attempt = json.loads(path.read_text())["last_attempt"]
            self.assertEqual(attempt["status"], "observed_with_directed_errors")
            self.assertEqual(attempt["directed_errors"], [22])
            self.assertIsNone(json.loads(path.read_text())["proposals"][0]["payload_sha256"])

    def test_empty_or_mismatched_directed_reply_preserves_lifecycle_and_new_lead(self):
        for incomplete in (None, proposal(99, 31, status=4, reward=2)):
            with self.subTest(reply=incomplete):
                prior = proposal(12, 31)
                saved, _ = monitor.observe(reader(history=[prior], accepting=[prior]), {}, NOW, 8, lambda _: None)
                new = proposal(13, 54)
                listing = reader(history=[new, prior], accepting=[new])
                later = NOW + timedelta(hours=6)
                state, report = monitor.observe(listing, saved, later, 8, lambda _: incomplete)
                self.assertEqual(state["last_successful_check"], later.isoformat())
                self.assertEqual(state["history_watermark"], 13)
                self.assertEqual(state["unverified_lifecycle_ids"], [12])
                self.assertEqual(state["proposals"][0], saved["proposals"][0])
                self.assertEqual(report["directed_errors"], [12])
                self.assertEqual([row["id"] for row in report["changes"]], [13])

                state, report = monitor.observe(listing, state, later + timedelta(hours=6), 8,
                                                lambda pid: proposal(pid, 31, status=4, reward=2))
                self.assertEqual(state["unverified_lifecycle_ids"], [])
                self.assertEqual(report["directed_errors"], [])
                self.assertEqual([(row["id"], row["reward_status"]) for row in report["changes"]], [(12, 2)])

    def test_overlapping_run_exits_without_observation(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "observation.json"
            with path.with_suffix(".json.lock").open("a") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                def unexpected(*args):
                    self.fail("A second run queried Governance")
                self.assertEqual(monitor.run(path, unexpected, 8, True, unexpected), 0)
                self.assertFalse(path.exists())
                self.assertFalse(monitor.attempt_path(path).exists())

    def test_review_leads_keep_earlier_changes_through_a_quiet_run(self):
        with tempfile.TemporaryDirectory() as temp:
            archive = Path(temp)
            draft = archive / "12/2026-12-17/review.md"
            draft.parent.mkdir(parents=True)
            draft.write_text("A retained review")
            opening = proposal(12, 54)
            first = reader(history=[opening], accepting=[opening])
            state, _ = monitor.observe(first, {}, NOW, 8, lambda pid: None)
            six_hours = NOW + timedelta(hours=6)
            new = proposal(15, 31)
            code = proposal(14, 4)
            missed = proposal(13, 59, status=4, reward=2)
            second = reader(history=[new, code, missed, opening], accepting=[new, opening])
            state, report = monitor.observe(second, state, six_hours, 8, lambda pid: None)
            self.assertEqual([row["id"] for row in report["changes"]], [13, 15])
            quiet, report = monitor.observe(second, state, six_hours + timedelta(hours=6), 8, lambda pid: None)
            self.assertEqual(report["changes"], [])

            all_leads = monitor.review_leads(quiet, None, archive)
            rows = all_leads["review_leads"]
            self.assertEqual([(row["id"], row["accepting_at_last_scan"]) for row in rows],
                             [(12, True), (15, True), (13, False)])
            self.assertEqual(rows[0]["archived_drafts"], ["12/2026-12-17/review.md"])
            self.assertEqual(rows[0]["change_observed_at"], NOW.isoformat())
            self.assertEqual(all_leads["last_successful_check"], quiet["last_successful_check"])
            later = monitor.review_leads(quiet, NOW, archive)["review_leads"]
            self.assertEqual([row["id"] for row in later], [15, 13])

    def test_review_mode_is_read_only_and_distinguishes_a_lifecycle_gap(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "observation.json"
            old = proposal(12, 31)
            state, _ = monitor.observe(reader(history=[old], accepting=[old]), {}, NOW, 8, lambda pid: None)
            state, _ = monitor.observe(reader(history=[old]), state, NOW + timedelta(hours=6), 8, lambda pid: None)
            baseline = monitor.project(proposal(10, 31))
            state["proposals"].insert(0, baseline)
            state["accepting_ids"].append(10)
            path.write_text(json.dumps(state))
            before = path.read_bytes()
            out = io.StringIO()
            with patch.object(monitor.sys, "argv", ["monitor", "--state", str(path), "--review-leads"]), \
                 patch.object(monitor, "query", side_effect=AssertionError("Offline mode queried Governance")), redirect_stdout(out):
                self.assertEqual(monitor.main(), 0)
            self.assertEqual(path.read_bytes(), before)
            payload = json.loads(out.getvalue())
            self.assertEqual(payload["baseline_only_accepting_ids"], [10])
            [lead] = payload["review_leads"]
            self.assertEqual(lead["id"], 12)
            self.assertTrue(lead["lifecycle_recheck_needed"])
            self.assertFalse(lead["accepting_at_last_scan"])
            self.assertEqual(lead["reward_status"], 1)

    def test_known_live_gaps_are_handoff_context_only(self):
        live_gaps = [proposal(16, 54), proposal(15, 53), proposal(14, 47), proposal(13, 23)]
        other = proposal(12, 31)
        code = proposal(11, 50)
        listing = reader(history=[*live_gaps, other, code], accepting=[*live_gaps, other, code])
        state, _ = monitor.observe(listing, {}, NOW, 8, lambda _: None)
        rows = monitor.review_leads(state, None, Path("unused"))["review_leads"]
        by_action = {row["function"]: row["known_review_gap"] for row in rows}
        self.assertEqual({row["function"] for row in rows if row["classification"] == "relevant_partial"},
                         {23, 47, 53, 54})
        self.assertNotIn(50, by_action)
        self.assertIsNone(by_action[31])
        self.assertEqual(by_action[23]["installed"], "operator_removal_bounded")
        self.assertEqual(by_action[23]["candidate_pr"], 46)
        for function in (47, 53, 54):
            self.assertEqual(by_action[function]["installed"], "instruction_only")
            self.assertEqual(by_action[function]["candidate_pr"], 53)
        self.assertTrue(all("known_review_gap" not in row for row in state["proposals"]))
        with patch.dict(monitor.REVIEW_GAPS, {23: {"installed": "released"}}):
            _, report = monitor.observe(listing, state, NOW + timedelta(hours=6), 8, lambda _: None)
        self.assertEqual(report["changes"], [])


if __name__ == "__main__":
    unittest.main()
