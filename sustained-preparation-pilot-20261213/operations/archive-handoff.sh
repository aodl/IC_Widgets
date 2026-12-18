#!/bin/bash
set -euo pipefail
umask 077
run=$1
cd "$2"
branch=codex/governance-development-monitor
test "$(git branch --show-current)" = "$branch"
exec 8>>.local/governance-monitor/review.lock
exec 9>>.local/governance-monitor/state.json.lock
flock -w 20 8
flock -w 20 9
git fetch origin "$branch"
test -z "$(git status --porcelain)"
git merge-base --is-ancestor "origin/$branch" HEAD
export HANDOFF_RUN="$run"
python3 - <<'PY'
from decimal import Decimal
import json
import os
from pathlib import Path
import re
from shutil import copyfile

run = Path(os.environ["HANDOFF_RUN"])
assert re.fullmatch(r"evaluation-[a-z0-9_]+", run.name)
archive = Path("docs/preparation-evaluations") / run.name
archive.mkdir(parents=True, exist_ok=True)
report_file = run / "report.json"
funding_file = run / "funding-result.json"
diagnostic = run / "diagnostic.json"
assert report_file.exists() or funding_file.exists() or diagnostic.exists()
if funding_file.exists() and not (archive / "funding-result.json").exists():
    receipt = json.loads(funding_file.read_text())
    ledger = Path("docs/operating-expenditure-20261217.md")
    text = ledger.read_text()
    previous = re.findall(r"^\| [^|]+ \| \d+ \| [\d,]+ \| \d+\.\d{8} ICP \| (\d+\.\d{8}) ICP \|$", text, re.M)
    total = Decimal(receipt["spentE8s"]).scaleb(-8)
    debit = Decimal(receipt["debitE8s"]).scaleb(-8)
    assert previous and Decimal(previous[-1]) == total - debit
    end = re.search(r"\n\n\*\*Remaining allowance is [^\n]+", text)
    assert end
    row = f'\n| Reviewer finite preparation window | {receipt["block"]} | {receipt["cyclesCredited"]:,} | {debit:.8f} ICP | {total:.8f} ICP |'
    summary = f"\n\n**Remaining allowance is {Decimal('0.75') - total:.8f} ICP.** [Verified Reviewer funding](preparation-evaluations/{run.name}/funding-result.json)"
    ledger.write_text(text[:end.start()] + row + summary + text[end.end():])
    copyfile(funding_file, archive / "funding-result.json")
    copyfile(run / "ledger-block.json", archive / "ledger-block.json")
if report_file.exists():
    report = json.loads(report_file.read_text())
    series = json.loads((run / "series-final.json").read_text())
    for name in ("report.json", "series-final.json", "qualified-opportunity.json", "activation.json",
                 "certified-pause.json", "final-catalogue.json", "opening-gate.json", "funded-gate.json",
                 "closing-gate.json", "stop-intent.json", "catalogue.jsonl",
                 "resources.jsonl", "alignment-rejections.jsonl", "first-result-assessment.json",
                 "useful-result.json", "foreground-activity.json"):
        source = run / name
        if source.exists() and source.stat().st_size:
            assert source.stat().st_size <= 20 * 1024 * 1024
            copyfile(source, archive / name)
    follow = []
    scans = sum(item["complete"] for item in series["scans"])
    if scans < 3 or not (run / "useful-result.json").exists():
        follow.append("The useful-result or repeated-maintenance evidence is incomplete. Review the stop record before another qualification decision.")
    if report["newJobDeadlines"] or report["newOtherSourceRejects"] or any(report["newCallDeadlinesByMethod"].values()):
        follow.append("Review the measured source failures before proposing any acquisition change.")
    if not follow:
        follow.append("Compare maintenance costs and freshness against the qualified envelope before proposing another operating window.")
    text = ("# Finite production preparation window\n\n"
            f'Activated {report["activatedAt"]}. Certified pause at {report["certifiedPausedAt"]}. '
            f'{scans} complete certified discovery scans were observed. '
            f'The settled window used {report["settledGrossCycleDecrease"]:,} cycles including overhead. '
            "The reporter keeps temporary commitments and accounted usage separate.\n\n"
            + "\n".join("- " + point for point in follow)
            + "\n\n[Measurements](report.json) · [Observation series](series-final.json)\n")
    (archive / "README.md").write_text(text)
    assessment = follow[0]
elif diagnostic.exists():
    result = json.loads(diagnostic.read_text())
    copyfile(diagnostic, archive / "diagnostic.json")
    copyfile(run / "certified-pause.json", archive / "certified-pause.json")
    assessment = result["assessment"]
    (archive / "README.md").write_text("# Interrupted finite preparation window\n\n" + assessment + "\n")
if report_file.exists() or diagnostic.exists():
    guide = Path("docs/GOVERNANCE_DEVELOPMENT.md")
    current = guide.read_text()
    link = f"preparation-evaluations/{run.name}/README.md"
    if link not in current:
        guide.write_text(current + f"\n**Finite preparation evaluation:** {assessment} [Window results]({link})\n")
PY
archive="docs/preparation-evaluations/$(basename "$run")"
git add -- "$archive" docs/operating-expenditure-20261217.md docs/GOVERNANCE_DEVELOPMENT.md
git diff --cached --check
if ! git diff --cached --quiet; then
  git commit -m "Record the finite Reviewer preparation evaluation"
fi
git push origin "HEAD:refs/heads/$branch"
if test -f "$run/funding-result.json"; then touch "$run/funding-published"; fi
