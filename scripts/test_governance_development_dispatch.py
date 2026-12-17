import importlib.util
from pathlib import Path
import unittest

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
