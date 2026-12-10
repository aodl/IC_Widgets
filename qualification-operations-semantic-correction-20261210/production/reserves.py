import json
import re
import sys
from pathlib import Path

root, previous, manifest = map(Path, sys.argv[1:])
prior = json.loads(previous.read_text())
identities = json.loads(manifest.read_text())
placement = json.loads((root / 'placement.json').read_text())
tariff = prior['tariff']
def ceil(a, b):
    return (a + b - 1) // b

targets = {}
for role in ('inspector', 'standalone'):
    status = dict(line.split(': ', 1) for line in (root / f'{role}-status.txt').read_text().splitlines() if ': ' in line)
    def number(key):
        return int(status[key].split()[0].replace('_', ''))
    old = prior['targets'][role]
    placed = placement['canisters'][role]
    pack = identities['packages'][role]
    installed = pack['deployed_predecessor']['gzip']['sha256']
    assert placed['certifiedModule'] == installed == old['installedGzipSha256'] == status['Module hash'][2:]
    assert sorted(status['Controllers'].split()) == placed['certifiedControllers'] == sorted(old['controllers'])
    assert status['Status'] == 'Running' and not number('Memory allocation') and not number('Compute allocation')
    nodes = placed['signingNodes']
    subnet = placed['subnet']
    record = (root / f'{subnet}.subnet.txt').read_text()
    assert record.count('membership:') == nodes and (nodes, subnet) == (old['signingNodes'], old['subnet'])
    assert 'SUBNET_TYPE_APPLICATION' in record and 'sev_enabled: true' not in record
    state = placement['metrics'][subnet]['stateBytes']
    assert state < 750 * 1024**3
    page = tariff['wasmPageBytes']
    raw_delta = pack['raw_wasm']['bytes'] - (root.parent / 'rollback' / f'{role}.wasm').stat().st_size
    growth = max(old['projectedModuleGrowthBytes'], ceil(max(raw_delta, 0), page) * page)
    growth_idle = ceil(growth * tariff['storageCyclesPerGiBSecond'] * nodes * 86400, tariff['referenceNodes'] * 1024**3)
    prepayment = ceil((tariff['maxInstallInstructionCycles'] + tariff['installUpdateBaseCycles']) * nodes, tariff['referenceNodes'])
    idle = number('Idle cycles burned per day')
    projected_idle = max(idle + growth_idle, old['projectedIdleCyclesPerDay'])
    freeze = ceil(projected_idle * number('Freezing threshold'), 86400)
    extra = projected_idle * tariff['additionalIdleDays']
    required = prepayment * 2 + freeze + extra + old['floorCycles']
    liquid = number('Balance')
    headroom = liquid - required
    buffer = 7 * projected_idle
    targets[role] = dict(**placed, installedGzipSha256=installed, status=status['Status'], subnetStateBytes=state,
        replica=re.search(r'replica_version_id: "(.*?)"', record).group(1), observedMemoryBytes=number('Memory Size'),
        rawWasmGrowthBytes=raw_delta, projectedModuleGrowthBytes=growth, growthIdleCyclesPerDay=growth_idle,
        liquidCycles=liquid, reservedCycles=number('Reserved'), observedIdleCyclesPerDay=idle, projectedIdleCyclesPerDay=projected_idle,
        fullCandidatePrepaymentCycles=prepayment, fullRollbackPrepaymentCycles=prepayment,
        freezingThresholdSeconds=number('Freezing threshold'), freezingReserveCycles=freeze, additional14DayReserveCycles=extra,
        floorCycles=old['floorCycles'], advanceStorageReservationCycles=0, requiredLiquidCycles=required,
        headroomCycles=headroom, shortfallCycles=max(-headroom, 0), sevenDayPracticalBufferCycles=buffer,
        shortfallWithPracticalBufferCycles=max(buffer-headroom, 0))
print(json.dumps(dict(statusStarted=(root / 'status-started.txt').read_text().strip(),
    statusFinished=(root / 'status-finished.txt').read_text().strip(), tariff=tariff, targets=targets), indent=2))
