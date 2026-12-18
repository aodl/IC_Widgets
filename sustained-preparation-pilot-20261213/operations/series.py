"""Derive exact chronological scan, preparation and revalidation observations."""
import json
from pathlib import Path
from statistics import median
import sys

root=Path(sys.argv[1]) if len(sys.argv)>1 else Path(".local/pilot-sixth")
read=lambda name:json.loads((root/name).read_text())
activation=read("activation.json")
initial=read("pre-activation-catalogue.json") if (root/"pre-activation-catalogue.json").exists() else activation
start=int(activation["scheduler"]["pilot"]["deadlineNs"])-7200*10**9
rows=[json.loads(line) for line in (root/"catalogue.jsonl").read_text().splitlines()]
if (root/"certified-pause.json").exists():
    rows.append(read("certified-pause.json"))
previous={r["proposal"]:r for r in initial["entries"]}
known=previous.copy()
known_scans={initial["discovery"]["observedAtNs"]}
scans=[]
changes=[]
departures=[]
voting={}
active_voting={}
age_samples={}
for row in rows:
    scan=row["discovery"]
    anchor=scan["observedAtNs"]
    if anchor and anchor not in known_scans:
        scans.append({**scan,"observedInCatalogueAt":row["checkedAt"],
                      "secondsFromActivation":(int(anchor)-start)/1e9})
        known_scans.add(anchor)
    current={entry["proposal"]:entry for entry in row["entries"]}
    for key, old in previous.items():
        if key not in current:
            departures.append({"proposal":key,"lastDecision":old["decision"],"lastReward":old["reward"],
                               "lastVotingObservationNs":old["votingObservationAtNs"],
                               "observedInCatalogueAt":row["checkedAt"]})
    for key, entry in current.items():
        old=known.get(key,{})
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
                active_voting.setdefault(key,set()).add(entry["votingObservationAtNs"])
                age_samples.setdefault(key,[]).append(entry["votingObservationAgeSeconds"])
            voting.setdefault(key,{}).setdefault(entry["votingObservationAtNs"],entry["votingObservationAgeSeconds"])
    known.update(current)
    previous=current
print(json.dumps({"scans":scans,"resultEvents":changes,"catalogueDepartures":departures,"votingRefresh":{
    key:{"distinctSamples":len(times),"lastObservationNs":next(reversed(times)),
         "distinctActiveWindowObservations":len(active_voting.get(key,())),
         "activeAgeSamples":len(age_samples.get(key,[])),
         "medianAgeAtAttendedSampleSeconds":median(age_samples[key]) if key in age_samples else None,
         "maximumAgeAtAttendedSampleSeconds":max(age_samples[key]) if key in age_samples else None}
    for key,times in voting.items()},"latestEntries":list(previous.values())},indent=2))
