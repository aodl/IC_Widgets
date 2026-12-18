from pathlib import Path
from unittest import TestCase

from funding_plan import PHASE_LIMIT_E8S, plan
from gate import moment, read


class PilotFunding(TestCase):
    def setUp(self):
        recorded = Path(__file__).with_name("subnet-creation")/"attended-standby-gate.json"
        self.resource = read(recorded)
        self.now = moment(self.resource["finishedAt"]).timestamp() + 1
        self.opportunity = {"status": "candidates", "observed_at": self.resource["finishedAt"], "candidates": [
            {"id": 12, "family": "Membership", "deadline_seconds": int(self.now) + 3600},
        ]}
        self.quote = {"certificateVerified": True, "xdrPermyriadPerIcp": 10_989,
                      "sourceTimestamp": "2026-12-18T00:14:00Z"}

    def price(self, wallet=593_971_758, spent=29_490_656, now=None):
        return plan(self.resource, self.opportunity, self.quote, wallet, spent, 10_000,
                    self.now if now is None else now)

    def test_exact_rounded_minimum_and_optional_day_with_fee(self):
        result = self.price()
        self.assertEqual(result["minimumDebitE8s"], 31_676_834)
        self.assertEqual(result["preferredDebitE8s"], 33_094_239)
        self.assertEqual(result["debitE8s"], 33_094_239)
        self.assertGreaterEqual(result["quotedCycles"], result["shortfallCycles"])
        fallback = self.price(wallet=result["minimumDebitE8s"])
        self.assertEqual(fallback["debitE8s"], result["minimumDebitE8s"])
        self.assertEqual(fallback["status"], "quoted")

    def test_rejects_an_over_cap_transfer_even_when_the_wallet_could_afford_it(self):
        result = self.price(spent=PHASE_LIMIT_E8S - 31_676_833)
        self.assertEqual(result["status"], "insufficient")
        self.assertEqual(result["unfundedDebitE8s"], 1)
        self.assertEqual(result["transferE8s"], 0)

    def test_fully_funded_gate_does_not_need_an_extra_transfer(self):
        reviewer = self.resource["targets"]["reviewer"]
        reviewer["liquid"] = reviewer["pilotRequired"]
        self.quote = {}
        self.assertEqual(self.price()["debitE8s"], 0)

    def test_stale_resource_unverified_quote_and_missing_opportunity(self):
        with self.assertRaisesRegex(ValueError, "stale or incompatible"):
            self.price(now=self.now + 95)
        self.quote["certificateVerified"] = False
        with self.assertRaisesRegex(ValueError, "fresh certified CMC"):
            self.price()
        self.opportunity["status"] = "none"
        with self.assertRaisesRegex(RuntimeError, "fresh native preparation opportunity"):
            self.price()
