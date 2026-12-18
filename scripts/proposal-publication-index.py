#!/usr/bin/env python3
"""Refresh the proposal-review README from the saved native Governance observation."""

import argparse
from datetime import datetime, timedelta, timezone
import fcntl
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = Path("docs/proposal-reviews")
BRANCH = "codex/governance-development-monitor"
START = "<!-- publication-queue -->"
END = "<!-- /publication-queue -->"
DASHBOARD = "https://dashboard.internetcomputer.org/proposal/"
DECISIONS = {1: "Open", 2: "Rejected", 3: "Adopted", 4: "Executed", 5: "Failed"}
FRESHNESS = timedelta(hours=8)
REVISION = re.compile(r"\d{4}-\d{2}-\d{2}(?:-[a-z0-9]+)?")
CLOSED = {2: "Ready to settle", 3: "Settled", 4: "Ineligible"}


def read(path):
    return json.loads(path.read_text())


def stamp(value):
    return datetime.fromisoformat(value).astimezone(timezone.utc)


def at(seconds):
    return datetime.fromtimestamp(int(seconds), timezone.utc) if seconds and int(seconds) else None


def date(value):
    return value.strftime("%Y-%m-%d %H:%M:%S") if value else "Unavailable"


def safe(value):
    # Subjects come from Governance and must render as text in a Markdown cell.
    return re.sub(r"([\\`*_[\]{}<>|])", r"\\\1", " ".join(value.split()))


def published(meta):
    return " · ".join(f"[{kind}]({target})" for kind, target in meta.items())


def review_files(archive):
    files = {}
    for path in archive.glob("*/*/review.md"):
        id, revision = path.relative_to(archive).parts[:2]
        if id.isdecimal() and REVISION.fullmatch(revision) and not path.is_symlink():
            files.setdefault(id, []).append(path)
    return files


def item(archive, id, meta, revisions, row):
    publication = meta.get("published", {})
    edited = meta.get("revision")
    selected = None
    topic = meta.get("subject", f"Proposal {id}")
    if edited:
        selected = next((path for path in revisions if path.parent.name == edited), None)
        if selected is None:
            raise ValueError(f"Preferred draft is missing for proposal {id}")
    elif revisions:
        selected = max(revisions)
    if not selected:
        return (topic, meta.get("reviewDate", "Unavailable"), "See publication links", "Published review",
                publication, meta.get("concerns"))
    digest = (row or {}).get("payload_sha256")
    folder = selected.parent
    handoff = folder / "handoff.json"
    evidence = folder / "governance-evidence.json"
    binding = (read(handoff)["lead"].get("payload_sha256") if handoff.exists() else
               read(evidence).get("executable_payload_sha256") if evidence.exists() else None) or meta.get("executable")
    ready = "Ready for human consideration" if meta.get("ready") else "Incomplete draft"
    if digest and binding and digest != binding:
        matching = [path for path in revisions if (path.parent / "handoff.json").exists()
                    and read(path.parent / "handoff.json")["lead"].get("payload_sha256") == digest]
        if matching:
            selected = max(matching)
            folder = selected.parent
        ready = "Incomplete draft" if matching else "Earlier executable reviewed. Refresh required"
    browser = folder / "browser.json"
    if "subject" not in meta and browser.exists():
        found = (read(browser).get("discovered") or "").splitlines()[0:1]
        label = f"#{id} · "
        if found and found[0].startswith(label):
            topic = found[0][len(label):]
    copy = folder / "forum.md"
    if meta.get("forumCopy") and copy.is_file():
        selected = copy
    review = f"[Draft]({selected.relative_to(archive).as_posix()})"
    package = folder / "publication.md"
    if package.exists():
        review += f" · [Publication package]({package.relative_to(archive).as_posix()})"
    elif (folder / "evidence-and-ux.md").exists():
        review += f" · [Evidence and UX]({(folder / 'evidence-and-ux.md').relative_to(archive).as_posix()})"
    review += f" · [Revisions]({id}/)"
    selected_handoff = folder / "handoff.json"
    concerns = meta.get("concerns") if selected.parent.name == edited else None
    if concerns is None and selected_handoff.exists():
        concerns = read(selected_handoff).get("concerns")
    return topic, folder.name[:10], review, ready, publication, concerns


def queue(archive, state, now, attempt):
    metadata = read(archive / "publication.json")
    revisions = review_files(archive)
    active = []
    remaining = []
    previous = state.get("last_successful_check")
    last = stamp(previous) if previous else None
    latest_failed = attempt.get("status") not in {"observed", "observed_with_directed_errors"}
    newer_failure = latest_failed and (not last or stamp(attempt["started_at"]) > last) if attempt else False
    retained = {str(row["id"]): row for row in state.get("proposals", [])}
    listed = set(state.get("accepting_ids", []) + state.get("undecided_ids", []))
    times = state.get("lifecycle_observed_at", {})
    for id in sorted(set(metadata) | set(revisions), key=int):
        meta = metadata.get(id, {})
        row = retained.get(id, {})
        subject, reviewed, review, ready, publication, concerns = item(archive, id, meta, revisions.get(id, []), row)
        observed_value = times.get(id) or (previous if int(id) in listed else None)
        observed = stamp(observed_value) if observed_value else None
        deadline = at(row.get("effective_deadline_seconds"))
        created = at(row.get("submitted_seconds"))
        reward = row.get("reward_status")
        decision = DECISIONS.get(row.get("decision"), "Unavailable")
        fresh_until = observed + FRESHNESS if observed else None
        omitted = int(id) in state.get("unverified_lifecycle_ids", [])
        accepts = bool(observed and not omitted and not newer_failure and observed <= now < fresh_until
                       and reward == 1 and deadline and now < deadline)
        if not observed:
            voting = "Unavailable"
        elif reward in CLOSED:
            voting = f"No at observation ({CLOSED[reward]})"
        elif reward != 1:
            voting = "Unavailable at observation"
        elif accepts:
            voting = f"Yes at observation. Recheck by {date(min(deadline, fresh_until))}"
        elif deadline and now >= deadline:
            voting = "Last observed accepting. Deadline passed. Closure unverified"
        else:
            voting = "Last observed accepting. Recheck required"
        concerns = " ".join((concerns or "See the draft and evidence for unverified findings.").split())
        if len(concerns) > 220:
            concerns = concerns[:220].rsplit(" ", 1)[0] + "…"
        concerns = safe(concerns)
        values = [
            f"[{id}]({DASHBOARD}{id}) · {safe(subject)}", date(created), date(deadline), decision,
            voting, date(observed), f"{reviewed} · {review}" if review else reviewed, ready, concerns,
            published(publication) or "No publication recorded",
        ]
        category = active if accepts and not publication else remaining
        category.append((deadline.timestamp() if deadline else float("inf"), int(id), "| " + " | ".join(values) + " |"))
    header = ("| Proposal | Created UTC | Effective deadline UTC | Governance decision | Accepting votes | Observed UTC | "
              "Review date and draft | Review readiness | Material concerns | Publication |\n" + "| --- " * 10 + "|")
    sections = [("### Actionable at the recorded observation", active),
                ("### Published, historical or awaiting a lifecycle check", remaining)]
    lines = [
        "Times are UTC. Voting eligibility is a native observation, and must be rechecked at the indicated time before relying on it. "
        "A passed deadline or executed decision does not confirm voting closure.",
        "Publication readiness describes the draft and does not recommend a vote.",
    ]
    if newer_failure:
        lines.append("The latest Governance check did not complete. The table retains the last successful observations.")
    for heading, entries in sections:
        lines += ["", heading, "", header, *(value for _, _, value in sorted(entries))] if entries else [
            "", heading, "", "None."]
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--state", type=Path, required=True)
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    archive = ROOT / ARCHIVE
    source = archive / "README.md"
    run = lambda *cmd: subprocess.check_output(cmd, cwd=ROOT, text=True, timeout=50).strip()
    with (args.state.parent / "review.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if args.publish:
            if run("git", "branch", "--show-current") != BRANCH or run("git", "diff", "--cached", "--name-only"):
                raise ValueError("The maintained archive branch must have a clear index")
        state = read(args.state)
        attempt = state.get("last_attempt", {})
        attempt_path = args.state.with_suffix(args.state.suffix + ".attempt")
        if attempt_path.exists():
            newer = read(attempt_path)
            if not attempt or stamp(newer["started_at"]) > stamp(attempt["started_at"]):
                attempt = newer
        original = source.read_text()
        head, rest = original.split(START, 1)
        tail = rest.split(END, 1)[1]
        content = f"{head}{START}\n\n{queue(archive, state, datetime.now(timezone.utc), attempt)}\n\n{END}{tail}"
        if content != original:
            source.write_text(content)
        if args.publish:
            name = str(ARCHIVE / "README.md")
            if run("git", "diff", "--name-only", "--", name):
                run("git", "add", "--", name)
                print(run("git", "commit", "-m", "Refresh the Governance publication queue", "--", name))
            outgoing = run("git", "diff", "--name-only", f"origin/{BRANCH}..HEAD")
            if outgoing and all(path.startswith(str(ARCHIVE) + "/") for path in outgoing.splitlines()):
                run("git", "push", "origin", f"HEAD:refs/heads/{BRANCH}")


if __name__ == "__main__":
    main()
