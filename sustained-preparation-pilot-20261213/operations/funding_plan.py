"""Calculate a Reviewer pilot top-up from verified operator inputs, without transacting."""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path

from gate import divided_up, eligible_opportunity, moment, read, require

REVIEWER = "s34gv-3qaaa-aaaar-qcifa-cai"
PHASE_LIMIT_E8S = 75_000_000
QUOTE_MAX_AGE = 30 * 60


def plan(resource, opportunity, quote, wallet_e8s, spent_e8s, fee_e8s, now):
    eligible_opportunity(opportunity, now)
    gate = resource["targets"]["reviewer"]
    require(all(0 <= now - moment(stamp).timestamp() < 95
                for stamp in (resource["finishedAt"], gate["certifiedAt"]))
            and gate["canister"] == REVIEWER and gate["isCandidate"] is True and gate["reserved"] == 0,
            "The Reviewer resource observation is stale or incompatible")
    require(gate["liquid"] >= gate["protectedOperatingRollback"] > 0
            and gate["pilotRequired"] > gate["protectedOperatingRollback"],
            "The protected reserve or finite pilot gate is invalid")
    require(wallet_e8s >= 0 and 0 <= spent_e8s <= PHASE_LIMIT_E8S and fee_e8s > 0,
            "The wallet, expenditure record or ledger fee is invalid")
    remaining = PHASE_LIMIT_E8S - spent_e8s
    available = min(wallet_e8s, remaining)
    shortfall = max(0, gate["pilotRequired"] - gate["liquid"])
    result = {"target": REVIEWER, "module": gate["certifiedModule"], "shortfallCycles": shortfall,
              "remainingPhaseE8s": remaining, "availableE8s": available}
    if shortfall == 0:
        return result | {"status": "funded", "transferE8s": 0, "debitE8s": 0}

    rate = quote["xdrPermyriadPerIcp"]
    require(quote["certificateVerified"] is True and type(rate) is int and rate > 0
            and 0 <= now - moment(quote["sourceTimestamp"]).timestamp() < QUOTE_MAX_AGE,
            "A fresh certified CMC conversion quote is required")
    # An XDR purchases 10^12 cycles, so the permyriad ICP quote also gives cycles per e8s.
    minimum = divided_up(shortfall, rate)
    require(gate["projectedIdleCyclesPerDay"] > 0, "The projected idle requirement is invalid")
    preferred = divided_up(shortfall + gate["projectedIdleCyclesPerDay"], rate)
    result |= {"minimumDebitE8s": minimum + fee_e8s, "preferredDebitE8s": preferred + fee_e8s}
    if minimum + fee_e8s > available:
        return result | {"status": "insufficient", "unfundedDebitE8s": minimum + fee_e8s - available,
                         "transferE8s": 0, "debitE8s": 0}
    transfer = preferred if preferred + fee_e8s <= available else minimum
    return result | {"status": "quoted", "transferE8s": transfer, "debitE8s": transfer + fee_e8s,
                     "quotedCycles": transfer * rate, "quotedFeeE8s": fee_e8s}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--gate", type=Path, required=True)
    parser.add_argument("--opportunity", type=Path, required=True)
    parser.add_argument("--quote", type=Path, required=True, help="Fresh verified CMC quote")
    parser.add_argument("--wallet-e8s", type=int, required=True, help="Fresh codex_local default account balance")
    parser.add_argument("--spent-e8s", type=int, required=True, help="Cumulative phase debits including fees")
    parser.add_argument("--fee-e8s", type=int, required=True, help="Fresh ICP ledger fee")
    args = parser.parse_args()
    result = plan(read(args.gate), read(args.opportunity), read(args.quote),
                  args.wallet_e8s, args.spent_e8s, args.fee_e8s, datetime.now(timezone.utc).timestamp())
    print(json.dumps(result, indent=2))
    if result["status"] == "insufficient":
        parser.exit(1)
