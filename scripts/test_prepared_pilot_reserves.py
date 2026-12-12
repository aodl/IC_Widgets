import io
import json
import unittest
from dataclasses import asdict, replace

from prepared_pilot_reserves import ReserveMonitor, ReserveSample, live_reserve_sample, monitor_stream


class ReserveTests(unittest.TestCase):
    def setUp(self):
        self.sample = ReserveSample(3162, 1628, 498, 925, 100, 2)
        self.monitor = ReserveMonitor(135)
        self.assertEqual(self.monitor.assess(self.sample, 0), "funded")

    def test_live_third_pilot_can_wait_for_settlement(self):
        temporary = replace(self.sample, liquid=2940)
        self.assertEqual(self.monitor.assess(temporary, 30, 20), "await-foreground-settlement")
        self.assertEqual(self.monitor.assess(temporary, 110, 95), "await-foreground-settlement")
        settled = replace(self.sample, liquid=3158)
        self.assertEqual(self.monitor.assess(settled, 118), "funded")

    def test_verified_quote_reduces_only_unused_foreground_provision(self):
        quoted = replace(self.sample, liquid=2942, verified_foreground_prepaid=220)
        self.assertEqual(quoted.unused_foreground_provision, 705)
        self.assertEqual(self.monitor.assess(quoted, 30), "funded")
        self.assertEqual(self.monitor.assess(replace(quoted, liquid=1627), 31), "protected-reserve-shortfall")
        self.assertEqual(self.monitor.assess(replace(quoted, liquid=1700), 31), "committed-reserve-shortfall")

    def test_unexpected_expenditure_requires_pause(self):
        lacking = replace(self.sample, liquid=3100)
        self.assertEqual(self.monitor.assess(lacking, 10), "foreground-provision-shortfall")
        self.assertEqual(self.monitor.assess(lacking, 10, -1), "foreground-provision-shortfall")
        self.assertEqual(self.monitor.assess(lacking, 10, 5), "await-foreground-settlement")
        self.assertEqual(self.monitor.assess(lacking, 141, 140), "foreground-provision-shortfall")

    def test_rejected_or_interrupted_calls_cannot_hide_unsettled_spend(self):
        held = replace(self.sample, liquid=3010)
        self.assertEqual(self.monitor.assess(held, 10, 5), "await-foreground-settlement")
        charged = replace(held, background_remaining=248)
        self.assertEqual(self.monitor.assess(charged, 60), "funded")
        self.assertEqual(self.monitor.assess(replace(held, management_reserved=1), 61), "management-reservation-changed")
        self.assertEqual(self.monitor.assess(replace(held, verified_foreground_prepaid=0), 62), "foreground-provision-shortfall")


    def test_exact_third_pilot_reserves_use_observed_liquid_only(self):
        base = ReserveSample(
            3_160_802_250_037, 1_628_385_296_192, 498_000_000_000,
            925_000_000_000, 100_000_000_000, 1_000_000_000,
        )
        values = [
            (0, base, None),
            (84, replace(base, liquid=2_940_018_561_630), 80),
            (185, replace(base, liquid=3_158_273_857_846), 80),
        ]
        inputs = [json.dumps({"at": t, "cycles": asdict(s), "foreground_started_at": start})
                  for t, s, start in values]
        output = io.StringIO()
        self.assertEqual(monitor_stream(inputs, output), 0)
        self.assertEqual([json.loads(line)["verdict"] for line in output.getvalue().splitlines()],
                         ["funded", "await-foreground-settlement", "funded"])


    def test_ending_the_observation_stream_during_settlement_stops(self):
        inputs = [
            json.dumps({"at": 0, "cycles": asdict(self.sample)}),
            json.dumps({"at": 30, "foreground_started_at": 20,
                        "cycles": asdict(replace(self.sample, liquid=2940))}),
        ]
        self.assertEqual(monitor_stream(inputs, io.StringIO()), 2)


    def test_live_observation_accounts_for_held_background_job(self):
        settings = {"freezing_threshold": "2_592_000"}
        gate = dict(certifiedModule="ab", settings=settings, stableBytes=8,
                    stableGrowthRemainingBytes=2, foregroundPrepay=925, foregroundContingency=100,
                    protectedOperatingRollback=1628, projectedIdleCyclesPerDay=24,
                    pilotAllowance=500, pilotDeadlineNs=7_200_000_000_000)
        status = {"module_hash": [[171]], "settings": settings, "status": {"running": None},
                  "memory_metrics": {"stable_memory_size": 8}, "idle_cycles_burned_per_day": 24,
                  "cycles": 3010, "reserved_cycles": 0}
        report = {"checkedAt": "1970-01-01T00:00:00Z", "trust": "IC root",
                  "scheduler": {"enabled": True, "pilot": {"deadlineNs": "7200000000000",
                                                           "allowanceCycles": "500", "accountedCycles": "250"}}}
        candidate = live_reserve_sample(gate, status, report, 0)
        self.assertEqual(candidate.background_remaining, 250)
        self.assertEqual(candidate.verified_foreground_prepaid, 0)
        self.assertEqual(ReserveMonitor(135).assess(candidate, 0), "funded")
        with self.assertRaisesRegex(ValueError, "operator observation"):
            live_reserve_sample(gate, status, report, 31)
        report["scheduler"]["pilot"]["deadlineNs"] = "8000000000000"
        with self.assertRaisesRegex(ValueError, "window changed"):
            live_reserve_sample(gate, status, report, 0)


if __name__ == "__main__":
    unittest.main()
