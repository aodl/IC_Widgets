from pathlib import Path
root = Path('.local/pilot-fifth')
p = Path('canisters/reviewer/tests/prepared_spike.rs')
source = p.read_text()
marker = 'fn preparedness_pipeline_qualifies_delayed_foreground_and_background_sources()'
head, tail = source.split(marker, 1)
body = tail.split('\n}\n', 1)[0] + '\n}\n'
body = body.replace('    let predecessor = PathBuf::from(std::env::var_os("PREPARED_PREVIOUS_RELEASE_DIR").unwrap());\n','').replace('PreparedPilot::install_on_subnet(wasm.clone(), &predecessor, true)','fifth_install(wasm.clone(), &candidate, true)')
installer = source.split('    fn install_on_subnet',1)[1].split('    fn upgrade_from_release',1)[0]
installer = 'fn fifth_install' + installer
installer = installer.replace('-> Self','-> PreparedPilot').replace('        Self {','        PreparedPilot {')
installer = installer.replace('let reviewer = pic.create_canister_on_subnet(Some(controller), None, subnet);', '''let reviewer = pic.create_canister_with_params(Some(controller), pocket_ic::CreateCanisterParams {
            cycles: Some(3_390_000_000_000),
            placement: Some(pocket_ic::CreateCanisterPlacement::SubnetId(subnet)),
            ..Default::default()
        }).unwrap();''')
bridge = '''
    use std::io::{BufRead, Write};
    use std::cell::{Cell, RefCell};
    use std::process::{Command, Stdio};
    let cwd = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let mut bridge = Command::new("python3").current_dir(&cwd)
        .env("PYTHONPATH", "scripts:.local/pilot-fifth")
        .arg(".local/pilot-fifth/bridge.py").stdin(Stdio::piped())
        .stdout(Stdio::piped()).spawn().unwrap();
    let mut input = bridge.stdin.take().unwrap();
    let mut output = std::io::BufReader::new(bridge.stdout.take().unwrap());
    let exchange = RefCell::new(move |obs: serde_json::Value| {
        writeln!(input, "{obs}").unwrap();
        let mut verdict = String::new();
        assert!(output.read_line(&mut verdict).unwrap() > 0);
        verdict.trim().to_owned()
    });
    let monitoring = Cell::new(false);
    let last_sample = Cell::new(0u64);
    let previous = RefCell::new(String::new());
    let min_liquid = Cell::new(u128::MAX);
    let min_before_reservation = Cell::new(u128::MAX);
    let min_expiry = Cell::new(u128::MAX);
    let observe = |forced: bool| {
        let now = pilot.now();
        if !monitoring.get() || (!forced && now.saturating_sub(last_sample.get()) < 1_000_000_000) {
            return;
        }
        last_sample.set(now);
        let state = pilot.catalogue();
        let service = state.service.unwrap();
        let window = service.pilot.unwrap();
        let liquid = pilot.pic.cycle_balance(pilot.reviewer);
        min_liquid.set(min_liquid.get().min(liquid));
        if window.accounted_cycles == 0 {
            min_before_reservation.set(min_before_reservation.get().min(liquid));
        }
        if now + 5_000_000_000 >= window.deadline_ns {
            min_expiry.set(min_expiry.get().min(liquid));
        }
        let data = serde_json::json!({"at":now as f64/1e9, "active":service.enabled, "deadline":window.deadline_ns as f64/1e9,
                                     "liquid":liquid, "accounted":window.accounted_cycles, "reserved":0,
                                     "state":service.state, "jobs":service.jobs_started});
        let verdict = exchange.borrow_mut()(data.clone());
        if verdict != *previous.borrow() || forced {
            println!("ATTENDED {} {}", verdict, data);
            previous.replace(verdict.clone());
        }
        if !matches!(verdict.as_str(), "funded" | "paused" | "timer-working-capital-in-use" | "await-foreground-settlement") {
            pilot.schedule(false);
            assert!(!pilot.catalogue().service.unwrap().enabled);
            panic!("attended monitor paused the disposable pilot: {verdict} at {data}");
        }
    };
'''
body=body.replace('    let step = || {',bridge+'    let step = || {',1).replace('        pilot.pic.tick();\n    };','        pilot.pic.tick();\n        observe(false);\n    };',1)
begin=body.index('    pilot\n        .start_bounded(pilot.controller, 1_800')
end=body.index('    let baseline_counts',begin)
body=body[:begin]+'''    const EXACT_START: u128 = 3_391_682_284_484;
    let current = pilot.pic.cycle_balance(pilot.reviewer);
    pilot.pic.add_cycles(pilot.reviewer, EXACT_START.checked_sub(current).unwrap());
    let initial = pilot.pic.canister_status(pilot.reviewer, Some(pilot.controller)).unwrap();
    println!("ATTESTED_INITIAL liquid={} reserved={}", initial.cycles, initial.reserved_cycles);
'''+body[end:]
body=body.replace('.start_bounded(pilot.controller, 3_600, 500_000_000_000)','.start_bounded(pilot.controller, 7_200, 500_000_000_000)',1)
body=body.replace('    let discovered = wait', '''    monitoring.set(true);
    observe(true);
    for _ in 0..24 {
        step();
        observe(true);
    }
    let discovered = wait''',1)
a=body.index('    assert_eq!(\n        diagnostics.call_deadlines_by_method')
b=body.index('    assert!(diagnostics.other_source_rejects',a)
body=body[:a]+'''    assert_eq!(diagnostics.call_deadlines_by_method.values().sum::<u64>(), 0);
'''+body[b:]
body=body.replace('    let message = pilot\n', '''    wait("foreground admitted against observed full gate", 30, &|_| previous.borrow().as_str() == "funded");
    assert_eq!(exchange.borrow_mut()(serde_json::json!({"at":pilot.now() as f64/1e9, "event":"foreground"})), "launched");
    let message = pilot\n''',1)
body=body.replace('    let [small, large]', '''    wait("observable recovery before advancing the clock", 140, &|_| previous.borrow().as_str() == "funded");
    let [small, large]''',1)
body=body.replace('    pilot.schedule(false);','    pilot.schedule(false);\n    observe(true);') # excluded inside early bridge stop below
body=body.replace('            pilot.schedule(false);\n    observe(true);','            pilot.schedule(false);')
body=body.replace('    let expiry = closed','    wait("settle before expiry exercise", 130, &|_| previous.borrow().as_str() == "funded");\n    let expiry = closed')
body=body.replace('    pilot\n        .pic\n        .advance_time(Duration::from_nanos(expiry.saturating_sub(pilot.now())));','''    pilot.schedule(false);
    observe(true);
    pilot.pic.advance_time(Duration::from_nanos(expiry.saturating_sub(pilot.now() + 4_400_000_000)));
    pilot.schedule(true);
    for _ in 0..35 {
        step();
        observe(true);
    }''')
a=body.index('    let (accepted_proof, accepted)')
body=body[:a]+'''    for _ in 0..80 {
        step();
    }
    let end = pilot.pic.canister_status(pilot.reviewer, Some(pilot.controller)).unwrap();
    println!("ATTENDED_FINAL start={start_cycles} minimum={} dispatch_before_job={} expiry_minimum={} settled={} management_reserved={}",
             min_liquid.get(), min_before_reservation.get(), min_expiry.get(), end.cycles, end.reserved_cycles);
    assert!(!pilot.catalogue().service.unwrap().enabled);
    drop(exchange);
    assert!(bridge.wait().unwrap().success());
}
'''
(root/'fifth-fixture.rs').write_text(installer+'\n#[test]\n#[ignore = "requires the frozen Reviewer and delayed fixture"]\nfn fifth_attended_exact_pipeline()'+body)
line='include!("../../../.local/pilot-fifth/fifth-fixture.rs");'
if line not in source:
    p.write_text(source.rstrip()+'\n\n'+line+'\n')
