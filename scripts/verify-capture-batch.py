#!/usr/bin/env python3
"""Check the browser's disposable capture archive against its recorded workload."""
import hashlib
import json
import pathlib
import re
import sys
import zipfile
from collections import Counter

root = pathlib.Path(sys.argv[1])
trace = json.loads((root / "browser.json").read_text())
cases = {case["id"]: case for case in trace["captured"]["cases"]}
jobs = trace["captured"]["jobs"]
total = len(jobs)
assert total == 23 and len(cases) == 22
assert len([row for row in jobs if row.get("terminal")]) == 1
original = json.loads((root / "original-case.json").read_text())
digest = lambda data: hashlib.sha256(data).hexdigest()
assert digest(original["body"].encode()) == original["id"]

with zipfile.ZipFile(root / "complete-batch.zip") as batch:
    assert len(batch.namelist()) == len(set(batch.namelist()))
    index = json.loads(batch.read("batch-index.json"))
    assert len(index["queue"]) == total
    assert len(index["completed"]) == len(cases)
    assert not index["excluded"]
    for entry in index["completed"]:
        folder = entry["folder"]
        manifest = entry["manifest"]
        assert json.loads(batch.read(f"{folder}/manifest.json")) == manifest
        case = cases[manifest["caseSha256"]]
        assert manifest["proposalIds"] == case["ids"] and manifest["registry"] == case["pin"]
        assert folder == "proposal-" + "-".join(case["ids"]) + "/" + case["id"]
        assert {"review.md", "map.png"} <= set(manifest["files"])
        for name, expected in manifest["files"].items():
            assert digest(batch.read(f"{folder}/{name}")) == expected
        assert batch.read(f"{folder}/map.png")[:8] == bytes.fromhex("89504e470d0a1a0a")
        assert re.fullmatch(r"[0-9a-f]{64}", manifest["calculationInputSha256"])
        assert re.fullmatch(r"[0-9a-f]{64}", manifest["portableCalculationInputSha256"])
        markdown = batch.read(f"{folder}/review.md").decode()
        assert all(f"[{proposal}](https://dashboard.internetcomputer.org/proposal/{proposal})" in markdown
                   for proposal in case["ids"])
        assert "(map.png)" in markdown and "**VOTE**" not in markdown
        if "assignments.json" in manifest["files"]:
            assignments = json.loads(batch.read(f"{folder}/assignments.json"))
            assert assignments["caseSha256"] == case["id"]
            assert assignments["registry"] == case["pin"]
        if case["id"] == original["id"]:
            with zipfile.ZipFile(root / "original-package.zip") as package:
                for name in [*manifest["files"], "manifest.json"]:
                    assert package.read(name) == batch.read(f"{folder}/{name}")
                assert "# Proposal [880000]" in markdown
                assert "[Example reviewer](https://dashboard.internetcomputer.org/neuron/1)" in markdown
                assert "<details>" in markdown and "**Fixture** - [Dashboard]" in markdown
                assert "—" not in markdown and "–" not in markdown
                (root / "personalized-review.md").write_text(markdown)

work = trace["prior"]["work"] + trace["captured"]["work"]
names = Counter(trace["prior"]["calls"] + trace["captured"]["calls"])
assert trace["captured"]["calls"] == trace["final"]["calls"]
assignments = [row for row in work if row["method"] == "check_captured_incoming_assignments"]
summary = {
    "observed": total,
    "retainedComparisons": len(cases),
    "packageCount": len(trace["final"]["packages"]),
    "terminalBeforeCapture": [row["id"] for row in jobs if row.get("terminal")],
    "originalPin": trace["prior"]["job"]["registry"],
    "registryPins": sorted({case["pin"] for case in cases.values()}, key=int),
    "reviewerUpdates": sum(count for method, count in names.items() if method != "captured_membership_baseline"),
    "reviewerQueries": names["captured_membership_baseline"],
    "physicalReads": sum(row["physical"] for row in work),
    "logicalReceipts": sum(row["logical"] for row in work),
    "cacheHits": sum(row["hits"] for row in work),
    "sourceBytes": sum(int(row["sourceBytes"]) for row in work),
    "inCallCycles": sum(int(row["inCallCycles"]) for row in work),
    "captureMs": trace["captureMs"],
    "packageMs": trace["packageMs"],
    "pngRenderMs": trace["final"]["renderMs"],
    "storageBytes": trace["final"]["storage"],
    "bulkArchiveBytes": (root / "complete-batch.zip").stat().st_size,
    "scopeCounts": dict(Counter(row["coverage"]["checked"] for row in trace["captured"]["assignments"])),
    "assignmentPhysicalReads": [row["physical"] for row in assignments],
    "assignmentCacheHits": [row["hits"] for row in assignments],
    "archiveAndRedownloadVerified": True,
    "publication": trace["final"]["publication"],
    "outsideRequests": trace["external"],
}
(root / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
print(json.dumps(summary, indent=2))
