"""Sample the Reviewer resource gate when the recurring Governance scan finds a workload."""

import argparse
from datetime import datetime, timezone
import fcntl
import json
from pathlib import Path
import subprocess
import sys
import tempfile

from gate import eligible_opportunity, read


def write(path, value):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, indent=2) + "\n")
    temporary.replace(path)


def utc_now():
    return datetime.now(timezone.utc).timestamp()


def preflight(opportunity, root, sample_gate, now=utc_now):
    """Take one read-only sample per material cohort, with one later-scan retry."""
    try:
        eligible_opportunity(opportunity, now())
    except RuntimeError:
        return None

    cohort = sorted(opportunity["candidates"], key=lambda row: (row["id"], row["deadline_seconds"]))
    root.mkdir(parents=True, exist_ok=True)
    with (root/"preflight.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return None
        path = root/"latest.json"
        previous = read(path) if path.exists() else {}
        same = previous.get("candidates") == cohort
        if same and (previous["status"] == "sampled" or previous["observedAt"] == opportunity["observed_at"]
                     or previous["attempts"] >= 2):
            return None
        folder = Path(tempfile.mkdtemp(prefix="reviewer-", dir=root))
        record = {"candidates": cohort, "observedAt": opportunity["observed_at"], "directory": folder.name,
                  "attempts": previous["attempts"] + 1 if same else 1, "status": "started"}
        write(folder/"opportunity.json", opportunity)
        write(path, record)
        try:
            eligible_opportunity(opportunity, now())
            gate = sample_gate(folder)
            eligible_opportunity(opportunity, now())
            reviewer = gate["targets"]["reviewer"]
        except (OSError, ValueError, RuntimeError, KeyError, subprocess.SubprocessError) as error:
            write(path, record | {"status": "failed", "reason": str(error)[:400]})
            raise
        record |= {"status": "sampled", "finishedAt": gate["finishedAt"], "module": reviewer["certifiedModule"],
                   "liquidCycles": reviewer["liquid"], "pilotRequiredCycles": reviewer["pilotRequired"],
                   "pilotMarginCycles": reviewer["pilotMargin"]}
        write(path, record)
        return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--opportunity", type=Path, required=True, help="Native opportunity JSON, or - for stdin")
    parser.add_argument("--state-dir", type=Path, required=True)
    parser.add_argument("--sampler", type=Path, required=True, help="Existing authenticated read-only sampler")
    parser.add_argument("--release", type=Path, required=True)
    parser.add_argument("--rollback", type=Path, required=True)
    parser.add_argument("--predecessor-resources", type=Path, required=True)
    args = parser.parse_args()

    def sample_gate(folder):
        sample = folder/"sample"
        with (folder/"sample.log").open("x") as log:
            subprocess.run(["bash", str(args.sampler.resolve()), str(sample), "after"],
                           stdout=log, stderr=subprocess.STDOUT, timeout=75, check=True)
            admission = Path(__file__).with_name("gate.py")
            with (folder/"gate.json").open("x") as gate:
                subprocess.run([sys.executable, str(admission), str(sample), str(args.release), str(args.rollback),
                                str(sample/"reviewed-settings.json"), "--predecessor-resources",
                                str(args.predecessor_resources)], stdout=gate, stderr=log, timeout=15, check=True)
        return read(folder/"gate.json")

    opportunity = json.load(sys.stdin) if str(args.opportunity) == "-" else read(args.opportunity)
    result = preflight(opportunity, args.state_dir.resolve(), sample_gate)
    if result:
        print(json.dumps(result))


if __name__ == "__main__":
    main()
