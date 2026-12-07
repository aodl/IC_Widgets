import gzip
import hashlib
import json
import sys
from pathlib import Path

sample, packages, rollback, production, review_checkpoint = map(Path, sys.argv[1:])
placement = json.loads((sample / 'placement.json').read_text())
reference = json.loads((production / 'placement.json').read_text())
checkpoint = json.loads(review_checkpoint.read_text())
current_state = (sample / 'collection_status.candid').read_text()
registry_state = (sample / 'registry_status.candid').read_text()
assert 'enabled = false' in current_state and 'in_flight = null' in current_state and 'last_observation = 24' in current_state
assert 'ingested_through = 4_270' in registry_state and 'bootstrap_target = opt (65_958' in registry_state
assert 'allocated_pages = 2_689' in current_state


def ceil(num, denom):
    return (num + denom - 1) // denom


def fields(path):
    return dict(line.split(': ', 1) for line in path.read_text().splitlines() if ': ' in line)


def identity(path):
    compressed = path.read_bytes()
    raw = gzip.decompress(compressed)
    assert raw.startswith(b'\0asm')
    return {'gzipSha256': hashlib.sha256(compressed).hexdigest(), 'gzipBytes': len(compressed),
            'wasmSha256': hashlib.sha256(raw).hexdigest(), 'wasmBytes': len(raw)}


settings = ('Memory allocation', 'Compute allocation', 'Freezing threshold', 'Reserved cycles limit',
            'Wasm memory limit', 'Wasm memory threshold', 'Log visibility')
replica = 'eb8309488f14e1415ff6567bd706d514a5167b94'
page = 65536
reference_nodes = 13
application_max_install_instructions = 300_000_000_000
install_update_base_cycles = 5_000_000
storage_cycles_per_gib_second = 317_500
cold_growth = (513 - 129) * page
already_recorded_growth = checkpoint['observedGrowthBytes']
assert already_recorded_growth == 8 * 1024**2
# The earlier policy allowed 16 MiB for cold initialization. Keep this as a
# conservative residual allowance. The 8 MiB observed in production is already
# in Memory Size, so do not add it again or count the whole cold delta twice.
residual = max(0, cold_growth - already_recorded_growth)
assert residual == 16 * 1024**2

targets = {}
for role in ('reviewer', 'inspector', 'standalone'):
    status = fields(sample / (role + '.txt'))
    prior = fields(production / (role + '.txt'))
    now = placement['canisters'][role]
    before = reference['canisters'][role]
    assert status['Status'] == 'Running'
    assert all(now[key] == before[key] for key in ('canister', 'subnet', 'signingNodes', 'certifiedControllers'))
    assert sorted(status['Controllers'].split()) == now['certifiedControllers']
    assert all(status[key] == prior[key] for key in settings)
    old = identity(rollback / (role + '.wasm.gz'))
    new = identity(packages / (role + '.wasm.gz'))
    assert old['gzipSha256'] == status['Module hash'].removeprefix('0x') == now['certifiedModule']
    subnet = (sample / (now['subnet'] + '.subnet.txt')).read_text()
    nodes = now['signingNodes']
    state = placement['metrics'][now['subnet']]['stateBytes']
    assert nodes in (13, 34) and subnet.count('membership:') == nodes
    assert replica in subnet and 'SUBNET_TYPE_APPLICATION' in subnet and 'sev_enabled: true' not in subnet
    assert state < 750 * 1024**3
    number = lambda key: int(status[key].split()[0].replace('_', ''))
    prepayment = ceil((application_max_install_instructions + install_update_base_cycles) * nodes, reference_nodes)
    module_growth = ceil(max(0, new['wasmBytes'] - old['wasmBytes']), page) * page
    stable_growth = residual if role == 'reviewer' else 0
    incremental = ceil((module_growth + stable_growth) * storage_cycles_per_gib_second * nodes * 86_400, reference_nodes * 1024**3)
    daily = number('Idle cycles burned per day') + incremental
    freezing = ceil(daily * number('Freezing threshold'), 86_400)
    idle = 14 * daily
    floor = 50_000_000_000 if role == 'reviewer' else 0
    total = 2 * prepayment + floor + freezing + idle
    liquid = number('Balance')
    shortage = max(0, total - liquid)
    # Three more days at projected idle burn is a practical cushion separate
    # from the policy gate. A positive headroom does not require funds.
    buffer = 3 * daily
    targets[role] = {
        'canister': now['canister'], 'certifiedSubnet': now['subnet'], 'certifiedSigningNodes': nodes,
        'certifiedSubnetStateBytes': state, 'replicaRevision': replica, 'candidate': new, 'exactPredecessorAndRollback': old,
        'controllerSetAndSettingsMatch': True, 'settings': {k: status[k] for k in settings},
        'observedMemoryBytes': number('Memory Size'), 'roundedModuleGrowthAllowanceBytes': module_growth,
        'residualColdStableAllowanceBytes': stable_growth, 'advanceStorageReservationCycles': 0,
        'liquidCycles': liquid, 'reservedCycles': number('Reserved'),
        'fullCandidateInstallPrepaymentCycles': prepayment, 'fullRollbackPrepaymentCycles': prepayment,
        'observedIdleCyclesPerDay': number('Idle cycles burned per day'), 'projectedIdleCyclesPerDay': daily,
        'incrementalIdleCyclesPerDay': incremental, 'freezingReserveCycles': freezing, 'additional14DayIdleReserveCycles': idle,
        'liquidFloorCycles': floor, 'requiredLiquidCycles': total, 'policyHeadroomCycles': liquid - total,
        'minimumAdditionalCycles': shortage, 'practicalCushionBeyondPolicyCycles': buffer,
        'practicalAdditionalCyclesIfShort': shortage + buffer if shortage else 0,
    }

print(json.dumps({'sampleStarted': (sample / 'sampled-at').read_text().strip(), 'sampleFinished': (sample / 'finished-at').read_text().strip(),
    'applicationSubnetTariffAtReferenceSize': {'referenceNodes': reference_nodes,
        'maxInstallInstructionCycles': application_max_install_instructions, 'installUpdateBaseCycles': install_update_base_cycles,
        'storageCyclesPerGiBSecond': storage_cycles_per_gib_second, 'additionalIdleDays': 14, 'wasmPageBytes': page},
    'coldReviewerAllocationObservationBytes': cold_growth, 'alreadyObservedProductionAllocationIncludedBytes': already_recorded_growth,
    'reviewerCheckpoint': {'collectorEnabled': False, 'leaseInFlight': False, 'lastObservation': 24, 'registryIngestedThrough': 4270,
        'bootstrapTarget': 65958, 'lastVerifiedInventoryManifest': checkpoint['observationManifestId'], 'inventoryReadRepeated': False},
    'allTargetsPass': all(target['policyHeadroomCycles'] >= 0 for target in targets.values()), 'targets': targets}, indent=2))
