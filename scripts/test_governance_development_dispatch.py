import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location("dispatch", Path(__file__).with_name("governance-development-dispatch.py"))
dispatch = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(dispatch)


class DispatchTests(unittest.TestCase):
    def test_idle_or_previously_claimed_queue_needs_no_worker(self):
        ready = {"id": "actual-gap", "state": "ready"}
        pending = {"id": "waiting-funding", "state": "blocked"}
        self.assertIsNone(dispatch.select([pending], {}))
        self.assertIsNone(dispatch.select([ready], {"actual-gap": {"status": "started"}}))
        self.assertEqual(dispatch.select([pending, ready], {}), ready)

    def test_result_cannot_escape_scope(self):
        original = {"web/src/example.js": "export const value = 1;"}
        item = {"path": "web/src/example.js", "content": "export const value = 2;"}
        self.assertEqual(dispatch.validate({"files": [item]}, original), {
            "web/src/example.js": "export const value = 2;\n"})
        for invalid in ([], [item, item], [item | {"path": "../.git/config"}],
                        [item | {"content": original[item["path"]]}]):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                dispatch.validate({"files": invalid}, original)

    def test_release_closeout_waits_for_checks_and_uses_the_pinned_head(self):
        head = "a" * 40
        job = {"head": head, "pr": 55}
        row = {"headRefOid": head, "baseRefName": "main", "state": "OPEN", "isDraft": False,
               "mergeStateStatus": "CLEAN", "statusCheckRollup": [{"status": "IN_PROGRESS", "conclusion": ""}]}
        with patch.object(dispatch, "run", return_value=json.dumps(row)) as command:
            self.assertIsNone(dispatch.qualified_merge(job))
            self.assertEqual(command.call_count, 1)
        row["statusCheckRollup"] = [{"status": "COMPLETED", "conclusion": "SUCCESS"}]
        with patch.object(dispatch, "run", side_effect=[json.dumps(row), "", "b" * 40]) as command:
            self.assertEqual(dispatch.qualified_merge(job)["merge"], "b" * 40)
            self.assertEqual(command.call_args_list[1].args[-2:], ("--match-head-commit", head))
        row["headRefOid"] = "c" * 40
        with patch.object(dispatch, "run", return_value=json.dumps(row)):
            with self.assertRaises(ValueError):
                dispatch.qualified_merge(job)
