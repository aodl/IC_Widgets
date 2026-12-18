"""Run one qualified production evaluation from the trusted Governance schedule."""

import argparse
from datetime import datetime, timezone
from decimal import Decimal
import fcntl
from hashlib import sha256
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time

from funding_plan import plan, REVIEWER
from gate import ACCOUNTED_ALLOWANCE, eligible_opportunity, moment, number, PILOT_DURATION_SECONDS, read, require
from preflight import write

OPS = Path(__file__).resolve().parent
CMC = "rkp4c-7iaaa-aaaaa-aaaca-cai"
LEDGER = "ryjl3-tyaaa-aaaaa-aaaba-cai"


def command(args, *, cwd=None, destination=None, timeout=35, env=None):
    if destination is None:
        return subprocess.check_output(args, cwd=cwd, env=env, text=True, timeout=timeout)
    with destination.open("x") as out:
        subprocess.run(args, cwd=cwd, env=env, stdout=out, text=True, check=True, timeout=timeout)


def cohort(report):
    return [item["id"] for item in report["candidates"]]


def durable(path, record):
    with path.open("x") as out:
        json.dump(record, out, indent=2)
        out.write("\n")
        out.flush()
        os.fsync(out.fileno())
    fd = os.open(path.parent, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def checkpoint(path, record):
    temporary = path.with_suffix(".next")
    temporary.unlink(missing_ok=True)
    durable(temporary, record)
    temporary.replace(path)
    fd = os.open(path.parent, os.O_RDONLY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def attempt(root, opportunity, operator):
    """Hold one lock through funding, supervision and evidence closeout."""
    try:
        eligible_opportunity(opportunity, time.time())
    except RuntimeError:
        opportunity = None
    root.mkdir(parents=True, exist_ok=True)
    with (root / "window.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return "running"

        previous = root / "current.json"
        record = read(previous) if previous.exists() else {}
        if record.get("state") == "funding" and (root / record["directory"] / "funding-result.json").exists():
            record |= {"state": "funded"}
            checkpoint(previous, record)
        funded = record.get("state") == "funded" and opportunity is not None
        if not funded and record.get("state") in {"funding", "funded", "dispatching", "settled", "complete"}:
            if record["state"] in {"funding", "funded"}:
                folder = root / record["directory"]
                if (folder / "funding-result.json").exists():
                    operator.archive(folder)
            if record["state"] in {"dispatching", "settled"}:
                folder = root / record["directory"]
                if (folder / "certified-pause.json").exists():
                    operator.settle(folder)
                    checkpoint(previous, record | {"state": "settled"})
                    operator.archive(folder)
                    checkpoint(previous, record | {"state": "complete"})
                    return "complete"
            return record["state"]
        if opportunity is None:
            return "idle"
        if not funded and record.get("cohort") == cohort(opportunity):
            return record["state"]

        if funded:
            folder = root / record["directory"]
            require((folder / "funding-result.json").exists(), "Confirmed Reviewer funding receipt is missing")
        else:
            folder = Path(tempfile.mkdtemp(prefix="evaluation-", dir=root))
            record = {"cohort": cohort(opportunity), "directory": folder.name, "observedAt": opportunity["observed_at"]}
            checkpoint(previous, record | {"state": "checking"})
        # Use a separate directory for a recovered attempt's fresh read-only evidence.
        checks = Path(tempfile.mkdtemp(prefix="checks-", dir=folder)) if funded else folder
        try:
            verified = operator.revalidate(opportunity, checks, "initial")
            if not verified["candidates"]:
                if not funded:
                    checkpoint(previous, record | {"state": "no-current-workload"})
                return "no-current-workload"
            operator.standby(checks)
            if checks != folder:
                (checks / "pre-pilot-collector.json").replace(folder / "pre-pilot-collector.json")
            if funded:
                operator.archive(folder)
                gate = operator.gate(checks, "funded")
                (checks / "funded-gate.json").replace(folder / "funded-gate.json")
                gate = folder / "funded-gate.json"
            else:
                gate = operator.gate(folder, "opening")
                quote = operator.funding_plan(gate, verified, folder)
                if quote["status"] == "insufficient":
                    checkpoint(previous, record | {"state": "insufficient", "unfundedDebitE8s": quote["unfundedDebitE8s"]})
                    return "insufficient"
                if quote["status"] == "quoted":
                    before_funding = operator.revalidate(verified, checks, "before-funding")
                    require(before_funding["candidates"], "Workload changed before funding")
                    # Fence the transfer before dfx can submit it. An ambiguous exit never reposts it.
                    checkpoint(previous, record | {"state": "funding"})
                    operator.fund(quote, gate, folder)
                    checkpoint(previous, record | {"state": "funded"})
                    operator.archive(folder)
                    gate = operator.gate(folder, "funded")
            final = operator.revalidate(verified, checks, "before-activation")
            eligible_opportunity(final, time.time())
            require(read(gate)["targets"]["reviewer"]["pilotMargin"] >= 0, "Complete pilot gate is unfunded")
            durable(folder / "qualified-opportunity.json", final)
            checkpoint(previous, record | {"state": "dispatching"})
            operator.supervise(folder, gate)
            operator.settle(folder)
            checkpoint(previous, record | {"state": "settled"})
            operator.archive(folder)
            checkpoint(previous, record | {"state": "complete"})
            return "complete"
        except Exception as error:
            state = read(previous)["state"]
            checkpoint(previous, record | {"state": "preflight-failed" if state == "checking" else state,
                                     "reason": str(error)[:450]})
            raise


class Production:
    def __init__(self, config, observation_state):
        self.config = config
        self.monitor_root = Path(config["monitor"])
        self.checkout = Path(config["reviewerCheckout"])
        self.state = read(observation_state)
        spec = importlib.util.spec_from_file_location(
            "governance_monitor", self.monitor_root / "scripts/governance-development-monitor.py")
        self.monitor = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.monitor)
        self.env = os.environ | {"DFX_IDENTITY": "codex_local", "DFX_WARNING": "-mainnet_plaintext_identity"}

    def call(self, *args, **kwargs):
        return command(args, cwd=self.checkout, env=self.env, **kwargs)

    def revalidate(self, opportunity, folder, stage):
        original = {row["id"]: row for row in self.state["proposals"]}
        candidates = []
        for candidate in opportunity["candidates"][:8]:
            raw = self.monitor.read_proposal(candidate["id"])
            if raw is None:
                continue
            row = self.monitor.project(raw, directed=True)
            expected = original[candidate["id"]]
            if any(row[key] != expected[key] for key in ("id", "action", "function", "payload_sha256")):
                continue
            family = ("Administration" if row["action"] == "AddOrRemoveNodeProvider"
                      else self.monitor.PREPARED_FUNCTIONS.get(row["function"]))
            if family != candidate["family"] or row["decision"] != 1 or row["reward_status"] != 1:
                continue
            if self.monitor.needs_executable_reply(row):
                continue
            deadline = number(row["effective_deadline_seconds"] or 0)
            if deadline <= time.time():
                continue
            # Structured provider actions have no ExecuteNnsFunction payload digest.
            executable = self.monitor.optional(raw["proposal"])["action"]
            identity = sha256(json.dumps(executable, sort_keys=True).encode()).hexdigest()
            if candidate.get("executable") not in (None, identity):
                continue
            candidates.append(candidate | {"deadline_seconds": deadline, "executable": identity})
        report = {"status": "candidates" if candidates else "none", "candidates": candidates,
                  "observed_at": datetime.now(timezone.utc).isoformat()}
        write(folder / (stage + "-opportunity.json"), report)
        return report

    def standby(self, folder):
        self.call("node", ".local/pilot-third/observe.mjs", "https://icp-api.io", REVIEWER,
                  destination=folder / "standby.json")
        scheduler = read(folder / "standby.json")
        require(scheduler["reviewer"] == REVIEWER and scheduler["trust"] == "IC root"
                and 0 <= time.time() - moment(scheduler["checkedAt"]).timestamp() < 22
                and scheduler["scheduler"]["enabled"] is False, "Certified preparation must be paused")
        service = scheduler["scheduler"]
        pilot = service["pilot"]
        require(pilot is None or time.time() >= number(pilot["deadlineNs"]) / 10**9 + 145,
                "Previous pilot is still within its bounded settlement interval")
        require(number(service["dailyAllowanceCycles"]) - number(service["dailyAccountedCycles"]) >= ACCOUNTED_ALLOWANCE,
                "The existing daily allowance cannot cover the finite window")
        self.collector(folder / "pre-pilot-collector.json")

    def collector(self, path):
        self.call("dfx", "canister", "call", "--network", "ic", "--output", "json", "--candid",
                  "canisters/reviewer/reviewer.did", REVIEWER, "collection_status", "()", destination=path)
        state = read(path)["Ok"]
        require(state["enabled"] is False and not state["in_flight"], "Legacy collector is active")

    def gate(self, folder, label):
        sample = folder / label
        release = self.config["release"]
        self.call("bash", self.config["sampler"], str(sample), "after", timeout=85)
        output = folder / (label + "-gate.json")
        self.call(sys.executable, str(OPS / "gate.py"), str(sample), release,
                  str(Path(release) / "reviewer-rollback.wasm.gz"), str(sample / "reviewed-settings.json"),
                  "--predecessor-resources", self.config["predecessorSettlement"], destination=output)
        return output

    def ledger_balance(self):
        text = self.call("dfx", "ledger", "balance", "--network", "ic").strip()
        match = re.fullmatch(r"(\d+(?:\.\d{1,8})?) ICP", text)
        require(match is not None, "Unexpected ICP balance format")
        return int(Decimal(match[1]) * 10**8)

    def phase_spending(self):
        # Read the public phase record from the synced trusted branch, never from an editorial draft.
        self.call("git", "-C", str(self.monitor_root), "fetch", "origin", "codex/governance-development-monitor")
        ledger = self.call("git", "-C", str(self.monitor_root), "show",
                           "origin/codex/governance-development-monitor:docs/operating-expenditure-20261217.md")
        rows = re.findall(r"^\| [^|]+ \| (\d+) \| [\d,]+ \| (\d+\.\d{8}) ICP \| (\d+\.\d{8}) ICP \|$", ledger, re.M)
        running = 0
        for _, debit, total in rows:
            running += int(Decimal(debit) * 10**8)
            require(running == int(Decimal(total) * 10**8), "Phase expenditure ledger is inconsistent")
        require(running >= 30_125_617 and len({block for block, _, _ in rows}) == len(rows),
                "Phase expenditure ledger is missing or stale")
        return running

    def funding_plan(self, gate, opportunity, folder):
        spent = self.phase_spending()
        balance = self.ledger_balance()
        fee = number(json.loads(self.call("dfx", "canister", "call", "--query", "--network", "ic", "--output",
                                         "json", LEDGER, "transfer_fee", "(record {})"))["transfer_fee"]["e8s"])
        require(fee == 10_000, "ICP ledger fee differs from the qualified top-up")
        verified_rate = json.loads(self.call("node", self.config["verifiedRate"]))
        result = plan(read(gate), opportunity, verified_rate, balance, spent, fee, time.time())
        result |= {"walletE8s": balance, "spentE8s": spent, "quote": verified_rate}
        durable(folder / "funding-plan.json", result)
        return result

    def fund(self, quote, gate, folder):
        now = time.time()
        require(0 <= now - moment(read(gate)["finishedAt"]).timestamp() < 95, "Funding gate expired")
        require(0 <= now - moment(quote["quote"]["sourceTimestamp"]).timestamp() < 1800, "Conversion quote expired")
        require(self.ledger_balance() == quote["walletE8s"], "Wallet changed after funding quotation")
        sender = self.call("dfx", "ledger", "account-id").strip()
        destination = self.call("dfx", "ledger", "account-id", "--of-principal", CMC,
                                "--subaccount-from-principal", REVIEWER).strip()
        require(all(re.fullmatch("[a-f0-9]{64}", item) for item in (sender, destination)), "Invalid ICP account")
        stamp = time.time_ns()
        intent = {"sender": sender, "destination": destination, "stamp": stamp, "plan": quote,
                  "target": REVIEWER, "memo": 0x50555054}
        require(0 <= time.time() - moment(read(gate)["finishedAt"]).timestamp() < 95, "Funding gate expired")
        durable(folder / "funding-intent.json", intent)
        log = folder / "funding.log"
        with log.open("x") as out:
            subprocess.run(["dfx", "ledger", "top-up", "--network", "ic", "--e8s", str(quote["transferE8s"]),
                            "--max-fee", "0.00010000", "--created-at-time", str(stamp), REVIEWER],
                           cwd=self.checkout, env=self.env, stdout=out, stderr=subprocess.STDOUT,
                           check=True, timeout=150)
        text = log.read_text()
        block = int(re.search(r"Transfer sent at block height (\d+)", text)[1])
        credited = int(re.search(r"topped up with (\d+) cycles", text)[1])
        self.call("dfx", "canister", "call", "--query", "--network", "ic", "--output", "json", "--candid",
                  self.config["ledgerCandid"], LEDGER, "query_blocks", f"(record {{start={block} : nat64; length=1 : nat64}})",
                  destination=folder / "ledger-block.json")
        reply = read(folder / "ledger-block.json")
        transaction, = [row["transaction"] for row in reply["blocks"]]
        transfer = transaction["operation"][0]["Transfer"]
        balance = self.ledger_balance()
        require(number(reply["first_block_index"]) == block and number(transaction["memo"]) == intent["memo"]
                and number(transaction["created_at_time"]["timestamp_nanos"]) == stamp
                and bytes(transfer["from"]).hex() == sender and bytes(transfer["to"]).hex() == destination
                and number(transfer["amount"]["e8s"]) == quote["transferE8s"]
                and number(transfer["fee"]["e8s"]) == quote["quotedFeeE8s"]
                and quote["walletE8s"] - balance == quote["debitE8s"] and credited > 0, "Funding receipt does not match")
        durable(folder / "funding-result.json", {"block": block, "cyclesCredited": credited,
                                               "debitE8s": quote["debitE8s"], "walletAfterE8s": balance,
                                               "spentE8s": quote["spentE8s"] + quote["debitE8s"]})

    def supervise(self, folder, gate):
        env = self.env | {"ATTENDED_RUN_DIR": str(folder), "PYTHONPATH": self.config["operatorImports"]}
        with (folder / "supervisor.log").open("x") as log:
            process = subprocess.Popen([sys.executable, str(OPS / "attend.py"), "run", "--gate", str(gate),
                                        "--opportunity", str(folder / "qualified-opportunity.json")],
                                       cwd=self.checkout, env=env, stdout=log, stderr=subprocess.STDOUT,
                                       start_new_session=True)
        verified = False
        end = time.monotonic() + PILOT_DURATION_SECONDS + 300
        while process.poll() is None and time.monotonic() < end:
            assessment = folder / "first-result-assessment.json"
            if not verified and assessment.exists():
                verified = True
                proposal = read(assessment)["proposal"]
                try:
                    proof = folder / "independent-read.tmp"
                    self.call("node", ".local/pilot-sixth/verify-ready.mjs", str(folder / "first-result.json"),
                              proposal, destination=proof)
                    evidence = read(proof)
                    target = read(assessment)
                    require(evidence["proposal"] == proposal and evidence["revision"] == target["revision"]
                            and evidence["originalRegistry"] == target["registry"]
                            and evidence["identicalCertifiedBytes"] is True and evidence["independentReaders"] >= 2,
                            "Independent published result does not match the current assessment")
                    proof.replace(folder / "useful-result.json")
                    (folder / "foreground.request").touch(exist_ok=False)
                except (OSError, ValueError, subprocess.SubprocessError) as error:
                    write(folder / "independent-read-failed.json", {"reason": str(error)[:400]})
            time.sleep(5)
        require((folder / "certified-pause.json").exists(), "Supervisor did not establish a certified pause")

    def settle(self, folder):
        if (folder / "report.json").exists() or (folder / "diagnostic.json").exists():
            return
        pause = read(folder / "certified-pause.json")
        activation = read(folder / "activation.json") if (folder / "activation.json").exists() else None
        deadline = pause["scheduler"]["pilot"]["deadlineNs"]
        require(pause["trust"] == "IC root" and pause["reviewer"] == REVIEWER and pause["scheduler"]["enabled"] is False
                and (activation is None or deadline == activation["scheduler"]["pilot"]["deadlineNs"]),
                "Settlement requires a certified pause aligned with the operating window")
        time.sleep(max(0, moment(pause["checkedAt"]).timestamp() + 145 - time.time()))
        settlement = Path(tempfile.mkdtemp(prefix="settlement-", dir=folder))
        for filename in ("activation.json", "certified-pause.json", "catalogue.jsonl", "resources.jsonl",
                         "stop-intent.json", "pre-activation-catalogue.json", "pre-activation-opportunity.json",
                         "foreground-activity.json"):
            if (folder / filename).exists():
                (settlement / filename).symlink_to(folder / filename)
        self.call("node", ".local/pilot-third/observe.mjs", "https://icp-api.io", REVIEWER,
                  destination=settlement / "final-catalogue.json")
        final = read(settlement / "final-catalogue.json")
        require(final["trust"] == "IC root" and final["reviewer"] == REVIEWER and final["scheduler"]["enabled"] is False
                and final["scheduler"]["pilot"]["deadlineNs"] == pause["scheduler"]["pilot"]["deadlineNs"],
                "The settled catalogue differs from the certified pause")
        self.collector(settlement / "final-collector.json")
        before = read(folder / "pre-pilot-collector.json")["Ok"]
        after = read(settlement / "final-collector.json")["Ok"]
        require({k: v for k, v in before.items() if k != "allocated_pages"}
                == {k: v for k, v in after.items() if k != "allocated_pages"}, "Collector state changed")
        gate = self.gate(settlement, "closing")
        require(read(gate)["targets"]["reviewer"]["margin"] >= 0, "Protected reserve is not covered after settlement")
        if activation is None or not (settlement / "resources.jsonl").exists():
            durable(folder / "diagnostic.json", {
                "pauseAt": pause["checkedAt"], "activationVerified": activation is not None,
                "protectedMargin": read(gate)["targets"]["reviewer"]["margin"],
                "assessment": "Certifiably paused and settled. The available evidence cannot establish operating costs.",
            })
            return
        self.call(sys.executable, str(OPS / "series.py"), str(settlement), destination=settlement / "series-final.json")
        opening = folder / "funded-gate.json" if (folder / "funded-gate.json").exists() else folder / "opening-gate.json"
        self.call(sys.executable, str(OPS / "report.py"), "--run-dir", str(settlement), "--opening-gate", str(opening),
                  "--closing-gate", str(gate), destination=settlement / "report.tmp")
        for name in ("final-catalogue.json", "final-collector.json", "closing-gate.json", "series-final.json"):
            (settlement / name).replace(folder / name)
        (settlement / "report.tmp").replace(folder / "report.json")

    def archive(self, folder):
        command(["bash", self.config["archive"], str(folder), str(self.monitor_root)], timeout=95, env=self.env)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["kick", "run"])
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--state", type=Path, required=True)
    args = parser.parse_args()
    config = read(args.config)
    root = Path(config["root"])
    if args.mode == "run":
        saved = root / "opportunity.json"
        outcome = attempt(root, read(saved) if saved.exists() else {}, Production(config, args.state))
        if outcome != "idle":
            print(outcome)
        return

    monitor = Path(config["monitor"])
    opportunity = json.loads(command([sys.executable, str(monitor / "scripts/governance-development-monitor.py"),
                                       "--state", str(args.state), "--preparation-opportunity"], cwd=monitor))
    marker = root / "current.json"
    record = read(marker) if marker.exists() else {}
    pending = root / record.get("directory", "none")
    recover = ((record.get("state") in {"dispatching", "settled"} and (pending / "certified-pause.json").exists())
               or (record.get("state") in {"funding", "funded"} and (pending / "funding-result.json").exists()
                   and not (pending / "funding-published").exists()))
    if not recover:
        if (opportunity["status"] != "candidates" or record.get("state") in
                {"funding", "dispatching", "settled", "complete"}
                or (record.get("state") != "funded" and record.get("cohort") == cohort(opportunity))):
            return
    root.mkdir(parents=True, exist_ok=True)
    with (root / "launch.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        with (root / "window.lock").open("a") as window:
            try:
                fcntl.flock(window, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                return
        write(root / "opportunity.json", opportunity)
        socket = root / ("run-" + str(time.time_ns()) + ".sock")
        # Use the qualified private tmux mechanism. The operator owns its own watchdog.
        shell = "umask 077; exec \"$@\" >> \"$WINDOW_LOG\" 2>&1"
        command(["bash", str(OPS / "detach.sh"), str(socket), "bash", "-c", shell, "handoff",
                 sys.executable, str(Path(__file__).resolve()), "run", "--config", str(args.config.resolve()),
                 "--state", str(args.state.resolve())], env=os.environ | {"WINDOW_LOG": str(root / "handoff.log")})


if __name__ == "__main__":
    main()
