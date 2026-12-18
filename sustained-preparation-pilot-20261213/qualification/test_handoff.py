from datetime import datetime, timezone
import fcntl
import json
import sys
from pathlib import Path
import tempfile
import time
from unittest import TestCase

from handoff import attempt, read, durable


def opportunity(id=42):
    return {"status": "candidates", "observed_at": datetime.now(timezone.utc).isoformat(),
            "candidates": [{"id": id, "family": "Membership", "deadline_seconds": int(time.time()) + 3600}]}


class Operator:
    def __init__(self, *, quote="quoted", failure=None):
        self.calls = []
        self.quote = quote
        self.failure = failure

    def revalidate(self, report, folder, stage):
        self.calls.append(stage)
        return report if stage != self.failure else report | {"status": "none", "candidates": []}

    def standby(self, folder):
        durable(folder / "pre-pilot-collector.json", {})
        self.calls.append("standby")

    def gate(self, folder, label):
        self.calls.append(label)
        path = folder / (label + "-gate.json")
        durable(path, {"targets": {"reviewer": {"pilotMargin": 0}}})
        return path

    def funding_plan(self, gate, report, folder):
        self.calls.append("quote")
        return {"status": self.quote, "unfundedDebitE8s": 900}

    def fund(self, quote, gate, folder):
        self.calls.append("fund")
        if self.failure == "transfer":
            raise InterruptedError("ambiguous transfer")
        durable(folder / "funding-result.json", {})

    def supervise(self, folder, gate):
        self.calls.append("activate")
        durable(folder / "certified-pause.json", {})
        if self.failure == "supervisor":
            raise InterruptedError("controlling process interrupted")

    def settle(self, folder):
        self.calls.append("settle")

    def archive(self, folder):
        self.calls.append("archive")


class HandoffTests(TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)

    def test_idle_and_duplicate_trigger_have_no_external_calls(self):
        op = Operator()
        self.assertEqual(attempt(self.root, {}, op), "idle")
        with (self.root / "window.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            self.assertEqual(attempt(self.root, opportunity(), op), "running")
        self.assertEqual(op.calls, [])

    def test_eligible_funds_once_and_checks_workload_again_before_activation(self):
        op = Operator()
        self.assertEqual(attempt(self.root, opportunity(), op), "complete")
        self.assertEqual(op.calls, ["initial", "standby", "opening", "quote", "before-funding", "fund",
                                    "archive", "funded", "before-activation", "activate", "settle", "archive"])
        again = Operator()
        self.assertEqual(attempt(self.root, opportunity(43), again), "complete")
        self.assertEqual(again.calls, [])

    def test_insufficient_resources_do_not_fund_or_repeat_the_same_quote(self):
        op = Operator(quote="insufficient")
        self.assertEqual(attempt(self.root, opportunity(), op), "insufficient")
        self.assertEqual(read(self.root / "current.json")["unfundedDebitE8s"], 900)
        self.assertEqual(attempt(self.root, opportunity(), op), "insufficient")
        self.assertEqual(op.calls, ["initial", "standby", "opening", "quote"])

    def test_disappearing_workload_does_not_activate_after_funding(self):
        op = Operator(failure="before-activation")
        with self.assertRaisesRegex(RuntimeError, "fresh native"):
            attempt(self.root, opportunity(), op)
        self.assertNotIn("activate", op.calls)
        self.assertEqual(read(self.root / "current.json")["state"], "funded")
        resume = Operator()
        self.assertEqual(attempt(self.root, opportunity(43), resume), "complete")
        self.assertNotIn("fund", resume.calls)
        self.assertEqual(resume.calls.count("activate"), 1)

    def test_ambiguous_transfer_never_reposts_or_activates(self):
        op = Operator(failure="transfer")
        with self.assertRaises(InterruptedError):
            attempt(self.root, opportunity(), op)
        self.assertEqual(attempt(self.root, opportunity(43), op), "funding")
        self.assertEqual(op.calls.count("fund"), 1)
        self.assertNotIn("activate", op.calls)

    def test_interruption_recovers_settlement_after_independent_pause(self):
        op = Operator(failure="supervisor")
        with self.assertRaises(InterruptedError):
            attempt(self.root, opportunity(), op)
        self.assertEqual(attempt(self.root, {}, op), "complete")
        self.assertEqual(op.calls.count("activate"), 1)
        self.assertEqual(op.calls.count("settle"), 1)


class ScheduledEntry(TestCase):
    def test_only_positive_fresh_work_requests_a_detached_job(self):
        from unittest.mock import patch
        import handoff

        with tempfile.TemporaryDirectory() as dir:
            root = Path(dir)
            config = root / "config.json"
            durable(config, {"root": str(root / "pilot"), "monitor": dir})
            state = root / "source.json"
            args = ["handoff", "kick", "--config", str(config), "--state", str(state)]
            with patch.object(sys, "argv", args), patch.object(handoff, "command", return_value='{"status":"none"}') as call:
                handoff.main()
            self.assertEqual(call.call_count, 1)
            self.assertFalse((root / "pilot").exists())
            with patch.object(sys, "argv", args), patch.object(
                    handoff, "command", side_effect=[json.dumps(opportunity()), ""]) as call:
                handoff.main()
            self.assertEqual(call.call_count, 2)
            args = call.call_args.args[0]
            self.assertEqual(Path(args[1]).name, "detach.sh")
            self.assertIn("run", args)

    def test_directed_revalidation_excludes_a_changed_payload_and_executed_proposal(self):
        from types import SimpleNamespace
        from handoff import Production

        first = opportunity()
        second = first | {"candidates": first["candidates"] + [opportunity(43)["candidates"][0]]}
        saved = [{"id": id, "function": 31, "action": "ExecuteNnsFunction", "payload_sha256": "original"}
                 for id in (42, 43)]
        known = {row["id"]: row for row in saved}
        replies = {
            42: known[42] | {"payload_sha256": "changed", "decision": 1},
            43: known[43] | {"decision": 4},
        }
        for row in replies.values():
            row.update(reward_status=1, effective_deadline_seconds=int(time.time()) + 3600)
        operator = Production.__new__(Production)
        operator.state = {"proposals": saved}
        operator.monitor = SimpleNamespace(read_proposal=replies.get, project=lambda row, **_: row,
                                           PREPARED_FUNCTIONS={31: "Membership"})
        with tempfile.TemporaryDirectory() as path:
            report = operator.revalidate(second, Path(path), "before-activation")
        self.assertEqual(report["status"], "none")
        self.assertEqual(report["candidates"], [])
