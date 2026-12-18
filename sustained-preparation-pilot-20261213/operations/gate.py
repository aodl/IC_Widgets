"""Price a finite Reviewer pilot from a fresh authenticated and certified sample."""

import argparse
from datetime import datetime, timezone
import gzip
from hashlib import sha256
import json
from pathlib import Path

STABLE_GROWTH = 8 * 1024**2
STORAGE_RESERVATION_THRESHOLD = 750 * 1024**3
INSTALL_AND_BASE_FEE_13_NODES = 300_005_000_000
APPLICATION_STORAGE_PER_GIB_SECOND_13_NODES = 317_500
OPERATING_FLOOR = 50_000_000_000
ACCOUNTED_ALLOWANCE = 500_000_000_000
PILOT_DURATION_SECONDS = 7_200
TIMER_WORKING_CAPITAL = 230_000_000_000
FOREGROUND_PREPAYMENT = 925_000_000_000
FOREGROUND_CONTINGENCY = 100_000_000_000
OPPORTUNITY_MAX_AGE = 15 * 60


def number(value):
    return int(str(value).replace("_", ""))


def divided_up(value, divisor):
    return (value + divisor - 1) // divisor


def moment(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def read(path):
    return json.loads(path.read_text())


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def eligible_opportunity(report, now):
    """Require a fresh native observation with a supported undecided proposal."""
    if report.get("status") == "candidates" and report.get("observed_at"):
        age = now - moment(report["observed_at"]).timestamp()
        if 0 <= age < OPPORTUNITY_MAX_AGE and any(
            type(candidate.get("id")) is int and candidate["id"] > 0
            and type(candidate.get("deadline_seconds")) is int and candidate["deadline_seconds"] > now
            and candidate.get("family")
            for candidate in report["candidates"]
        ):
            return
    raise RuntimeError("activation requires a fresh native preparation opportunity")


def verify_artifact(path, expected):
    compressed = path.read_bytes()
    raw = gzip.decompress(compressed)
    for encoding, contents in (("gzip", compressed), ("raw", raw)):
        identity = expected[encoding]
        require(len(contents) == identity["bytes"] and sha256(contents).hexdigest() == identity["sha256"],
                f"Unexpected {encoding} identity for {path.name}")


def release_reference(release, rollback, predecessor_resources=None):
    manifest = read(release / "manifest.json")
    candidate = manifest["candidate"]["reviewer"]
    if "prospectiveRollback" in manifest:
        predecessor = manifest["prospectiveRollback"]["reviewerPackageB"]
        settled = read(release / "production" / "resources.json")["reviewer"]
        verify_artifact(release / "candidate" / "reviewer.wasm.gz", candidate)
        verify_artifact(rollback, predecessor)
        require(candidate["gzip"]["sha256"] == settled["installedPlacement"]["certifiedModule"]
                and predecessor["gzip"]["sha256"] == settled["predecessor"],
                "Release and settled asset identities disagree")
        return settled

    require(predecessor_resources is not None, "The paired release requires its predecessor production resources")
    predecessor = manifest["rollback"]["reviewer"]
    verify_artifact(release / "reviewer.wasm.gz", candidate)
    verify_artifact(rollback, predecessor)
    settled = read(predecessor_resources)["reviewer"]
    prior = settled["installedPlacement"]
    require(prior["certifiedModule"] == predecessor["gzip"]["sha256"],
            "Reviewer rollback disagrees with its settled predecessor")
    growth_bytes = max(0, candidate["raw"]["bytes"] - predecessor["raw"]["bytes"])
    growth_idle = divided_up(
        growth_bytes * APPLICATION_STORAGE_PER_GIB_SECOND_13_NODES * prior["signingNodes"] * 86_400,
        13 * 1024**3,
    )
    planned_growth = manifest["planning"]["reviewer"]["addedProjectedIdlePerDay"]
    return settled | {
        "installedPlacement": prior | {"certifiedModule": candidate["gzip"]["sha256"]},
        "projectedIdleCyclesPerDay": settled["projectedIdleCyclesPerDay"] + max(growth_idle, planned_growth),
    }


def reviewer_gate(status, placement, subnet_record, state_bytes, settled, settings):
    reference = settled["installedPlacement"]
    require(all(placement[key] == reference[key] for key in
                ("canister", "subnet", "signingNodes", "certifiedModule", "certifiedControllers")),
            "Reviewer differs from the reviewed installation")
    nodes = placement["signingNodes"]
    require(subnet_record.count("membership:") == nodes and "SUBNET_TYPE_APPLICATION" in subnet_record
            and "sev_enabled: true" not in subnet_record and 0 <= state_bytes < STORAGE_RESERVATION_THRESHOLD,
            "Subnet tariff or storage reservation conditions changed")
    require(status["settings"] == settings and sorted(settings["controllers"]) == placement["certifiedControllers"]
            and status["status"] == {"running": None}
            and bytes(status["module_hash"][0]).hex() == placement["certifiedModule"],
            "Authenticated settings or module identity differ from the verified placement")
    require(number(status["reserved_cycles"]) == 0, "Management reserved cycles changed")
    stable = number(status["memory_metrics"]["stable_memory_size"])
    remaining_growth = settled["stableBytes"] + STABLE_GROWTH - stable
    require(settled["stableBytes"] <= stable and remaining_growth >= 0, "Stable memory falls outside the qualified envelope")
    daily_cushion = settled["projectedIdleCyclesPerDay"] - settled["settledIdleCyclesPerDay"]
    require(daily_cushion >= 0, "Invalid reviewed storage growth cushion")
    idle = max(settled["projectedIdleCyclesPerDay"], number(status["idle_cycles_burned_per_day"]) + daily_cushion)
    freezing = divided_up(number(settings["freezing_threshold"]) * idle, 86_400)
    prepayment = divided_up(INSTALL_AND_BASE_FEE_13_NODES * nodes, 13)
    protected = prepayment + freezing + 21 * idle + OPERATING_FLOOR
    window_idle = divided_up(idle * PILOT_DURATION_SECONDS, 86_400)
    opening = protected + ACCOUNTED_ALLOWANCE + TIMER_WORKING_CAPITAL + FOREGROUND_PREPAYMENT + FOREGROUND_CONTINGENCY + window_idle
    liquid = number(status["cycles"])
    return {
        **placement, "settings": settings, "isCandidate": True, "liquid": liquid, "reserved": 0,
        "stableBytes": stable, "stableGrowthRemainingBytes": remaining_growth,
        "projectedIdleCyclesPerDay": idle, "protectedOperatingRollback": protected,
        "freezingReserve": freezing, "additionalIdle14": 14 * idle, "practical7": 7 * idle,
        "rollbackPrepayment": prepayment, "pilotIdle": window_idle,
        "timerWorkingCapital": TIMER_WORKING_CAPITAL, "foregroundPrepay": FOREGROUND_PREPAYMENT,
        "foregroundContingency": FOREGROUND_CONTINGENCY, "pilotRequired": opening, "pilotMargin": liquid - opening,
        "margin": liquid - protected,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sample", type=Path)
    parser.add_argument("release", type=Path)
    parser.add_argument("rollback", type=Path)
    parser.add_argument("settings", type=Path, help="Package B production installation resource record")
    parser.add_argument("--predecessor-resources", type=Path,
                        help="Settlement record matching the paired release's exact Reviewer rollback")
    args = parser.parse_args()
    settled = release_reference(args.release, args.rollback, args.predecessor_resources)
    now = datetime.now(timezone.utc)
    signed = read(args.sample / "placement.json")
    placement = signed["canisters"]["reviewer"]
    started = moment((args.sample / "status-started.txt").read_text().strip())
    finished = moment((args.sample / "status-finished.txt").read_text().strip())
    require(started <= finished <= now and (now - started).total_seconds() < 95
            and 0 <= (now - moment(placement["certifiedAt"])).total_seconds() < 95, "Resource sample is stale")
    subnet = placement["subnet"]
    gate = reviewer_gate(read(args.sample / "reviewer.json"), placement,
                         (args.sample / f"{subnet}.subnet.txt").read_text(),
                         signed["metrics"][subnet]["stateBytes"], settled, read(args.settings)["reviewer"]["settings"])
    print(json.dumps({"startedAt": started.isoformat(), "finishedAt": finished.isoformat(),
                      "targets": {"reviewer": gate}}, indent=2))


if __name__ == "__main__":
    main()
