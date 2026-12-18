import gzip
from hashlib import sha256
import json
from pathlib import Path
import tempfile
from unittest import TestCase

from gate import release_reference, reviewer_gate, STORAGE_RESERVATION_THRESHOLD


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

    def test_paired_release_accepts_exact_artifacts_and_prices_positive_growth(self):
        with tempfile.TemporaryDirectory() as tmp:
            release = Path(tmp)
            rollback = release / "rollback.wasm.gz"

            def package(path, raw):
                compressed = gzip.compress(raw, mtime=0)
                path.write_bytes(compressed)
                return {name: {"sha256": sha256(body).hexdigest(), "bytes": len(body)}
                        for name, body in [("gzip", compressed), ("raw", raw)]}

            old = package(rollback, b"a")
            new = package(release / "reviewer.wasm.gz", b"a" * 42_236)
            manifest = {
                "candidate": {"reviewer": new},
                "rollback": {"reviewer": old},
                "planning": {"reviewer": {"addedProjectedIdlePerDay": 2_822_058}},
            }
            (release / "manifest.json").write_text(json.dumps(manifest))
            baseline = release / "prior.json"
            with self.assertRaisesRegex(ValueError, "requires its predecessor"):
                release_reference(release, rollback)
            baseline.write_text(json.dumps({"reviewer": self.settled}))
            with self.assertRaisesRegex(ValueError, "disagrees with its settled predecessor"):
                release_reference(release, rollback, baseline)
            self.placement["certifiedModule"] = old["gzip"]["sha256"]
            self.settled["installedPlacement"] = self.placement.copy()
            baseline.write_text(json.dumps({"reviewer": self.settled}))
            result = release_reference(release, rollback, baseline)
            self.assertEqual(result["installedPlacement"]["certifiedModule"], new["gzip"]["sha256"])
            self.assertEqual(result["projectedIdleCyclesPerDay"], 15_572_584_191 + 2_822_058)
            manifest["planning"]["reviewer"]["addedProjectedIdlePerDay"] = 0
            (release / "manifest.json").write_text(json.dumps(manifest))
            self.assertEqual(release_reference(release, rollback, baseline)["projectedIdleCyclesPerDay"],
                             15_572_584_191 + 2_822_057)
            rollback.write_bytes(gzip.compress(b"b", mtime=0))
            with self.assertRaisesRegex(ValueError, "Unexpected gzip identity"):
                release_reference(release, rollback, baseline)
