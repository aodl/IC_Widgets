#!/usr/bin/env python3
"""Read-only, bounded NNS Governance discovery for development triage."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone

ROOT = Path(__file__).resolve().parents[1]
GOVERNANCE = "rrkah-fqaaa-aaaaa-aaaaq-cai"
INTERFACE = ROOT / "vendor/ic/rs/nns/governance/canister/governance.did"
REVIEW_ARCHIVE = ROOT / "docs/proposal-reviews"
SCOPES = {"undecided": ([1], []), "accepting": ([], [1]), "history": ([], [])}
SUPPORTED = {1, 2, 7, 13, 16, 18, 25, 26, 27, 31, 43, 44, 56, 59}
PARTIAL = {23, 46, 47, 53, 54}
INFRASTRUCTURE = {6, 8, 15, 21, 22, 24, 28, 29, 32, 33, 49, 52, 55, 57}
CODE = {3, 4, 5, 9, 11, 19, 30, 36, 37, 38, 40, 41, 42, 48, 50, 51}
OUTSIDE = {10, 12, 14, 17, 20, 34, 35, 39, 58}
# Scheduled analysis is narrower than the production Inspector's review catalogue.
# Match the installed Reviewer's prepared_spike::family and proposal_family.
PREPARED_FUNCTIONS = {
    2: "Membership", 7: "Subnet configuration", 13: "Membership", 16: "Administration",
    25: "Firewall", 26: "Firewall", 27: "Firewall", 31: "Membership", 43: "Boundary",
    44: "Boundary", 56: "Split", 59: "Merge",
}
PILOT_OBSERVATION_AGE = timedelta(minutes=15)
OBSERVATION_ERRORS = (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, IndexError)

# Reviewed gaps with distinct live and candidate behaviour. Update after a
# verified release. Keep this out of persisted observations and change detection.
REVIEW_GAPS = {
    23: {"installed": "operator_removal_bounded", "candidate_pr": 46,
         "remaining_limit": "Deletion remains unresolved without complete authenticated NodeRecord coverage."},
    47: {"installed": "instruction_only", "candidate_pr": 53,
         "remaining_limit": "Registered version does not establish running software or health."},
    53: {"installed": "instruction_only", "candidate_pr": 53,
         "remaining_limit": "Governance execution does not establish the current intake mode."},
    54: {"installed": "instruction_only", "candidate_pr": 53,
         "remaining_limit": "Governance execution does not establish the current intake mode."},
}


def optional(val):
    return val[0] if val else None


def integer(val):
    return int(str(val).replace("_", ""))


def classification(action, function):
    if action == "ExecuteNnsFunction":
        for functions, label in (
            (CODE, "primarily_code"), (SUPPORTED, "relevant_supported"),
            (PARTIAL, "relevant_partial"), (INFRASTRUCTURE, "relevant_unsupported"),
            (OUTSIDE, "outside_scope"),
        ):
            if function in functions:
                return label
    if action == "AddOrRemoveNodeProvider":
        return "relevant_supported"
    if action in {"InstallCode", "UpdateStandardEngineReplicaVersion"}:
        return "primarily_code"
    if action in {"Motion", "ManageNeuron", "ManageNetworkEconomics", "RewardNodeProvider",
                  "RewardNodeProviders", "ApproveGenesisKyc", "SetDefaultFollowees",
                  "CreateServiceNervousSystem"}:
        return "outside_scope"
    return "needs_classification"


def project(row, *, directed=False):
    proposal = optional(row.get("proposal")) or {}
    action, payload = next(iter((optional(proposal.get("action")) or {}).items()), (None, {}))
    function = payload.get("nns_function") if action == "ExecuteNnsFunction" else None
    wire = payload.get("payload") if action == "ExecuteNnsFunction" else None
    return {
        "id": integer(optional(row["id"])["id"]),
        "action": action,
        "function": function,
        "classification": classification(action, function),
        "payload_sha256": hashlib.sha256(bytes(wire)).hexdigest() if wire or (directed and wire is not None) else None,
        "decision": row["status"],
        "reward_status": row.get("reward_status"),
        "effective_deadline_seconds": optional(row.get("deadline_timestamp_seconds")),
        "executed_seconds": row.get("executed_timestamp_seconds"),
        "submitted_seconds": integer(row["proposal_timestamp_seconds"]),
    }


def merge_executable(row, prior):
    if prior is None:
        return row
    if row["action"] is None:
        return row | {field: prior[field] for field in ("action", "function", "classification", "payload_sha256")}
    if not row["payload_sha256"] and (row["action"], row["function"]) == (prior["action"], prior["function"]):
        return row | {"payload_sha256": prior["payload_sha256"]}
    return row


def needs_executable_reply(row):
    if row["classification"] in {"primarily_code", "outside_scope"}:
        return False
    return row["action"] is None or (row["action"] == "ExecuteNnsFunction" and not row["payload_sha256"])


def candid_vector(values):
    return "vec {" + "".join(f"{v};" for v in values) + "}"


def query(method, argument):
    env = os.environ | {"DFX_IDENTITY": "codex_local", "DFX_WARNING": "-mainnet_plaintext_identity"}
    response = subprocess.run(
        ["dfx", "canister", "call", "--network", "ic", "--query", "--output", "json",
         "--candid", str(INTERFACE), GOVERNANCE, method, argument],
        env=env, check=True, timeout=20, capture_output=True,
    )
    return json.loads(response.stdout)


def read_page(scope, before, limit):
    status, reward = SCOPES[scope]
    cursor = "null" if before is None else f"opt record {{ id = {before} : nat64 }}"
    argument = (
        f"(record {{ limit = {limit}; omit_large_fields = opt true; before_proposal = {cursor}; "
        f"include_status = {candid_vector(status)}; include_reward_status = {candid_vector(reward)}; "
        "exclude_topic = vec {}; return_self_describing_action = opt false })"
    )
    return query("list_proposals", argument)["proposal_info"]


def read_proposal(proposal):
    return optional(query("get_proposal_info", f"({proposal} : nat64)"))


def scan(read, scope, cap, watermark=None, cutoff=None):
    cursor = None
    rows = []
    first_id = None
    for calls in range(1, cap + 1):
        try:
            page = [project(row) for row in read(scope, cursor, 30)]
        except OBSERVATION_ERRORS as error:
            where = "at the first page" if cursor is None else f"before proposal {cursor}"
            if isinstance(error, subprocess.CalledProcessError):
                reason = f"dfx exited with status {error.returncode}"
            elif isinstance(error, subprocess.TimeoutExpired):
                reason = f"source query timed out after {error.timeout} seconds"
            else:
                reason = str(error)
            raise ValueError(f"{scope} listing failed {where}. {reason}") from error
        ids = [row["id"] for row in page]
        if len(page) > 30 or ids != sorted(set(ids), reverse=True) or (
            cursor is not None and ids and ids[0] >= cursor
        ):
            raise ValueError(f"{scope} returned invalid pagination")
        if not page:
            return rows, calls, first_id
        if first_id is None:
            first_id = ids[0]
        for row in page:
            if watermark is not None and row["id"] <= watermark:
                return rows, calls, first_id
            # Initial bootstrap uses a 24-hour window. Proposal IDs are allocated
            # at creation, so all later scans can use an exact ID watermark.
            if cutoff is not None and row["submitted_seconds"] < cutoff:
                return rows, calls, first_id
            rows.append(row)
        cursor = ids[-1]
    raise ValueError(f"{scope} exceeded its {cap}-page observation limit")


def observe(read, previous, now, cap, read_one):
    watermark = previous.get("history_watermark")
    cutoff = int(now.timestamp()) - 86400 if watermark is None else None
    history, hc, newest = scan(read, "history", cap, watermark, cutoff)
    undecided, uc, _ = scan(read, "undecided", cap)
    accepting, ac, _ = scan(read, "accepting", cap)
    updated = {row["id"]: row for row in previous.get("proposals", [])}
    available = {}
    for row in (*history, *undecided, *accepting):
        key = row["id"]
        available[key] = merge_executable(row, available.get(key) or updated.get(key))
    directed_times = dict(previous.get("directed_observed_seconds", {}))
    directed_errors = []
    active_ids = {row["id"] for row in (*undecided, *accepting)}
    pending_lifecycle = {key for key, row in updated.items() if key not in available
                         and (row["reward_status"] == 1 or row["decision"] in {1, 3})}
    pending_executable = {key for key, row in (updated | available).items() if needs_executable_reply(row)}
    directed = sorted(pending_lifecycle | pending_executable,
                      key=lambda key: (directed_times.get(str(key), 0), key))[:8]
    for key in directed:
        directed_times[str(key)] = int(now.timestamp())
        try:
            raw = read_one(key)
            row = project(raw, directed=True) if raw is not None else None
        except OBSERVATION_ERRORS:
            row = None
        if row is None or row["id"] != key:
            directed_errors.append(key)
            continue
        available[key] = merge_executable(row, available.get(key) or updated.get(key))
    changes = []
    change_times = dict(previous.get("change_observed_at", {}))
    for key, row in sorted(available.items()):
        if row != updated.get(key) and row["classification"] not in {"primarily_code", "outside_scope"}:
            changes.append(row | {"observed_at": now.isoformat()})
            change_times[str(key)] = now.isoformat()
        if row["classification"] not in {"primarily_code", "outside_scope"}:
            updated[key] = row
        elif key in updated:
            del updated[key]
    lifecycle_times = dict(previous.get("lifecycle_observed_at", {}))
    previous_scan = previous.get("last_successful_check")
    if not lifecycle_times and previous_scan:
        for proposal in previous.get("accepting_ids", []) + previous.get("undecided_ids", []):
            lifecycle_times[str(proposal)] = previous_scan
    lifecycle_times.update({str(key): now.isoformat() for key in available if key in updated})
    recent = set(sorted(updated, reverse=True)[:256])
    retained_ids = active_ids | recent
    return {
        "last_successful_check": now.isoformat(),
        "history_watermark": max(newest or 0, watermark or 0) or None,
        "undecided_ids": sorted(row["id"] for row in undecided),
        "accepting_ids": sorted(row["id"] for row in accepting),
        "proposals": [updated[key] for key in sorted(updated) if key in retained_ids],
        "change_observed_at": {k: v for k, v in change_times.items() if int(k) in retained_ids},
        "lifecycle_observed_at": {k: v for k, v in lifecycle_times.items() if int(k) in retained_ids},
        "directed_observed_seconds": {k: v for k, v in directed_times.items() if int(k) in retained_ids},
        "unverified_lifecycle_ids": sorted(pending_lifecycle - available.keys()),
    }, {"source_queries": hc + uc + ac + len(directed), "changes": changes, "directed_errors": directed_errors}


def write_json(path, value):
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as temp:
        json.dump(value, temp, indent=2)
        temp.write("\n")
    os.replace(temp.name, path)


def attempt_path(state):
    return state.with_suffix(state.suffix + ".attempt")


def run(state, read, cap, quiet, read_one):
    state = state.resolve()
    state.parent.mkdir(parents=True, exist_ok=True)
    with state.with_suffix(state.suffix + ".lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return 0
        started = datetime.now(timezone.utc)
        attempt = {"started_at": started.isoformat()}
        write_json(attempt_path(state), attempt | {"status": "started"})
        try:
            previous = json.loads(state.read_text()) if state.exists() else {}
            current, report = observe(read, previous, started, cap, read_one)
            current["last_attempt"] = attempt | {
                "finished_at": datetime.now(timezone.utc).isoformat(),
                "status": "observed_with_directed_errors" if report["directed_errors"] else "observed",
                "source_queries": report["source_queries"],
                "directed_errors": report["directed_errors"],
            }
            write_json(state, current)
        except OBSERVATION_ERRORS as error:
            write_json(attempt_path(state), attempt | {
                "finished_at": datetime.now(timezone.utc).isoformat(),
                "status": "incomplete",
                "reason": " ".join(str(error).split())[:400],
            })
            raise
        if report["changes"] or report["directed_errors"] or not quiet:
            print(json.dumps(report))
    return 0


def timestamp(value):
    instant = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if instant.utcoffset() is None:
        raise ValueError("Use an ISO 8601 time with a timezone")
    return instant


def review_leads(state, since, archive):
    """Read the bounded observation and local review archive without contacting Governance."""
    if not state.get("last_successful_check"):
        raise ValueError("No successful Governance observation is available")
    accepting = set(state["accepting_ids"])
    recheck = set(state["unverified_lifecycle_ids"])
    changed = state["change_observed_at"]
    leads = []
    baseline_only = []
    for row in state["proposals"]:
        proposal = row["id"]
        if row["classification"] in {"primarily_code", "outside_scope"}:
            continue
        observed = changed.get(str(proposal))
        if observed is None:
            if proposal in accepting:
                baseline_only.append(proposal)
            continue
        if since is not None and timestamp(observed) <= since:
            continue
        archive_paths = [str(path.relative_to(archive)) for path in sorted((archive / str(proposal)).glob("*/review.md"))]
        gap = REVIEW_GAPS.get(row["function"]) if row["action"] == "ExecuteNnsFunction" else None
        leads.append(row | {"change_observed_at": observed, "accepting_at_last_scan": proposal in accepting,
                            "lifecycle_recheck_needed": proposal in recheck,
                            "executable_recheck_needed": needs_executable_reply(row), "archived_drafts": archive_paths,
                            "known_review_gap": gap})
    leads.sort(key=lambda row: (not row["accepting_at_last_scan"], row["effective_deadline_seconds"] is None,
                                integer(row["effective_deadline_seconds"] or 0), row["id"]))
    return {"last_successful_check": state["last_successful_check"], "history_watermark": state["history_watermark"],
            "baseline_only_accepting_ids": sorted(baseline_only), "review_leads": leads}


def preparation_opportunity(state, attempt, now):
    """Identify candidates for operator verification, never authority to activate."""
    last = state.get("last_successful_check")
    result = {"observed_at": last, "candidates": [], "unresolved": []}
    if not last or not attempt or attempt.get("started_at") != last or attempt.get("status") not in {
        "observed", "observed_with_directed_errors",
    }:
        return result | {"status": "unavailable"}
    age = now - timestamp(last)
    if not timedelta() <= age <= PILOT_OBSERVATION_AGE:
        return result | {"status": "stale"}
    undecided = set(state["undecided_ids"])
    voting = set(state["accepting_ids"])
    rows = {row["id"]: row for row in state["proposals"]}
    for proposal in sorted(undecided & voting):
        row = rows.get(proposal)
        # The monitor deliberately omits recognised code and out-of-scope rows.
        if row is None or row["decision"] != 1 or row["reward_status"] != 1:
            continue
        if row["action"] is None:
            result["unresolved"].append(proposal)
            continue
        family = PREPARED_FUNCTIONS.get(row["function"]) if row["action"] == "ExecuteNnsFunction" else None
        if row["action"] == "AddOrRemoveNodeProvider":
            family = "Administration"
        if family is None:
            continue
        deadline = integer(row["effective_deadline_seconds"] or 0)
        if not deadline or needs_executable_reply(row):
            result["unresolved"].append(proposal)
            continue
        if deadline > now.timestamp():
            result["candidates"].append({"id": proposal, "family": family, "deadline_seconds": deadline})
    result["candidates"].sort(key=lambda row: (row["deadline_seconds"], row["id"]))
    status = "candidates" if result["candidates"] else "unresolved" if result["unresolved"] else "none"
    return result | {"status": status}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--state", required=True, type=Path)
    parser.add_argument("--page-limit", type=int, choices=range(2, 25), default=8)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--quiet", action="store_true")
    mode.add_argument("--review-leads", action="store_true", help="list saved review leads without querying Governance")
    mode.add_argument("--preparation-opportunity", action="store_true",
                      help="check the saved scan for a possible attended preparation workload")
    parser.add_argument("--since", help="list leads changed after this ISO 8601 time")
    args = parser.parse_args()
    if args.since and not args.review_leads:
        parser.error("--since requires --review-leads")
    if args.review_leads or args.preparation_opportunity:
        try:
            since = timestamp(args.since) if args.since else None
            state = args.state.resolve()
            observation = json.loads(state.read_text()) if state.exists() else {}
            latest = observation.get("last_attempt")
            sidecar = attempt_path(state)
            if sidecar.exists():
                attempt = json.loads(sidecar.read_text())
                if latest is None or timestamp(attempt["started_at"]) > timestamp(latest["started_at"]):
                    latest = attempt
            if args.preparation_opportunity:
                print(json.dumps(preparation_opportunity(observation, latest, datetime.now(timezone.utc))))
                return 0
            if latest is not None and not observation:
                handoff = {"last_successful_check": None, "history_watermark": None,
                           "baseline_only_accepting_ids": [], "review_leads": []}
            else:
                handoff = review_leads(observation, since, REVIEW_ARCHIVE)
            print(json.dumps(handoff | {"last_attempt": latest}))
        except (OSError, ValueError, KeyError, TypeError) as error:
            print(f"Could not read the saved Governance observation. {error}", file=sys.stderr)
            return 1
        return 0
    try:
        return run(args.state, read_page, args.page_limit, args.quiet, read_proposal)
    except OBSERVATION_ERRORS as error:
        print(f"Governance observation incomplete. Previous state retained. {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
