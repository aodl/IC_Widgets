"""Calculate the separately scoped Inspector wording-upgrade gate."""
import hashlib
import json
import sys
from pathlib import Path

sample, status_path, candidate, predecessor, prior_gate = map(Path, sys.argv[1:])
gate = json.loads(sample.read_text())
status = json.loads(status_path.read_text())
baseline = json.loads(prior_gate.read_text())["targets"]["inspector"]
current = gate["targets"]["inspector"]
tariff = gate["tariff"]

def ceil(numerator, denominator):
    return (numerator + denominator - 1) // denominator

predecessor_digest = hashlib.sha256(predecessor.with_suffix(".wasm.gz").read_bytes()).hexdigest()
assert predecessor_digest == current["certifiedModule"] == baseline["candidateGzip"]["sha256"]
assert current["reserved"] == 0 and current["stableBytes"] == 0
assert current["signingNodes"] == baseline["signingNodes"] == 13
raw_growth = max(0, candidate.stat().st_size - predecessor.stat().st_size)
page = tariff["pageBytes"]
growth_allowance = max(baseline["moduleGrowthAllowanceBytes"], ceil(raw_growth, page)*page)
growth_idle = ceil(growth_allowance * tariff["storageCyclesPerGiBSecond"] * 86_400, 1 << 30)
observed_idle = int(status["idle_cycles_burned_per_day"].replace("_", ""))
projected_idle = max(baseline["projectedIdleCyclesPerDay"], observed_idle + growth_idle)
freezing_duration = int(current["settings"]["freezing_threshold"].replace("_", ""))
freezing = ceil(freezing_duration * projected_idle, 86_400)
floor = baseline["floorCycles"]
prepayment = tariff["installInstructions"] + tariff["executionBaseFee"]
operating_gate = prepayment + freezing + 21*projected_idle + floor
install_gate = operating_gate + prepayment
liquid = current["liquid"]
print(json.dumps(dict(
    sampledAt=gate["finishedAt"], subnet=current["subnet"], signingNodes=13,
    certifiedModule=predecessor_digest, installedLiquidCycles=liquid,
    installedReservedCycles=current["reserved"], installedStableBytes=current["stableBytes"],
    candidateRawGrowthBytes=raw_growth, moduleGrowthAllowanceBytes=growth_allowance,
    observedIdleCyclesPerDay=observed_idle, projectedIdleCyclesPerDay=projected_idle,
    freezingReserveCycles=freezing, additional14IdleDaysCycles=14*projected_idle,
    additional7DayPracticalBufferCycles=7*projected_idle, floorCycles=floor,
    candidateFullInstallPrepaymentCycles=prepayment, exactRollbackFullPrepaymentCycles=prepayment,
    installGateCycles=install_gate, installMarginCycles=liquid-install_gate,
    installFundingShortfallCycles=max(0,install_gate-liquid),
    protectedPostInstallCycles=operating_gate,
), indent=2))
