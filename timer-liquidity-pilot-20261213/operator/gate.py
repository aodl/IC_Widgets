import hashlib, json, sys
from liquidity import TIMER_WORKING_CAPITAL
from pathlib import Path

sample = Path(sys.argv[1])
repo=Path("../IC_Widgets_Pilot_Production_Evidence")
base=repo/"prepared-production-readiness-20261212"
previous_packet=repo/"prepared-eligible-admission-20261212"
def read(path): return json.loads(path.read_text())
def num(value): return int(str(value).replace("_",""))
def ceil(n, d): return (n+d-1)//d

manifest=read(base/"manifest.json")
policy=read(previous_packet/"production/management-and-placement.json")
reference=read(Path(".local/pilot-production/eligibility-with-copy-final/placement.json"))
placement=read(sample/"placement.json")
registry=read(sample/"subnet-record-pins.json")
tariff=policy["tariff"]
modules={"reviewer":manifest["packages"],"inspector":read(previous_packet/"manifest.json")["inspectorCompanion"]}
for role,pair in modules.items():
    for action in ("candidate","predecessor"):
        for encoding in ("gzip","raw"):
            asset=pair[action][encoding]
            data=((base if role=="reviewer" else previous_packet)/asset["path"]).read_bytes()
            assert len(data)==asset["bytes"] and hashlib.sha256(data).hexdigest()==asset["sha256"], (role,action,encoding)
targets={}
for role in ("reviewer","inspector","nexus"):
    row=placement["canisters"][role]
    old=reference["canisters"][role]
    for key in ("canister","subnet","signingNodes","certifiedControllers"):
        assert row[key]==old[key], (role,key)
    status=read(sample/f"{role}.json")
    assert status["status"] == {"running":None}
    settings=status["settings"]
    established=policy["targets"].get(role,read(Path(".local/pilot-production/eligibility-with-copy-final/gate.json"))["targets"][role])
    assert settings==established["settings"] and sorted(settings["controllers"])==row["certifiedControllers"], role
    assert bytes(status["module_hash"][0]).hex()==row["certifiedModule"], role
    nodes=row["signingNodes"]
    subnet=row["subnet"]
    record=(sample/f"{subnet}.subnet.txt").read_text()
    assert record.count("membership:")==nodes and "SUBNET_TYPE_APPLICATION" in record and "sev_enabled: true" not in record
    assert placement["metrics"][subnet]["stateBytes"]<tariff["stateReservationThresholdBytes"], role
    reserved=num(status["reserved_cycles"])
    assert reserved==0
    stable=num(status["memory_metrics"]["stable_memory_size"])
    liquid=num(status["cycles"])
    entry=dict(**row,settings=settings,liquid=liquid,stableBytes=stable,reserved=reserved,registry=registry[subnet])
    if role=="nexus":
        assert row["certifiedModule"]==old["certifiedModule"]
        entry.update(isCandidate=False,required=established["required"],margin=liquid-established["required"])
        targets[role]=entry
        continue
    if role=="inspector":
        assert row["certifiedModule"]==modules[role]["candidate"]["gzip"]["sha256"]
    pair=modules[role]
    current=row["certifiedModule"]
    previous=pair["predecessor"]["gzip"]["sha256"]
    candidate=pair["candidate"]["gzip"]["sha256"]
    assert current in (previous,candidate), role
    asset_growth=max(0,pair["candidate"]["raw"]["bytes"]-pair["predecessor"]["raw"]["bytes"])
    if role=="reviewer":
        qualify=read(previous_packet/"production/eligibility-reserve.json")
        cap=policy["targets"][role]["stableBytes"]+qualify["retainedStableGrowthBytes"]
        assert policy["targets"][role]["stableBytes"]<=stable<=cap
        stable_growth=cap-stable
        module_growth=164_550+250+106_355+asset_growth
        floor=qualify["floorCycles"]
        idle_baseline=qualify["projectedIdleCyclesPerDay"]
    else:
        qualify=read(previous_packet/"production/inspector-reserve.json")
        assert stable==0
        stable_growth=0
        module_growth=max(qualify["moduleGrowthAllowanceBytes"],ceil(asset_growth,tariff["pageBytes"])*tariff["pageBytes"])
        floor=qualify["floorCycles"]
        idle_baseline=qualify["projectedIdleCyclesPerDay"]
    growth_idle=ceil((module_growth+stable_growth)*tariff["storageCyclesPerGiBSecond"]*nodes*86400,tariff["referenceNodes"]*(1<<30))
    observed_idle=num(status["idle_cycles_burned_per_day"])
    idle=max(idle_baseline, observed_idle+growth_idle)
    freeze=ceil(num(settings["freezing_threshold"])*idle,86400)
    prepay=ceil((tariff["installInstructions"]+tariff["executionBaseFee"])*nodes,tariff["referenceNodes"])
    protected=prepay+freeze+21*idle+floor
    gate=protected+(prepay if current==previous else 0)
    entry.update(isCandidate=current==candidate,required=gate,margin=liquid-gate,
                 observedIdleCyclesPerDay=observed_idle,projectedIdleCyclesPerDay=idle,
                 stableGrowthRemainingBytes=stable_growth,moduleGrowthAllowanceBytes=module_growth,
                 protectedOperatingRollback=protected,installationPrepayment=prepay,fullInstallAndRollbackGate=protected+prepay,
                 freezingReserve=freeze,AdditionalIdle14=14*idle,practical7=7*idle,floor=floor)
    if role=="reviewer":
        pilot=protected+500_000_000_000+925_000_000_000+100_000_000_000+ceil(idle,12)+TIMER_WORKING_CAPITAL
        entry.update(pilotRequired=pilot,pilotMargin=liquid-pilot,pilotIdle=ceil(idle,12),foregroundPrepay=925_000_000_000,foregroundContingency=100_000_000_000,timerWorkingCapital=TIMER_WORKING_CAPITAL)
    targets[role]=entry
print(json.dumps(dict(startedAt=(sample/"status-started.txt").read_text().strip(),finishedAt=(sample/"status-finished.txt").read_text().strip(),tariff=tariff,targets=targets),indent=2))
