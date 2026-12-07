import gzip
import hashlib
import json
import sys
from pathlib import Path

sample, artifacts, live_predecessor = map(Path, sys.argv[1:4])
placements = json.loads((sample / 'placement.json').read_text())
preceding_placements = json.loads((live_predecessor / 'placement.json').read_text())

settings = ('Memory allocation', 'Compute allocation', 'Freezing threshold', 'Reserved cycles limit',
            'Wasm memory limit', 'Wasm memory threshold', 'Log visibility')
def status(path):
    return dict(line.split(': ', 1) for line in path.read_text().splitlines() if ': ' in line)

def number(value):
    return int(value.split()[0].replace('_', ''))

def ceil(upper, lower):
    return (upper + lower - 1) // lower

def identity(path):
    package = path.read_bytes()
    wasm = gzip.decompress(package)
    assert wasm.startswith(b'\x00asm')
    return {'gzipSha256': hashlib.sha256(package).hexdigest(), 'gzipBytes': len(package),
            'wasmSha256': hashlib.sha256(wasm).hexdigest(), 'wasmBytes': len(wasm)}

fixed_map = 'a27bf4fd1377aaa3130cead992fd1f5b3bb0e7cac51219a4043c4a2db50753da'
assert placements['canisters']['map']['certifiedModule'] == fixed_map
assert status(sample / 'map.txt')['Module hash'] == '0x' + fixed_map
targets = {}
for target in ('inspector', 'standalone'):
    installed = status(sample / f'{target}.txt')
    previously_installed = status(live_predecessor / f'{target}.txt')
    placed = placements['canisters'][target]
    previously_placed = preceding_placements['canisters'][target]
    for field in ('canister', 'subnet', 'signingNodes', 'certifiedControllers', 'certifiedModule'):
        assert placed[field] == previously_placed[field], (target, field)
    assert installed['Status'] == 'Running'
    assert sorted(installed['Controllers'].split()) == placed['certifiedControllers']
    assert all(installed[field] == previously_installed[field] for field in settings)
    predecessor = identity(artifacts / 'rollback' / f'{target}.wasm.gz')
    candidate = identity(artifacts / 'workflow' / f'{target}.wasm.gz')
    correction = identity(artifacts / 'correctness' / f'{target}.wasm.gz')
    assert '0x' + predecessor['gzipSha256'] == installed['Module hash']
    assert predecessor['gzipSha256'] == placed['certifiedModule']
    nodes = placed['signingNodes']
    subnet_state = placements['metrics'][placed['subnet']]['stateBytes']
    assert subnet_state < 750 * 1024**3
    subnet = (sample / (placed['subnet'] + '.subnet.txt')).read_text()
    assert subnet.count('membership:') == nodes
    assert 'eb8309488f14e1415ff6567bd706d514a5167b94' in subnet
    assert 'SUBNET_TYPE_APPLICATION' in subnet and 'sev_enabled: true' not in subnet
    prepay = ceil((300_000_000_000 + 5_000_000) * nodes, 13)
    growth = ceil(max(candidate['wasmBytes'], correction['wasmBytes'], predecessor['wasmBytes']) -
                  predecessor['wasmBytes'], 65536) * 65536
    reported_idle = number(installed['Idle cycles burned per day'])
    projected_idle = reported_idle + ceil(growth * 317_500 * nodes * 86400, 13 * 1024**3)
    freezing = ceil(projected_idle * number(installed['Freezing threshold']), 86400)
    extra_idle = 14 * projected_idle
    liquid = number(installed['Balance'])
    floor = 0  # Existing release policy for asset frontends.
    required = 2 * prepay + freezing + extra_idle + floor
    targets[target] = {
        'canister': placed['canister'], 'certifiedSubnet': placed['subnet'], 'nodes': nodes,
        'certifiedControllers': placed['certifiedControllers'], 'certifiedSubnetStateBytes': subnet_state,
        'settings': {field: installed[field] for field in settings},
        'observedInstalledMemoryBytes': number(installed['Memory Size']),
        'roundedModuleGrowthAllowanceBytes': growth, 'stableGrowthAllowanceBytes': 0,
        'advanceStorageReservationCycles': 0, 'liquidCycles': liquid, 'reservedCycles': number(installed['Reserved']),
        'reportedIdleCyclesPerDay': reported_idle, 'projectedIdleCyclesPerDay': projected_idle,
        'candidateInstallationPrepaymentCycles': prepay, 'exactPredecessorRollbackPrepaymentCycles': prepay,
        'freezingReserveCycles': freezing, 'additional14DayIdleReserveCycles': extra_idle, 'liquidFloorCycles': floor,
        'requiredLiquidCycles': required, 'headroomCycles': liquid - required,
        'mapOnlyCandidate': correction, 'preferredCandidate': candidate, 'installedPredecessorAndRollback': predecessor,
    }
print(json.dumps({'sampleStarted': (sample / 'sampled-at').read_text().strip(),
                  'sampleFinished': (sample / 'finished-at').read_text().strip(),
                  'mapInstalledAndRebuiltSha256': fixed_map, 'targets': targets}, indent=2))
