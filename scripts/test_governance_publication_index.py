from datetime import datetime, timedelta, timezone
import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

spec = importlib.util.spec_from_file_location("index", Path(__file__).with_name("proposal-publication-index.py"))
index = importlib.util.module_from_spec(spec)
spec.loader.exec_module(index)
NOW = datetime(2026, 12, 18, 7, 0, tzinfo=timezone.utc)


class PublicationQueue(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.archive = Path(temp.name)
        self.meta = {}
        self.state = {"last_successful_check": NOW.isoformat(), "lifecycle_observed_at": {},
                      "accepting_ids": [], "proposals": []}
        self.attempt = {"started_at": NOW.isoformat(), "status": "observed"}

    def add(self, id, hours, reward=1, published=None):
        revision = self.archive / str(id) / "2026-12-17"
        revision.mkdir(parents=True)
        (revision / "review.md").write_text("**Vote: PENDING**\n")
        self.meta[str(id)] = {"subject": f"Subject {id}", "revision": "2026-12-17", "ready": True,
                              "concerns": "Prior state unverified"}
        if published:
            self.meta[str(id)]["published"] = published
        (self.archive / "publication.json").write_text(json.dumps(self.meta))
        self.state["lifecycle_observed_at"][str(id)] = NOW.isoformat()
        self.state["proposals"].append({"id": id, "decision": 4, "reward_status": reward,
                                        "submitted_seconds": int(NOW.timestamp()) - 500,
                                        "effective_deadline_seconds": int((NOW + timedelta(hours=hours)).timestamp())})

    def render(self, now=NOW):
        return index.queue(self.archive, self.state, now, self.attempt)

    def test_orders_executed_accepting_proposals_by_observed_effective_deadline(self):
        self.add(1, 5)
        self.add(2, 1)
        self.add(3, 2, published={"forum": "https://forum.dfinity.org/t/example/1"})
        text = self.render()
        self.assertLess(text.index("Subject 2"), text.index("Subject 1"))
        self.assertLess(text.index("### Published"), text.index("Subject 3"))
        self.assertIn("2026-12-18 08:00:00 | Executed | Yes at observation", text)
        self.assertIn("2026-12-18 06:51:40", text)
        self.assertEqual(text, self.render())
        self.state["proposals"][1]["effective_deadline_seconds"] += 8 * 3600
        text = self.render()
        self.assertLess(text.index("Subject 1"), text.index("Subject 2"))
        self.assertIn("2026-12-18 16:00:00", text)

    def test_past_deadline_omission_or_failed_scan_is_not_confirmed_closure(self):
        self.add(1, 1)
        self.add(2, 5, reward=3)
        self.state["unverified_lifecycle_ids"] = [1]
        self.assertIn("Last observed accepting. Recheck required", self.render())
        self.assertIn("No at observation (Settled)", self.render())
        self.assertIn("Deadline passed. Closure unverified", self.render(now=NOW + timedelta(hours=3)))
        self.state["unverified_lifecycle_ids"] = []
        self.attempt = {"started_at": (NOW + timedelta(seconds=15)).isoformat(), "status": "incomplete"}
        self.assertIn("latest Governance check did not complete", self.render())
        self.assertIn("Last observed accepting. Recheck required", self.render())

    def test_older_observations_and_unknown_publication_are_explicit(self):
        self.add(1, 10)
        self.assertIn("Last observed accepting. Recheck required", self.render(now=NOW + timedelta(hours=9)))
        self.assertIn("No publication recorded", self.render())
        self.state["lifecycle_observed_at"] = {}
        self.assertIn("| Executed | Unavailable | Unavailable |", self.render())
