"""Size the pinned archived request bytes. This script performs no source acquisition."""
import json
from pathlib import Path

archive = json.loads(Path("docs/subnet-activity/governance-2026-11-27/pinned-registry-values.json").read_text())
records = archive["records"]
consensus = ["subnet_list", *(key for key in records if key.startswith("subnet_record_"))]
dual = [key.removeprefix("node_record_") for key in sorted(records)
        if key.startswith("node_record_") and "api_boundary_node_" + key.removeprefix("node_record_") in records]
role_keys = [prefix + node for node in dual[:2] for prefix in ("node_record_", "api_boundary_node_")]
assert len(role_keys) == 4 and len(consensus) == 99


def size(keys):
    return {"records":len(keys),
            "argumentBytes":sum(len(records[key]["argumentHex"])//2 for key in keys),
            "replyBytes":sum(len(records[key]["replyHex"])//2 for key in keys),
            "largestReplyBytes":max(len(records[key]["replyHex"])//2 for key in keys)}


print(json.dumps({"archivedRegistry":archive["requestedVersion"], "consensusKeys":size(consensus),
    "twoCandidates":dual[:2], "candidateRecords":size(role_keys),
    "batchedColdReadSet":size(consensus+role_keys),
    "separateColdReadSets":size(consensus+consensus+role_keys)}, indent=2))
