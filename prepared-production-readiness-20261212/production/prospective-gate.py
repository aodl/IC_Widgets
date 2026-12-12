import hashlib
import json
import sys
from pathlib import Path

sample_path, candidate, rollback = map(Path, sys.argv[1:])
sample = json.loads(sample_path.read_text())
entry = sample["targets"]["reviewer"]
current = "869b1b3da8d79959850c91e0dbfbf31052204645f074348f5100487cfda48cca"
assert entry["certifiedModule"] == current
assert hashlib.sha256(rollback.with_suffix(".wasm.gz").read_bytes()).hexdigest() == current
assert entry["signingNodes"] == 34 and entry["reserved"] == 0
growth = max(0, candidate.stat().st_size - rollback.stat().st_size)
tariff = sample["tariff"]
def ceil(value, divisor):
    return (value + divisor - 1)//divisor
extra_idle = ceil(growth*tariff["storageCyclesPerGiBSecond"]*34*86_400, tariff["referenceNodes"]*(1<<30))
idle = entry["projectedIdleCyclesPerDay"]+extra_idle
freeze = ceil(int(entry["settings"]["freezing_threshold"].replace("_",""))*idle,86_400)
prepay = entry["installationPrepayment"]
protected = prepay+freeze+21*idle+entry["floor"]
install = protected+prepay
pilot = protected+500_000_000_000+925_000_000_000+100_000_000_000+ceil(idle,12)
liquid=entry["liquid"]
result=dict(
    sampledAt=sample["finishedAt"], canister=entry["canister"], subnet=entry["subnet"], signingNodes=34,
    certifiedPredecessor=current, controllerSet=entry["certifiedControllers"], registry=entry["registry"],
    currentLiquidCycles=liquid, managementReservedCycles=entry["reserved"], stableBytes=entry["stableBytes"],
    candidateRawBytes=candidate.stat().st_size, rollbackRawBytes=rollback.stat().st_size,
    additionalCandidateRawGrowthBytes=growth, unchangedModuleGrowthAllowanceBytes=entry["moduleGrowthAllowanceBytes"],
    stableGrowthRemainingBytes=entry["stableGrowthRemainingBytes"], projectedIdleCyclesPerDay=idle,
    freezingReserveCycles=freeze, fourteenAdditionalIdleDaysCycles=14*idle, sevenDayPracticalBufferCycles=7*idle,
    floorCycles=entry["floor"], fullCandidatePrepaymentCycles=prepay, fullExactRollbackPrepaymentCycles=prepay,
    installGateCycles=install, installMarginCycles=liquid-install, currentInstallShortfallCycles=max(0,install-liquid),
    protectedPostInstallCycles=protected, pilotAccountingAllowanceCycles=500_000_000_000,
    temporaryForegroundProvisionCycles=925_000_000_000, separateForegroundContingencyCycles=100_000_000_000,
    projectedPilotIdleCycles=ceil(idle,12), pilotGateCycles=pilot,
    hypotheticalPilotShortfallAtZeroInstallationDebit=max(0,pilot-liquid),
    hypotheticalPilotShortfallAtMaximumInstallationPrepayment=max(0,pilot-liquid+prepay),
)
print(json.dumps(result,indent=2))
