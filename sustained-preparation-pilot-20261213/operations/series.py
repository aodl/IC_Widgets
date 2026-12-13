"""Derive exact chronological scan, preparation and revalidation observations."""
import json
from pathlib import Path
from statistics import median
import sys

root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(".local/pilot-sixth")
read=lambda name:json.loads((root/name).read_text())
initial=read("pre-activation-catalogue.json")
start=int(read("activation.json")["scheduler"]["pilot"]["deadlineNs"])-7200*10**9
rows=[json.loads(line) for line in (root/"catalogue.jsonl").read_text().splitlines()]
if (root/"certified-pause.json").exists():
    rows.append(read("certified-pause.json"))
previous={r["proposal"]:r for r in initial["entries"]}
known_scans={initial["discovery"]["observedAtNs"]}
scans=[]
changes=[]
voting={}
age_samples={}
for row in rows:
    scan=row["discovery"]
    anchor=scan["observedAtNs"]
    if anchor and anchor not in known_scans:
        scans.append({**scan,"observedInCatalogueAt":row["checkedAt"],
                      "secondsFromActivation":(int(anchor)-start)/1e9})
        known_scans.add(anchor)
    for entry in row["entries"]:
        key=entry["proposal"]
        old=previous.get(key,{})
        kind=None
        if entry["result"] and entry["result"] != old.get("result"):
            if not old.get("result"):
                kind="initial-preparation"
            elif entry["registry"] == old.get("registry"):
                kind="new-revision-at-same-pin"
            else:
                kind="new-pin-revision"
        elif entry["result"] and entry["revalidatedAt"] and entry["revalidatedAt"] != old.get("revalidatedAt"):
            kind="unchanged-pin-revalidation"
        if kind:
            at=entry["revalidatedAt"] if kind=="unchanged-pin-revalidation" else entry["preparedAt"]
            changes.append(dict(kind=kind, proposal=key, revision=entry["result"], registry=entry["registry"],
                                previousRegistry=old.get("registry"), previousRevision=old.get("result"),
                                reportedAtNs=at, secondsFromActivation=(int(at)-start)/1e9,
                                observedInCatalogueAt=row["checkedAt"]))
        if entry["votingObservationAtNs"]:
            if row["scheduler"]["enabled"] and int(entry["votingObservationAtNs"]) >= start:
                age_samples.setdefault(key,[]).append(entry["votingObservationAgeSeconds"])
            voting.setdefault(key,{}).setdefault(entry["votingObservationAtNs"],entry["votingObservationAgeSeconds"])
        previous[key]=entry
print(json.dumps({"scans":scans,"resultEvents":changes,"votingRefresh":{
    key:{"distinctSamples":len(times),"lastObservationNs":next(reversed(times)),
         "activeAgeSamples":len(age_samples.get(key,[])),
         "medianAgeAtAttendedSampleSeconds":median(age_samples[key]) if key in age_samples else None,
         "maximumAgeAtAttendedSampleSeconds":max(age_samples[key]) if key in age_samples else None}
    for key,times in voting.items()},"latestEntries":list(previous.values())},indent=2))
