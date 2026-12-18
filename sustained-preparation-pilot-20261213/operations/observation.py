"""Interpret certified pilot observations without treating retained rows as fresh evidence."""

import re

from gate import moment, number


def current_entries(row, active_start_ns):
    """Select entries with accepting-votes facts observed during this window."""
    now = int(moment(row["checkedAt"]).timestamp())
    return [
        entry for entry in row["entries"]
        if entry["reward"] == 1 and int(entry.get("votingDeadline") or 0) > now
        and int(entry.get("votingObservationAtNs") or 0) >= active_start_ns
    ]


def current_results(entries):
    return [
        entry for entry in entries
        if re.fullmatch(r"[0-9a-f]{64}", entry.get("result") or "")
        and int(entry.get("preparedAt") or 0) > 0
    ]


def opening_settlement(rows, resources, start_ns, paused_at, candidates=()):
    """Find the first clean accounting sample after the opening cohort is ready."""
    scan = next((
        row for row in rows if row["scheduler"]["enabled"] and row["discovery"]["complete"]
        and number(row["discovery"].get("observedAtNs") or 0) >= start_ns
    ), None)
    if scan is None:
        return None
    scan_time = moment(scan["checkedAt"]).timestamp()
    cohort = {entry["proposal"] for entry in current_entries(scan, start_ns)}
    admitted = {entry["proposal"] for entry in scan["entries"]}
    cohort |= admitted & {str(candidate["id"]) for candidate in candidates if candidate["deadline_seconds"] > scan_time}
    if not cohort:
        return None
    bracketed = {
        row["catalogueAt"] for row in resources
        if row["verdict"] == "funded" and row.get("pendingUntil") is None and row.get("timerPendingUntil") is None
        and number(row["cycles"]["management_reserved"]) == 0 and number(row["cycles"]["verified_foreground_prepaid"]) == 0
    }
    scan_ns = number(scan["discovery"]["observedAtNs"])
    for row in rows:
        checked_at = moment(row["checkedAt"]).timestamp()
        policy = row["scheduler"]
        if not scan_time <= checked_at < paused_at or not policy["enabled"] or policy["state"] != "Scheduled":
            continue
        if row["checkedAt"] not in bracketed:
            continue
        ready = {entry["proposal"]: entry for entry in current_results(current_entries(row, start_ns))}
        if not cohort <= ready.keys():
            continue
        selected = [ready[proposal] for proposal in sorted(cohort, key=number)]
        work_end_ns = max(scan_ns, *(max(number(entry["preparedAt"]), number(entry["votingObservationAtNs"]))
                                    for entry in selected))
        if number(policy.get("lastSettledAtNs") or 0) >= work_end_ns:
            return row, selected
    return None
