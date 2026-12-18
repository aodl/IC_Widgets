"""Exercise the operator's series command against bounded catalogue tapes."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase

PILOT = Path(__file__).resolve().parents[1]
SECOND = 10**9


def series(directory):
    return json.loads(subprocess.check_output(
        [sys.executable, str(PILOT / "operations" / "series.py"), str(directory)],
        text=True,
    ))


class CatalogueLifecycle(TestCase):
    def test_real_archive_distinguishes_retained_and_in_window_voting_samples(self):
        result = series(PILOT / "production")
        self.assertEqual(result["catalogueDepartures"], [])
        self.assertEqual({entry["proposal"] for entry in result["latestEntries"]}, {"145679", "145680"})
        self.assertEqual({key: item["distinctSamples"] for key, item in result["votingRefresh"].items()},
                         {"145679": 7, "145680": 7})
        self.assertEqual({key: item["distinctActiveWindowObservations"] for key, item in result["votingRefresh"].items()},
                         {"145679": 6, "145680": 5})

    def test_a_departure_removes_the_entry_without_inferring_closure(self):
        def sample(entries, at, enabled=True):
            return {"entries": entries, "checkedAt": at, "discovery": {"observedAtNs": None},
                    "scheduler": {"enabled": enabled}}

        historical = {"proposal": "42", "result": "result", "registry": "67",
                      "preparedAt": str(900 * SECOND), "revalidatedAt": None, "decision": 4, "reward": 1,
                      "votingObservationAtNs": str(990 * SECOND), "votingObservationAgeSeconds": 20}
        refreshed = historical | {"votingObservationAtNs": str(1005 * SECOND), "votingObservationAgeSeconds": 5}
        paused = sample([], "1970-01-01T00:17:00Z", enabled=False)
        with TemporaryDirectory() as folder:
            directory = Path(folder)
            inputs = {"pre-activation-catalogue.json": sample([historical], "1970-01-01T00:16:35Z", enabled=False),
                      "activation.json": {"scheduler": {"pilot": {"deadlineNs": str(8200 * SECOND)}}},
                      "certified-pause.json": paused}
            for name, value in inputs.items():
                (directory / name).write_text(json.dumps(value))
            rows = [sample([historical], "1970-01-01T00:16:41Z"),
                    sample([refreshed], "1970-01-01T00:16:50Z"),
                    sample([refreshed], "1970-01-01T00:16:53Z")]
            (directory / "catalogue.jsonl").write_text("".join(json.dumps(row) + "\n" for row in rows))
            result = series(directory)
        self.assertEqual(result["latestEntries"], [])
        self.assertEqual(result["resultEvents"], [])
        self.assertEqual(result["catalogueDepartures"], [{
            "proposal": "42", "lastDecision": 4, "lastReward": 1,
            "lastVotingObservationNs": refreshed["votingObservationAtNs"],
            "observedInCatalogueAt": paused["checkedAt"],
        }])
        self.assertEqual(result["votingRefresh"]["42"]["distinctActiveWindowObservations"], 1)
