"""Compute the prospective Reviewer-only gate from a certified production sample."""
import hashlib
import json
import sys
from pathlib import Path

gate = json.loads(Path(sys.argv[1]).read_text())
candidate, rollback = map(Path, sys.argv[2:])
sample = gate["targets"]["reviewer"]
assert sample["certifiedModule"] == "b653d8e9dd43737128547c9931c4c7a0b5cf49d35ecc848a1d8f369dd11be0a9"
assert sample["signingNodes"] == 34 and sample["reserved"] == 0
assert hashlib.sha256(rollback.with_suffix(".wasm.gz").read_bytes()).hexdigest() == sample["certifiedModule"]
tariff = gate["tariff"]

def ceil(n, d):
    return (n + d - 1) // d

raw_growth = max(0, candidate.stat().st_size - rollback.stat().st_size)
# Retain prior growth provisions and add the candidate's actual raw growth.
extra_daily = ceil(raw_growth * tariff["storageCyclesPerGiBSecond"] * 34 * 86400, tariff["referenceNodes"] * (1<<30))
idle = sample["projectedIdleCyclesPerDay"] + extra_daily
freezing_seconds = int(sample["settings"]["freezing_threshold"].replace("_", ""))
freeze = ceil(freezing_seconds * idle, 86400)
prepay = sample["installationPrepayment"]
protected = prepay + freeze + 21*idle + sample["floor"]
install = protected + prepay
pilot = protected + 500_000_000_000 + 925_000_000_000 + 100_000_000_000 + ceil(idle,12)
liquid = sample["liquid"]
report = dict(
    sampledAt=gate["finishedAt"], installedLiquidCycles=liquid,
    installedReservedCycles=sample["reserved"], installedStableBytes=sample["stableBytes"],
    candidateRawGrowthBytes=raw_growth, retainedStableGrowthBytes=sample["stableGrowthRemainingBytes"],
    projectedIdleCyclesPerDay=idle, freezingReserveCycles=freeze, additional14IdleDaysCycles=14*idle,
    additional7DayPracticalBufferCycles=7*idle, floorCycles=sample["floor"],
    candidateFullInstallPrepaymentCycles=prepay, exactRollbackFullPrepaymentCycles=prepay,
    installGateCycles=install, installMarginCycles=liquid-install, installFundingShortfallCycles=max(0,install-liquid),
    protectedPostInstallCycles=protected, pilotAccountedAllowanceCycles=500_000_000_000,
    pilotTwoHourIdleCycles=ceil(idle,12), temporaryForegroundProvisionCycles=925_000_000_000,
    separateForegroundContingencyCycles=100_000_000_000, pilotPostInstallGateCycles=pilot,
    subsequentPilotFundingIfInstallFullyRefundedCycles=max(0,pilot-liquid),
    subsequentPilotFundingIfFullInstallPrepaymentDebitedCycles=max(0,pilot-(liquid-prepay)),
)
print(json.dumps(report,indent=2))
