"""Bind supplied preparation packages to captured executable identities."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import hashlib
import json
import sys

root = Path(sys.argv[1])
case = json.loads((root / "decoded-instructions.json").read_text())
digest = lambda blob: hashlib.sha256(blob).hexdigest()
gov = {int(row["id"]): row for row in map(json.loads, (root / "governance.jsonl").read_text().splitlines())}
result = []
with ZipFile(root / "reviewer-supplied-reviews.zip") as archive:
    for stage in case["preps"]:
        proposal = stage["id"]
        original = archive.read(f"proposal-{proposal}-review.zip")
        with ZipFile(BytesIO(original)) as package:
            manifest = json.loads(package.read("manifest.json"))
            assert len(package.namelist()) == len(manifest["files"]) + 1
            assert set(package.namelist()) == {"manifest.json", *manifest["files"]}
            for name, expected in manifest["files"].items():
                assert digest(package.read(name)) == expected
            assert manifest["proposalIds"] == [str(proposal)]
            assert (manifest["registry"], manifest["subnet"]) == (case["pin"], case["source"])
            assignment = json.loads(package.read("assignments.json"))
            discovery = json.loads(package.read("discovery.json"))
            for attachment in (assignment, discovery):
                assert attachment["caseSha256"] == manifest["caseSha256"]
                assert attachment["registry"] == case["pin"]
                assert attachment["scope"] == {"subnet": case["source"], "order": "A", "step": 1}
            assert discovery["proposals"] == [{
                "id": str(proposal), "function": gov[proposal]["nnsFunction"],
                "payloadSha256": gov[proposal]["payloadSha256"],
            }]
            coverage = assignment["coverage"]
            assert coverage["checked"] == coverage["listed"] and not coverage["missing_subnets"]
            assert len(coverage["assignments"]) == len(stage["add"])
            assert {node["__principal__"] for node, _ in coverage["assignments"]} == set(stage["add"])
            assert all(state == {"RegisteredUnassigned": None} for _, state in coverage["assignments"])
            result.append({
                "id": proposal, "caseSha256": manifest["caseSha256"], "zipSha256": digest(original),
                "assignmentsSha256": manifest["files"]["assignments.json"],
                "payloadSha256": gov[proposal]["payloadSha256"], "registry": case["pin"],
                "subnetsChecked": coverage["checked"], "registeredUnassigned": stage["add"],
            })
print(json.dumps(result, indent=2))
