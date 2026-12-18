"""One attended window. The watchdog owns a separate stop path."""
import argparse
import fcntl
import json
import math
import os
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
import re
import signal
import subprocess
import time
from types import SimpleNamespace

from prepared_pilot_reserves import ReserveMonitor, live_reserve_sample
from liquidity import WorkingCapitalMonitor, TIMER_WORKING_CAPITAL
from gate import ACCOUNTED_ALLOWANCE as ALLOWANCE, PILOT_DURATION_SECONDS as DURATION, moment

ROOT = Path(os.environ.get("ATTENDED_RUN_DIR", ".local/pilot-sixth"))
REVIEWER = "s34gv-3qaaa-aaaar-qcifa-cai"
ENV = dict(os.environ, DFX_IDENTITY="codex_local", DFX_WARNING="-mainnet_plaintext_identity")
DFX = ["dfx", "canister", "call", "--network", "ic"]
METHOD = [*DFX, "--candid", "canisters/reviewer/prepared-results.did", REVIEWER]
MANAGEMENT = [*DFX, "--candid", "../ic/rs/types/management_canister_types/tests/ic.did",
              "aaaaa-aa", "canister_status", f'(record {{ canister_id = principal "{REVIEWER}" }})', "--output", "json"]
PUBLIC = ["node", ".local/pilot-third/observe.mjs", "https://icp-api.io", REVIEWER]
ACTIVITY = [*DFX, "--candid", "canisters/reviewer/reviewer.did", REVIEWER,
            "subnet_activity", "(vec {}, null)", "--output", "json"]
STREAM_LIMIT = 55
OPPORTUNITY_MAX_AGE = 15 * 60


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


def independently_read(report, results, active_start_ns, now):
    if report.get("identicalCertifiedBytes") is not True or report.get("independentReaders", 0) < 2:
        return False
    started = moment(report["startedAt"]).timestamp()
    finished = moment(report["finishedAt"]).timestamp()
    return active_start_ns / 1e9 <= started <= finished <= now and any(
        report.get("proposal") == entry["proposal"] and report.get("revision") == entry["result"]
        and report.get("originalRegistry") == entry.get("registry") for entry in results
    )


def read(path):
    return json.loads(path.read_text())


def atomic(path, data):
    tmp = path.with_name(path.name + f".{os.getpid()}.tmp")
    with tmp.open("w") as file:
        json.dump(data, file, indent=2)
        file.write("\n")
        file.flush()
        os.fsync(file.fileno())
    tmp.replace(path)


def record(name, value):
    with (ROOT / name).open("a") as f:
        f.write(json.dumps(value, separators=(",", ":")) + "\n")
        f.flush()
        os.fsync(f.fileno())


def fetch(args, timeout=17):
    return json.loads(subprocess.check_output(args, timeout=timeout, text=True, env=ENV))


def observed(timeout=17):
    row = fetch(PUBLIC, timeout)
    if row["trust"] != "IC root" or row["reviewer"] != REVIEWER:
        raise ValueError("unexpected certified identity or trust")
    stamp = datetime.fromisoformat(row["checkedAt"].replace("Z", "+00:00")).timestamp()
    if abs(time.time() - stamp) > 22:
        raise ValueError("stale certified observation")
    return row


def policy_key(row):
    s = row["scheduler"]
    p = s["pilot"]
    return s["enabled"], p["deadlineNs"], p["accountedCycles"], s["lastSettledAtNs"]


def stop_reason(heartbeat, now):
    if (isinstance(heartbeat, bool) or not isinstance(heartbeat, (int, float))
        or not math.isfinite(heartbeat) or not 0 <= now - heartbeat <= STREAM_LIMIT):
        return "attended authenticated/certified stream lost"
    return None


def confirm_pause(transport, reason, finish=True):
    """Check certified pause after the mutation. A pre-activation reply cannot close an ambiguous dispatch."""
    transport.log("stop", reason)
    for _ in range(8):
        try:
            row = transport.observe()
            if not row["scheduler"]["enabled"] and (finish or transport.owned_window(row)):
                transport.certified(row)
                return row
        except Exception as error:
            transport.log("pause-read-failure", str(error))
        try:
            transport.pause()
        except Exception as error:
            transport.log("pause-dispatch-failure", str(error))
        finish = finish or transport.activation_known()
        transport.sleep(3)
    raise RuntimeError("pause has not been established with an IC certificate")


def pause_observation():
    row = observed()
    activation = ROOT/"activation.json"
    if activation.exists():
        owned_deadline = read(activation)["scheduler"]["pilot"]["deadlineNs"]
        if row["scheduler"]["pilot"]["deadlineNs"] != owned_deadline:
            raise ValueError("certified pause observation belongs to a different window")
    return row


def live_transport():
    def pause():
        raw = subprocess.run([*METHOD, "set_prepared_schedule", "(false)"], timeout=24,
                             capture_output=True, text=True, env=ENV)
        record("stop.jsonl", {"at": time.time(), "returncode": raw.returncode, "reply": raw.stdout, "err": raw.stderr})
    return SimpleNamespace(observe=pause_observation, pause=pause, sleep=time.sleep,
        certified=lambda row: atomic(ROOT/"certified-pause.json", row),
        log=lambda event, detail: record("stop.jsonl", {"at": time.time(), "event": event, "detail": detail}),
        activation_known=lambda: (ROOT/"activation.json").exists() or (ROOT/"dispatch-settled.json").exists(),
        owned_window=lambda row: row["scheduler"]["pilot"]["deadlineNs"] != read(ROOT/"activation-intent.json")["oldDeadline"])


def stop(reason):
    with (ROOT/"stop.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if (ROOT/"certified-pause.json").exists():
            return read(ROOT/"certified-pause.json")
        transport = live_transport()
        if not (ROOT/"stop-intent.json").exists():
            atomic(ROOT/"stop-intent.json", {"reason": reason, "at": time.time()})
        return confirm_pause(transport, reason, transport.activation_known())


def watchdog():
    end = time.monotonic() + DURATION + 300
    atomic(ROOT/"watchdog-ready.json", {"pid":os.getpid(), "at":time.time()})
    while time.monotonic() < end:
        if (ROOT/"certified-pause.json").exists():
            return
        atomic(ROOT/"watchdog-heartbeat.json", {"pid":os.getpid(), "at":time.time()})
        try:
            stamp = read(ROOT/"heartbeat.json")["at"]
        except (OSError, ValueError, KeyError, TypeError):
            stamp = None
        if reason := stop_reason(stamp, time.time()):
            try:
                stop(reason)
                return
            except Exception as error:
                record("watchdog.jsonl", {"at":time.time(), "error":str(error)})
        time.sleep(3)
    stop("bounded watchdog deadline elapsed")


def check_watchdog(watcher):
    if watcher.poll() is not None:
        raise RuntimeError("independent watchdog stopped")
    beat = read(ROOT/"watchdog-heartbeat.json")
    age = time.time() - beat["at"]
    if beat["pid"] != watcher.pid or not 0 <= age <= 12:
        raise RuntimeError("stale or invalid independent watchdog heartbeat")


class Attendance:
    def __init__(self, gate):
        self.gate = gate
        self.monitor = ReserveMonitor(135)
        self.working = WorkingCapitalMonitor(self.monitor)
        self.foreground = None
        self.foreground_started = None
        if gate["timerWorkingCapital"] != TIMER_WORKING_CAPITAL:
            raise ValueError("timer working capital gate changed")

    def assess(self, status, row, now):
        s = row["scheduler"]
        if int(s["dailyAllowanceCycles"]) != 960_000_000_000 or len(row["entries"]) > 8:
            raise ValueError("certified operating limit changed")
        sample = live_reserve_sample(self.gate, status, row, now)
        return self.evaluate(sample, s["enabled"], now)

    def evaluate(self, sample, enabled, now):
        if not enabled:
            # Position after pause is a separate settlement check. It never
            # closes a pending recovery against the active pilot commitments.
            if sample.management_reserved != 0 or sample.liquid < sample.protected:
                raise ValueError("paused resources are outside the protected reserve")
            return "paused", sample
        verdict = self.working.assess(sample, now, self.foreground_started)
        return verdict, sample

    def admits_foreground(self, verdict, requested, useful):
        return (not (ROOT/"stop-intent.json").exists() and verdict == "funded" and self.monitor.pending_until is None and
                self.foreground is None and self.foreground_started is None and requested and useful)

    def launch(self):
        with (ROOT/"foreground-activity.json").open("x") as out, (ROOT/"foreground-activity.log").open("x") as log:
            self.foreground_started = time.time()
            self.foreground = subprocess.Popen(ACTIVITY, stdout=out, stderr=log, env=ENV, start_new_session=True)
        record("foreground.jsonl", {"submittedAt":self.foreground_started, "method":"subnet_activity",
                                    "pid":self.foreground.pid})
        (ROOT/"foreground.request").unlink()

    def foreground_done(self, verdict):
        if self.foreground is not None and self.foreground.poll() is None and time.time() - self.foreground_started > 135:
            raise ValueError("tracked foreground update did not settle within 135 seconds")
        if self.foreground is not None and self.foreground.poll() is not None:
            record("foreground.jsonl", {"completedAt":time.time(), "returncode":self.foreground.returncode})
            self.foreground = None
        if self.foreground is None and verdict == "funded":
            self.foreground_started = None


def aligned(gate, observation_deadline):
    """Bracket accounting changes so a stale reservation is not paired with another batch."""
    def timed(read_source):
        started = time.monotonic()
        remaining = observation_deadline - started
        if remaining <= 0:
            raise ValueError("accounting observation exceeded the supervision window")
        value = read_source(min(17, remaining))
        if time.monotonic() > observation_deadline:
            raise ValueError("accounting observation exceeded the supervision window")
        return value, time.monotonic() - started

    before, before_seconds = timed(observed)
    for attempt in range(1, 4):
        status, management_seconds = timed(lambda timeout: fetch(MANAGEMENT, timeout))
        at = time.time()
        preliminary = live_reserve_sample(gate, status, before, at)
        if preliminary.management_reserved or preliminary.liquid < preliminary.protected:
            record("hard-reserve-rejections.jsonl", {"at":at, "catalogueAt":before["checkedAt"],
                                                       "cycles":asdict(preliminary)})
            raise ValueError("hard reserve failure during an accounting observation")
        after, after_seconds = timed(observed)
        before_key = policy_key(before)
        after_key = policy_key(after)
        if before_key == after_key:
            return status, after, at
        # An unpaired sample grants no credit. The verified closing observation
        # can also bracket the next management read, which has not started yet.
        fields = ("enabled", "deadlineNs", "accountedCycles", "lastSettledAtNs")
        record("alignment-rejections.jsonl", {
            "attempt": attempt, "managementAt": at,
            "beforeAt": before["checkedAt"], "afterAt": after["checkedAt"],
            "before": dict(zip(fields, before_key)),
            "after": dict(zip(fields, after_key)),
            "liquid": status["cycles"], "reserved": status["reserved_cycles"],
            "elapsedSeconds": {"before": before_seconds, "management": management_seconds, "after": after_seconds},
            "reusedOpeningObservation": attempt > 1,
        })
        live_reserve_sample(gate, status, after, at)
        before, before_seconds = after, after_seconds
    raise ValueError("could not align authenticated management and certified pilot accounting")


def attend(gate, baseline, watcher):
    op = Attendance(gate)
    # The last authenticated pre-dispatch sample covered the complete gate.
    # Use its pre-dispatch observation time without treating later held
    # balances as replenished timer working capital.
    op.monitor.last_fully_funded_at = gate["fundedAt"]
    op.working.provisioned = True
    scans = {}
    ready = False
    active_start_ns = gate["pilotDeadlineNs"] - DURATION * 10**9
    active_start = active_start_ns / 1e9
    heartbeat_at = read(ROOT/"heartbeat.json")["at"]
    while True:
        if (ROOT/"certified-pause.json").exists():
            return
        check_watchdog(watcher)
        tick = time.monotonic()
        # Leave the watchdog one polling interval to initiate its independent stop.
        status, row, at = aligned(gate, tick + STREAM_LIMIT - 3 - (time.time() - heartbeat_at))
        verdict, sample = op.assess(status, row, at)
        service = row["scheduler"]
        record("catalogue.jsonl", row)
        record("resources.jsonl", {"at": at, "status":status,
                                     "catalogueAt":row["checkedAt"], "verdict":verdict,
                                     "cycles":asdict(sample), "pendingUntil":op.monitor.pending_until, "timerPendingUntil":op.working.timer_until})
        if verdict == "paused":
            atomic(ROOT/"certified-pause.json", row)
            return
        if verdict not in ("funded", "await-foreground-settlement", "timer-working-capital-in-use"):
            stop(verdict)
            return
        heartbeat_at = time.time()
        atomic(ROOT/"heartbeat.json", {"at":heartbeat_at, "verdict":verdict})
        op.foreground_done(verdict)
        scan = row["discovery"]["observedAtNs"]
        if scan and scan != baseline and scan not in scans:
            scans[scan] = row["discovery"]
            if len(scans) == 1:
                atomic(ROOT/"first-discovery.json", row)
        entries = current_entries(row, active_start_ns)
        results = current_results(entries)
        if not ready and results:
            ready = True
            atomic(ROOT/"first-result.json", row)
            atomic(ROOT/"first-result-assessment.json", {
                "proposal": results[0]["proposal"], "revision": results[0]["result"],
                "registry": results[0].get("registry"),
                "preparedDuringWindow": int(results[0]["preparedAt"]) >= active_start_ns,
            })
        check_watchdog(watcher)
        requested = (ROOT/"foreground.request").exists()
        proof = ROOT/"useful-result.json"
        useful = requested and proof.exists() and independently_read(read(proof), results, active_start_ns, time.time())
        if op.admits_foreground(verdict, requested, useful):
            op.launch()
        if time.time() >= gate["pilotDeadlineNs"] / 1e9 + 12:
            stop("automatic deadline has elapsed")
            return
        if not ready and time.time()-active_start > 300:
            recent = list(scans.values())[-3:]
            failed = [e for e in entries if "failed" in e["analysis"].lower()]
            if len(recent) >= 2 and not entries and all(not d["complete"] for d in recent):
                stop("repeated incomplete scans supplied no preparation candidates")
                return
            if len(recent) >= 3 and not entries and all(d["complete"] for d in recent):
                stop("three complete scans found no eligible proposal")
                return
            if len(recent) >= 2 and entries and len(failed) == len(entries):
                stop("all admitted proposals repeatedly failed to prepare")
                return
        time.sleep(max(1, (4 if op.working.timer_until is not None or not ready else 12)
                       - (time.monotonic()-tick)))


def supervise(gate, baseline, watcher):
    try:
        attend(gate, baseline, watcher)
    except BaseException as error:
        stop(str(error))
        raise


def run(gate_path, opportunity_path):
    intent = ROOT/"activation-intent.json"
    if intent.exists():
        raise RuntimeError("this run directory already has an activation intent")
    source = read(gate_path)
    gate = source["targets"]["reviewer"]
    stamp = datetime.fromisoformat(source["finishedAt"].replace("Z", "+00:00")).timestamp()
    if not 0 <= time.time()-stamp < 95 or not gate["isCandidate"] or gate["pilotMargin"] < 0:
        raise RuntimeError("activation did not pass the fresh resource gate")
    opportunity = read(opportunity_path)
    eligible_opportunity(opportunity, time.time())
    pre = observed()
    collector = read(ROOT/"pre-pilot-collector.json")["Ok"]
    if pre["scheduler"]["enabled"] or collector["enabled"] or collector["in_flight"]:
        raise RuntimeError("preparation or the legacy collector is active")
    fresh = fetch(MANAGEMENT)
    gate["fundedAt"] = time.time()
    if (bytes(fresh["module_hash"][0]).hex() != gate["certifiedModule"]
        or fresh["settings"] != gate["settings"] or fresh["status"] != {"running":None}
        or int(fresh["cycles"].replace("_","")) < gate["pilotRequired"]
        or int(fresh["reserved_cycles"].replace("_","")) != 0
        or int(fresh["idle_cycles_burned_per_day"].replace("_","")) > gate["projectedIdleCyclesPerDay"]
        or int(fresh["memory_metrics"]["stable_memory_size"].replace("_","")) != gate["stableBytes"]):
        raise RuntimeError("last authenticated activation sample did not pass")
    old = pre["scheduler"]["pilot"]["deadlineNs"]
    launched = time.time()
    eligible_opportunity(opportunity, launched)
    with intent.open("x") as f:
        json.dump({"at":launched, "oldDeadline":old}, f)
    atomic(ROOT/"pre-activation-opportunity.json", opportunity)
    atomic(ROOT/"pre-activation-catalogue.json", pre)
    atomic(ROOT/"heartbeat.json", {"at":launched, "verdict":"dispatching"})
    with (ROOT/"watchdog.log").open("x") as log:
        watchdog_process = subprocess.Popen([os.sys.executable, __file__, "watchdog"], env=os.environ,
                                            start_new_session=True, stdin=subprocess.DEVNULL, stdout=log, stderr=log)
    for _ in range(20):
        if ((ROOT/"watchdog-ready.json").exists() and (ROOT/"watchdog-heartbeat.json").exists()
            and read(ROOT/"watchdog-ready.json")["pid"] == watchdog_process.pid):
            break
        if watchdog_process.poll() is not None:
            raise RuntimeError("independent watchdog did not start")
        time.sleep(0.25)
    else:
        raise RuntimeError("independent watchdog readiness could not be established")
    try:
        check_watchdog(watchdog_process)
        with (ROOT/"activation-call.log").open("x") as log:
            reply = subprocess.run([*METHOD,"start_prepared_pilot",f"({DURATION} : nat64, {ALLOWANCE} : nat)"],
                                   env=ENV, timeout=20, stdout=log, stderr=subprocess.STDOUT)
        atomic(ROOT/"dispatch-settled.json", {"returncode":reply.returncode})
        for _ in range(3):
            row=observed()
            policy=row["scheduler"]["pilot"]
            if policy["deadlineNs"] != old and int(policy["allowanceCycles"]) == ALLOWANCE:
                if not 0 <= int(policy["deadlineNs"])/1e9 - DURATION - launched <= 35:
                    raise ValueError("certified deadline did not match this activation")
                atomic(ROOT/"activation.json",row)
                gate.update(pilotDeadlineNs=int(policy["deadlineNs"]), pilotAllowance=ALLOWANCE)
                supervise(gate, pre["discovery"]["observedAtNs"], watchdog_process)
                return
            time.sleep(2)
        raise RuntimeError("the authorised activation was not established")
    except BaseException as error:
        stop(str(error))
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["run", "watchdog", "standby"])
    parser.add_argument("--gate", type=Path, help="Fresh authenticated and certified activation gate")
    parser.add_argument("--opportunity", type=Path, help="Fresh native Governance preparation opportunity")
    args = parser.parse_args()
    if (args.mode == "run") != (args.gate is not None) or (args.mode == "run") != (args.opportunity is not None):
        parser.error("Supply --gate and --opportunity exactly when launching a pilot")
    if args.mode == "standby":
        transport = live_transport()
        row = observed()
        if row["scheduler"]["enabled"]:
            raise SystemExit("production must already be paused for the standby check")
        assert not row["scheduler"]["enabled"]
    elif args.mode == "watchdog":
        watchdog()
    else:
        signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(InterruptedError("operator termination")))
        run(args.gate, args.opportunity)
