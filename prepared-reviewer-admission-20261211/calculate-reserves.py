"""Read only. Calculate the Reviewer installation and protected pilot gates."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent
gate = root / "evidence/fresh-production-gate.json"
installed = json.loads(gate.read_text())["targets"]["reviewer"]
previous = root / "predecessor"
candidate = root / "candidate"
new_growth = max(0, (candidate / "reviewer.wasm").stat().st_size - (previous / "reviewer.wasm").stat().st_size)
growth_left = installed["moduleGrowthRemainingBytes"]
assert installed["isCandidate"] and installed["reserved"] == 0
assert new_growth <= growth_left

GIB = 1 << 30
DAY = 86_400
def ceil_div(numerator, denominator):
    return (numerator + denominator - 1) // denominator

nodes = installed["signingNodes"]
assert nodes == 34
tariff = json.loads(gate.read_text())["tariff"]
previous_daily = installed["projectedIdleCyclesPerDay"]
additional_daily = ceil_div(new_growth * tariff["storageCyclesPerGiBSecond"] * DAY * nodes,
                            GIB * tariff["referenceNodes"])
# Keep the full previous growth allowance, even after applying the new growth.
idle_day = previous_daily + additional_daily
freeze = ceil_div(int(installed["settings"]["freezing_threshold"].replace("_", "")) * idle_day, DAY)
prepay = installed["fullPrepayment"]
rollback_and_operating = prepay + freeze + 14 * idle_day + 7 * idle_day + installed["floor"]
installation_gate = rollback_and_operating + prepay
liquid = installed["liquid"]

# Certified prior production two-call quote. Half upper-bounds the fixed charge
# per call, since both quotes used the same tariff and paid for their payloads.
quote = 220_228_534_766
max_request_charge = ceil_div((1 << 21) * 1000 * nodes, tariff["referenceNodes"])
foreground_bound = 8 * (ceil_div(quote, 2) + max_request_charge)
foreground_rounded = 925_000_000_000
assert foreground_bound <= foreground_rounded

idle_two_hours = ceil_div(idle_day, 12)
pilot_allowance = 500_000_000_000
contingency = 100_000_000_000
pilot_increments = pilot_allowance + contingency + idle_two_hours + foreground_rounded
post_install_gate = rollback_and_operating + pilot_increments

print(json.dumps({
    "snapshot": str(gate.name),
    "installedLiquidCycles": liquid,
    "installedReservedCycles": installed["reserved"],
    "signingNodes": nodes,
    "currentStableAllocationBytes": installed["stableBytes"],
    "candidateAdditionalRawModuleBytes": new_growth,
    "remainingStableGrowthAllowanceBytes": installed["stableGrowthRemainingBytes"],
    "previousRemainingModuleGrowthAllowanceBytes": growth_left,
    "projectedIdleCyclesPerDay": idle_day,
    "freezingReserveCycles": freeze,
    "additional14IdleDaysCycles": 14 * idle_day,
    "additional7DayPracticalBufferCycles": 7 * idle_day,
    "operatingFloorCycles": installed["floor"],
    "candidateInstallPrepaymentCycles": prepay,
    "exactRollbackPrepaymentCycles": prepay,
    "candidateBufferedInstallGateCycles": installation_gate,
    "candidateInstallShortfallCycles": max(0, installation_gate - liquid),
    "protectedPostInstallRollbackAndOperatingCycles": rollback_and_operating,
    "pilotAccountedAllowanceCycles": pilot_allowance,
    "pilotTwoHourIdleCycles": idle_two_hours,
    "separateForegroundContingencyCycles": contingency,
    "foregroundWorstCaseCrossSubnetBatchBoundCycles": foreground_bound,
    "foregroundTemporaryPrepaymentPlanningReserveCycles": foreground_rounded,
    "pilotFullPostInstallLiquidGateCycles": post_install_gate,
    "pilotFundingIfInstallationDebitsZeroCycles": max(0, post_install_gate - liquid),
    "pilotFundingAfterFullCandidatePrepaymentIfStillDebitedCycles": max(0, post_install_gate - (liquid - prepay)),
}, indent=2))
