"""Summarize observations without counting temporary cycle commitments as spend."""
import argparse
from collections import Counter
from datetime import datetime, timezone
import json
from pathlib import Path
from statistics import median

from gate import PILOT_DURATION_SECONDS, moment
from observation import opening_settlement
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--run-dir", type=Path, required=True)
parser.add_argument("--opening-gate", type=Path, required=True)
parser.add_argument("--closing-gate", type=Path, required=True)
args = parser.parse_args()
root = args.run_dir
def read(path):
    return json.loads(path.read_text())
def seq(path):
    return [json.loads(line) for line in path.read_text().splitlines() if line]
def n(value):
    return int(str(value).replace("_",""))
def instant(stamp):
    return datetime.fromtimestamp(stamp, timezone.utc).isoformat(timespec="milliseconds")

activation=read(root/"activation.json")
pause=read(root/"certified-pause.json")
final=read(root/"final-catalogue.json")
opening=read(args.opening_gate)
closing=read(args.closing_gate)
op=opening["targets"]["reviewer"]
cl=closing["targets"]["reviewer"]
observations=seq(root/"resources.jsonl")
rows=seq(root/"catalogue.jsonl")
events=read(root/"series-final.json")
start_ns=n(activation["scheduler"]["pilot"]["deadlineNs"])-PILOT_DURATION_SECONDS*10**9
start=start_ns/1e9
paused=moment(pause["checkedAt"]).timestamp()
pre_activation=root/"pre-activation-catalogue.json"
prior=(read(pre_activation) if pre_activation.exists() else activation)["scheduler"]
opportunity=root/"pre-activation-opportunity.json"
candidates=read(opportunity)["candidates"] if opportunity.exists() else []
end=final["scheduler"]
before_methods=dict(prior["acquisition"]["call_deadlines_by_method"])
after_methods=dict(end["acquisition"]["call_deadlines_by_method"])
time_diffs=[b["at"]-a["at"] for a,b in zip(observations,observations[1:])]
steady=None
if settlement := opening_settlement(rows, observations, start_ns, paused, candidates):
    first_settlement, cohort = settlement
    open_at=moment(first_settlement["checkedAt"]).timestamp()
    service=first_settlement["scheduler"]
    steady={"from":first_settlement["checkedAt"],"secondsToPause":paused-open_at,
            "openingCohort":[{"proposal":entry["proposal"],"registry":entry["registry"],
                              "preparedDuringWindow":n(entry["preparedAt"]) >= start_ns} for entry in cohort],
            "jobDebitDeltaCycles":n(end["observedJobDebitCycles"])-n(service["observedJobDebitCycles"]),
            "sourceCallsDelta":n(end["sourceCalls"])-n(service["sourceCalls"]),
            "initialJobDebitCycles":n(service["observedJobDebitCycles"])-n(prior["observedJobDebitCycles"]),
            "laterResultEvents":Counter(event["kind"] for event in events["resultEvents"]
                                        if event["secondsFromActivation"] > open_at-start)}
usage=None
foreground_report=root/"foreground-activity.json"
if foreground_report.exists() and foreground_report.stat().st_size:
    reply=read(foreground_report)
    if "Ok" in reply:
        fg=reply["Ok"]
        u=fg["usage"]
        usage={"outcome":list(fg["outcome"]),"registry":fg["registry_version"],
               "seconds":(n(u["finished_at"])-n(u["started_at"]))/1e9,
               "physicalCalls":u["calls"],"peakBatchQuoteCycles":n(u["peak_batch_reservation"]),
               "observedRequestDebitCycles":n(u["balance_before"])-n(u["balance_after"]),
               "cache":u["cache"]}
    else:
        usage={"outcome":reply}
cycles=[row["cycles"] for row in observations]
stats={"activatedAt":instant(start),"certifiedPausedAt":pause["checkedAt"],"elapsedSeconds":paused-start,
       "stop":read(root/"stop-intent.json") if (root/"stop-intent.json").exists() else end["state"],
       "settledAt":closing["finishedAt"],"beforeCycles":op["liquid"],"settledCycles":cl["liquid"],
       "settledGrossCycleDecrease":op["liquid"]-cl["liquid"],
       "protectedFloor":cl["protectedOperatingRollback"],"protectedMargin":cl["margin"],
       "fullGateMargin":cl["pilotMargin"],"managementReserved":cl["reserved"],
       "stableBefore":op["stableBytes"],"stableAfter":cl["stableBytes"],
       "monitoredSamples":len(observations),"maximumSampleGapSeconds":max(time_diffs,default=0),
       "medianSampleGapSeconds":median(time_diffs) if time_diffs else 0,
       "minimumAttendedLiquid":min(row["liquid"] for row in cycles),
       "minimumObservedProtectedMargin":min(row["liquid"]-row["protected"] for row in cycles),
       "peakObservedGrossDrawdown":op["liquid"]-min(row["liquid"] for row in cycles),
       "verdictCounts":Counter(row["verdict"] for row in observations),
       "sourceBatchQuoteCycles":n(end["peakBatchPrepaymentCycles"]),
       "schedulerAccountedCycles":n(end["pilot"]["accountedCycles"]),
       "schedulerJobDebitCycles":n(end["observedJobDebitCycles"])-n(prior["observedJobDebitCycles"]),
       "startedJobCount":n(end["jobsStarted"])-n(prior["jobsStarted"]),
       "sourceCallCount":n(end["sourceCalls"])-n(prior["sourceCalls"]),
       "sourceReplyBytes":n(end["sourceReplyBytes"])-n(prior["sourceReplyBytes"]),
       "newJobDeadlines":n(end["acquisition"]["job_deadlines"])-n(prior["acquisition"]["job_deadlines"]),
       "newOtherSourceRejects":n(end["acquisition"]["other_source_rejects"])-n(prior["acquisition"]["other_source_rejects"]),
       "newForegroundYieldCount":n(end["acquisition"]["foreground_yields"])-n(prior["acquisition"]["foreground_yields"]),
       "newCallDeadlinesByMethod":{key:n(after_methods.get(key,0))-n(before_methods.get(key,0))
                                  for key in sorted(before_methods.keys()|after_methods.keys())},
       "counterBaseline":"pre-activation" if pre_activation.exists() else "activation",
       "steadyAfterOpeningWork":steady,"oneTrackedForeground":usage,
       "catalogueDepartures":events.get("catalogueDepartures"),"votingRefresh":events["votingRefresh"],
       "identitiesAndSettingsMatch":all(target[key]==closing["targets"][name][key]
           for name,target in opening["targets"].items() for key in ("certifiedModule","certifiedControllers","settings","subnet"))}
print(json.dumps(stats,indent=2))
