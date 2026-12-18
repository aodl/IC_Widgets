from datetime import datetime, timezone
import json
from pathlib import Path
from unittest import TestCase

from gate import moment, read
from observation import opening_settlement

SECOND = 10**9


def entry(proposal="42", prepared=None, observed=1005):
    return {"proposal": proposal, "reward": 1, "votingDeadline": "2000", "registry": "67274",
            "votingObservationAtNs": str(observed*SECOND), "result": "a"*64 if prepared else None,
            "preparedAt": str(prepared*SECOND) if prepared else None}


def catalogue(at, entries, *, settled=1009, complete=True, state="Scheduled"):
    return {"checkedAt": datetime.fromtimestamp(at, timezone.utc).isoformat(), "entries": entries,
            "discovery": {"complete": complete, "observedAtNs": str(1008*SECOND)},
            "scheduler": {"enabled": True, "state": state, "lastSettledAtNs": str(settled*SECOND),
                          "pilot": {"accountedCycles": "310000000000"}}}


def resource(row, **extra):
    return {"catalogueAt": row["checkedAt"], "verdict": "funded", "pendingUntil": None, "timerPendingUntil": None,
            "cycles": {"management_reserved": 0, "verified_foreground_prepaid": 0}} | extra


class OpeningCost(TestCase):
    def test_cold_work_ends_after_preparation_and_settlement_even_above_one_reservation(self):
        partial = catalogue(1009, [], complete=False)
        listed = catalogue(1010, [entry()])
        prepared = entry(prepared=1018, observed=1018)
        busy = catalogue(1020, [prepared], state="Checking proposal sources")
        held = catalogue(1021, [prepared], settled=1020)
        settled = catalogue(1022, [prepared], settled=1020)
        observations = [resource(listed), resource(busy), resource(held, timerPendingUntil=1100), resource(settled)]
        self.assertIsNone(opening_settlement([partial, listed, busy, held], observations, 1000*SECOND, 1100))
        self.assertEqual(opening_settlement([partial, listed, busy, held, settled], observations, 1000*SECOND, 1100),
                         (settled, [prepared]))

    def test_admitted_warm_candidate_waits_for_its_new_voting_observation(self):
        retained = entry("43", prepared=900, observed=960)
        listed = catalogue(1010, [entry(), retained])
        prepared = entry(prepared=1018, observed=1018)
        unverified = catalogue(1020, [prepared, retained], settled=1019)
        current = catalogue(1023, [prepared, entry("43", prepared=900, observed=1021)], settled=1022)
        observations = [resource(listed), resource(unverified), resource(current)]
        candidates = [{"id": 43, "deadline_seconds": 2000}]
        self.assertIsNone(opening_settlement([listed, unverified], observations, 1000*SECOND, 1100, candidates))
        row, selected = opening_settlement([listed, unverified, current], observations, 1000*SECOND, 1100, candidates)
        self.assertEqual(row, current)
        self.assertEqual([item["proposal"] for item in selected], ["42", "43"])

    def test_reproduces_the_settlement_boundary_from_the_archived_mainnet_window(self):
        archive = Path(__file__).resolve().parents[1]/"production"
        rows = [json.loads(line) for line in (archive/"catalogue.jsonl").read_text().splitlines()]
        resources = [json.loads(line) for line in (archive/"resources.jsonl").read_text().splitlines()]
        start_ns = int(read(archive/"activation.json")["scheduler"]["pilot"]["deadlineNs"]) - 7200*SECOND
        paused_at = moment(read(archive/"certified-pause.json")["checkedAt"]).timestamp()
        row, selected = opening_settlement(rows, resources, start_ns, paused_at)
        self.assertEqual(row["checkedAt"], "2026-12-13T14:25:37.016Z")
        self.assertEqual([item["proposal"] for item in selected], ["145679", "145680"])
        self.assertTrue(all(int(item["preparedAt"]) < start_ns for item in selected))

    def test_archived_cold_mainnet_window_separates_preparation_from_later_work(self):
        archive = Path(__file__).resolve().parents[2]/"timer-liquidity-pilot-20261213"/"production"
        activation = read(archive/"activation.json")
        self.assertEqual(activation["entries"], [])
        rows = [json.loads(line) for line in (archive/"catalogue.jsonl").read_text().splitlines()]
        resources = [json.loads(line) for line in (archive/"resources.jsonl").read_text().splitlines()]
        start_ns = int(activation["scheduler"]["pilot"]["deadlineNs"]) - 7200*SECOND
        paused_at = moment(read(archive/"certified-pause.json")["checkedAt"]).timestamp()
        row, selected = opening_settlement(rows, resources, start_ns, paused_at)
        self.assertEqual(row["checkedAt"], "2026-12-13T13:44:35.288Z")
        self.assertEqual([item["proposal"] for item in selected], ["145679", "145680"])
        self.assertTrue(all(int(item["preparedAt"]) >= start_ns for item in selected))
        initial_debit = int(activation["scheduler"]["observedJobDebitCycles"])
        opening_debit = int(row["scheduler"]["observedJobDebitCycles"])
        final_debit = int(read(archive/"final-catalogue.json")["scheduler"]["observedJobDebitCycles"])
        self.assertEqual(opening_debit - initial_debit, 3_592_652_825)
        self.assertEqual(final_debit - opening_debit, 384_631_068)
