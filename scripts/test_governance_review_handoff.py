import importlib.util
from datetime import datetime, timezone
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("handoff", Path(__file__).with_name("governance-review-handoff.py"))
handoff = importlib.util.module_from_spec(spec)
spec.loader.exec_module(handoff)
NOW = 1_800_000_000


def proposal(proposal_id=42, **changes):
    return dict(id=proposal_id, action="ExecuteNnsFunction", function=47, payload_sha256="a" * 64,
                accepting_at_last_scan=True, lifecycle_recheck_needed=False, executable_recheck_needed=False,
                classification="relevant_partial", effective_deadline_seconds=str(NOW + 3600)) | changes


class ReviewHandoffTests(unittest.TestCase):
    def test_archive_retains_verified_native_bytes_separately_from_screenshot(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            archive = root / "archive"
            job = root / "job"
            job.mkdir()
            native = b"\x89PNG\r\n\x1a\nfixture"
            (job / "map-1.png").write_bytes(native)
            (job / "nexus.png").write_bytes(b"screenshot")
            (job / "browser.json").write_text("{}")
            observation = {"proposal": "42", "checkedAt": "2026-12-17T18:17:00Z", "maps": [
                {"file": "map-1.png", "name": "proposal-42-remaining-registry-67096-projected.png",
                 "pin": "67096", "bytes": len(native), "sha256": handoff.hashlib.sha256(native).hexdigest()},
                {"error": "Native PNG export was unavailable or could not be verified."},
            ]}
            draft = {"findings": "The retained result is a projection.", "limitations": "Registered locations only.",
                     "ux": "A second image was unavailable."}
            lead = proposal()
            chapter = handoff.archive_review(archive, lead, observation, draft, job)
            self.assertEqual((chapter / "map-1.png").read_bytes(), native)
            self.assertEqual((chapter / "nexus.png").read_bytes(), b"screenshot")
            self.assertIn("[native map export](map-1.png) labelled Registry 67096", (chapter / "evidence-and-ux.md").read_text())
            self.assertFalse((chapter / "map-2.png").exists())
            package = (chapter / "publication.md").read_text()
            self.assertIn("[Native map](map-1.png) at Registry 67096", package)
            self.assertIn("proposed X post", package)
            self.assertIn(draft["limitations"], (chapter / "handoff.json").read_text())
            other = proposal(43)
            with self.assertRaisesRegex(ValueError, "does not match the selected proposal"):
                handoff.archive_review(archive, other, observation | {"proposal": "43"}, draft, job)
            (job / "map-1.png").write_bytes(native + b"x")
            with self.assertRaisesRegex(ValueError, "bytes disagree"):
                handoff.archive_review(archive, proposal(payload_sha256="b" * 64), observation, draft, job)

    def test_missing_or_mismatched_browser_evidence_never_starts_a_worker(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            archive = root / "archive"
            cases = [
                ({"proposal": "42", "discovery": "Discovery incomplete", "discovered": None},
                 "Nexus discovery did not show proposal 42. Discovery incomplete"),
                ({"proposal": "43", "discovered": "#43 · Open"}, "Browser evidence identity mismatch"),
            ]
            for observation, message in cases:
                def read_browser(args, **_):
                    (Path(args[3]) / "browser.json").write_text(json.dumps(observation))

                with self.subTest(observation=observation), patch.object(handoff, "run", side_effect=read_browser), \
                     patch.object(handoff, "worker") as worker:
                    with self.assertRaises(ValueError) as failure:
                        handoff.review_proposal(archive, root, proposal())
                    self.assertEqual(str(failure.exception), message)
                    worker.assert_not_called()
                    self.assertFalse(archive.exists())

    def test_visible_unsupported_proposal_can_be_archived_with_its_limitation(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            archive = root / "archive"
            observation = {"proposal": "42", "checkedAt": "2026-12-17T18:17:00Z",
                           "discovered": "#42 · Open · Unsupported", "review": None}

            def read_browser(args, **_):
                job = Path(args[3])
                (job / "browser.json").write_text(json.dumps(observation))
                (job / "nexus.png").write_bytes(b"fixture")

            draft = {"findings": "The proposal is visible in discovery.",
                     "limitations": "Nexus could not interpret the executable.",
                     "ux": "No specialist link was available."}
            with patch.object(handoff, "run", side_effect=read_browser), \
                 patch.object(handoff, "worker", return_value=draft) as worker:
                handoff.review_proposal(archive, root, proposal())
            worker.assert_called_once()
            review = next(archive.glob("42/*/review.md")).read_text()
            self.assertIn("**Vote: PENDING**", review)
            self.assertIn(draft["limitations"], review)

    def test_second_review_is_reserved_for_an_approaching_deadline(self):
        with tempfile.TemporaryDirectory() as folder:
            archive = Path(folder)
            first = proposal(41)
            urgent = proposal(42, effective_deadline_seconds=str(NOW + 5 * 3600))
            next_scan = proposal(43, effective_deadline_seconds=str(NOW + 6 * 3600))
            later = proposal(44, effective_deadline_seconds=str(NOW + 7 * 3600))
            self.assertEqual(handoff.select_batch([first, urgent, next_scan, later], archive, {}, NOW),
                             [first, urgent])
            self.assertEqual(handoff.select_batch([first, later], archive, {}, NOW), [first])
            self.assertEqual(handoff.select_batch([first, next_scan], archive, {}, NOW), [first, next_scan])
            cooling_down = {handoff.digest(urgent): [NOW - 120]}
            self.assertEqual(handoff.select_batch([first, urgent, later], archive, cooling_down, NOW), [first])
            self.assertEqual(handoff.select_batch([first, first], archive, {}, NOW), [first])
            self.assertEqual(handoff.select_batch([], archive, {}, NOW), [])

    def test_urgent_retry_requires_a_new_voting_observation_and_stops_after_two_attempts(self):
        with tempfile.TemporaryDirectory() as folder:
            archive = Path(folder)
            urgent = proposal(42, effective_deadline_seconds=str(NOW + 43 * 60))
            later = proposal(43, effective_deadline_seconds=str(NOW + 7 * 3600))
            failed_at = NOW - 6 * 3600
            attempts = {handoff.digest(lead): [failed_at] for lead in (urgent, later)}

            self.assertEqual(handoff.select_batch([urgent, later], archive, attempts, NOW,
                                                  observed=failed_at + 0.5), [])
            self.assertEqual(handoff.select_batch([urgent, later], archive, attempts, NOW,
                                                  observed=NOW), [urgent])
            self.assertEqual(handoff.select_batch([dict(urgent, lifecycle_recheck_needed=True)],
                                                  archive, attempts, NOW, observed=NOW), [])
            attempts[handoff.digest(urgent)].append(NOW)
            self.assertEqual(handoff.select_batch([urgent], archive, attempts, NOW + 1,
                                                  observed=NOW + 1), [])

    def test_unfinished_review_does_not_hide_the_second_urgent_lead(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            now = datetime.now(timezone.utc)
            first = proposal(41, effective_deadline_seconds=str(int(now.timestamp()) + 3600))
            second = proposal(42, effective_deadline_seconds=str(int(now.timestamp()) + 7200))
            payload = {"last_attempt": {"status": "observed"},
                       "last_successful_check": now.isoformat(), "review_leads": [first, second]}
            argv = ["handoff", "--state", str(root / "state.json"), "--since", now.isoformat(),
                    "--archive", str(root / "archive")]
            with patch.object(handoff.sys, "argv", argv), patch.object(handoff, "run", return_value=json.dumps(payload)), \
                 patch.object(handoff, "review_proposal", side_effect=[ValueError("browser failed"), None]) as review:
                with self.assertRaisesRegex(ValueError, "browser failed"):
                    handoff.main()
            self.assertEqual([call.args[2]["id"] for call in review.call_args_list], [41, 42])
            attempts = json.loads((root / "review-attempts.json").read_text())
            self.assertEqual({key: len(values) for key, values in attempts.items()},
                             {handoff.digest(first): 1, handoff.digest(second): 1})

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
