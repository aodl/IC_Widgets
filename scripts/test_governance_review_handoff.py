import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("handoff", Path(__file__).with_name("governance-review-handoff.py"))
handoff = importlib.util.module_from_spec(spec)
spec.loader.exec_module(handoff)
NOW = 1_800_000_000


def proposal(proposal_id=42, **changes):
    return dict(id=proposal_id, action="ExecuteNnsFunction", function=47, payload_sha256="a" * 64,
                accepting_at_last_scan=True, lifecycle_recheck_needed=False, executable_recheck_needed=False,
                classification="relevant_partial", effective_deadline_seconds=str(NOW + 3600)) | changes


class ReviewHandoffTests(unittest.TestCase):
    def test_skips_non_actionable_and_stops_after_two_failures(self):
        with tempfile.TemporaryDirectory() as folder:
            archive = Path(folder)
            proposals = [proposal(7, lifecycle_recheck_needed=True), proposal(8, accepting_at_last_scan=False),
                         proposal(9, effective_deadline_seconds=str(NOW)), proposal(10, executable_recheck_needed=True),
                         proposal()]
            self.assertEqual(handoff.select(proposals, archive, {}, NOW)["id"], 42)
            attempts = {handoff.digest(proposals[-1]): [NOW - 120]}
            self.assertIsNone(handoff.select(proposals, archive, attempts, NOW))
            attempts[handoff.digest(proposals[-1])] = [NOW - 150000, NOW - 80000]
            self.assertIsNone(handoff.select(proposals, archive, attempts, NOW))
            changed = proposal(payload_sha256="b" * 64)
            self.assertEqual(handoff.select([changed], archive, attempts, NOW), changed)

    def test_archive_identity_blocks_repeat_but_keeps_distinct_revision(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            archive = root / "archive"
            job = root / "job"
            job.mkdir()
            obs = {"proposal": "42", "checkedAt": "2026-12-17T18:17:00Z"}
            (job / "browser.json").write_text(json.dumps(obs))
            (job / "nexus.png").write_bytes(b"fixture")
            lead = proposal()
            draft = {"findings": "One observation.", "limitations": "The pin remains unknown.", "ux": "The link was absent."}
            chapter = handoff.archive_review(archive, lead, obs, draft, job)
            original = (chapter / "review.md").read_bytes()
            self.assertIn(b"**Vote: PENDING**", original)
            self.assertIsNone(handoff.select([lead], archive, {}, NOW))
            changed = proposal(payload_sha256="b" * 64)
            self.assertEqual(handoff.select([changed], archive, {}, NOW), changed)
            with self.assertRaises(ValueError):
                handoff.archive_review(archive, changed, obs, draft | {"findings": "TLDR: adopt"}, job)
            self.assertEqual((chapter / "review.md").read_bytes(), original)
