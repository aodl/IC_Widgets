from unittest import TestCase

from gate import reviewer_gate, STORAGE_RESERVATION_THRESHOLD


class ReviewerGateTests(TestCase):
    def setUp(self):
        self.settings = {"freezing_threshold": "2_592_000", "controllers": ["operator"]}
        self.placement = {"canister": "reviewer", "subnet": "application", "certifiedModule": "01" * 32,
                          "signingNodes": 34, "certifiedControllers": ["operator"]}
        self.settled = {"installedPlacement": self.placement.copy(), "stableBytes": 184_614_912,
                        "projectedIdleCyclesPerDay": 15_572_584_191, "settledIdleCyclesPerDay": 14_804_127_083}
        self.status = {"settings": self.settings, "status": {"running": None}, "module_hash": [[1] * 32],
                       "memory_metrics": {"stable_memory_size": 184_614_912}, "reserved_cycles": 0,
                       "idle_cycles_burned_per_day": 14_808_506_063, "cycles": 3_106_163_365_737}
        self.subnet = "membership:\n" * 34 + "subnet_type: SUBNET_TYPE_APPLICATION"

    def quote(self, state_bytes=1):
        return reviewer_gate(self.status, self.placement, self.subnet, state_bytes, self.settled, self.settings)

    def test_reproduces_the_combined_reviewer_planning_gate(self):
        gate = self.quote()
        self.assertEqual(gate["protectedOperatingRollback"], 1_629_053_583_260)
        self.assertEqual(gate["pilotRequired"], 3_385_351_663_525)
        self.assertEqual(gate["pilotMargin"], -279_188_297_788)
        self.assertEqual(gate["stableGrowthRemainingBytes"], 8 * 1024**2)

    def test_changed_tariff_or_storage_refuses_the_sample(self):
        with self.assertRaisesRegex(ValueError, "tariff"):
            self.quote(STORAGE_RESERVATION_THRESHOLD)
        self.subnet += "\nsev_enabled: true"
        with self.assertRaisesRegex(ValueError, "tariff"):
            self.quote()

    def test_changed_module_or_reserved_cycles_refuses_the_sample(self):
        self.status["module_hash"] = [[0] * 32]
        with self.assertRaisesRegex(ValueError, "identity"):
            self.quote()
        self.status["module_hash"] = [[1] * 32]
        self.status["reserved_cycles"] = 1
        with self.assertRaisesRegex(ValueError, "reserved"):
            self.quote()
