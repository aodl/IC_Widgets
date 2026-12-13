#[test]
#[ignore = "requires the frozen Reviewer and delayed fixture"]
fn fifth_attended_faults_pause_exact_reviewer() {
    use std::io::{BufRead, Write};
    use std::process::{Command, Stdio};
    let candidate = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
    let wasm = std::fs::read(std::env::var_os("PREPARED_SLOW_SOURCE_WASM").unwrap()).unwrap();
    let pilot = fifth_install(wasm, &candidate, true);
    let get_catalogue = |reviewer| -> PreparedCatalogue {
        let reply: PreparedRead = decode_one(&pilot.pic.query_call(reviewer, pilot.viewer, "prepared_catalogue", encode_args(()).unwrap()).unwrap()).unwrap();
        decode_one(&reply.snapshot_bytes).unwrap()
    };
    let low = pilot.pic.create_canister_with_params(Some(pilot.controller), pocket_ic::CreateCanisterParams {
        cycles: Some(1_600_000_000_000),
        placement: Some(pocket_ic::CreateCanisterPlacement::SubnetId(pilot.pic.topology().get_fiduciary().unwrap())),
        ..Default::default()
    }).unwrap();
    pilot.pic.install_canister(low, std::fs::read(candidate.join("reviewer.wasm.gz")).unwrap(),
        encode_one(None::<Sources>).unwrap(), Some(pilot.controller));
    pilot.pic.add_cycles(pilot.reviewer, 400_000_000_000);
    for (reviewer, fault, expected) in [(low, "deficit", "protected-reserve-shortfall"),
        (pilot.reviewer, "loss", "attended authenticated/certified stream lost")] {
        let on: Result<(), String> = call(&pilot.pic, reviewer, pilot.controller, "start_prepared_pilot",
            encode_args((300u64, 500_000_000_000u128)).unwrap());
        on.unwrap();
        let service=get_catalogue(reviewer).service.unwrap();
        assert!(service.enabled);
        let window=service.pilot.unwrap();
        let status=pilot.pic.canister_status(reviewer,Some(pilot.controller)).unwrap();
        let mut bridge = Command::new("python3")
            .current_dir(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .env("PYTHONPATH","scripts:.local/pilot-fifth").arg(".local/pilot-fifth/fault-bridge.py")
            .stdin(Stdio::piped()).stdout(Stdio::piped()).spawn().unwrap();
        let mut input=bridge.stdin.take().unwrap();
        let mut output=std::io::BufReader::new(bridge.stdout.take().unwrap());
        let sample=serde_json::json!({"fault":fault, "at":pilot.now() as f64/1e9, "deadline":window.deadline_ns,
            "module": status.module_hash.unwrap().iter().map(|b| format!("{b:02x}")).collect::<String>(),
            "stable": status.memory_metrics.stable_memory_size.0.to_string().parse::<u64>().unwrap(),
            "idle":status.idle_cycles_burned_per_day.0.to_string().parse::<u64>().unwrap(),
            "reserved":status.reserved_cycles.0.to_string().parse::<u128>().unwrap(),
            "liquid":status.cycles.0.to_string().parse::<u128>().unwrap()});
        writeln!(input,"{sample}").unwrap();
        loop {
            let mut reply=String::new();
            assert!(output.read_line(&mut reply).unwrap()>0);
            match reply.trim() {
                "probe" => writeln!(input,"{}",get_catalogue(reviewer).service.unwrap().enabled).unwrap(),
                "pause" => {
                    let result: Result<(),String> = call(&pilot.pic,reviewer,pilot.controller,"set_prepared_schedule",encode_one(false).unwrap());
                    result.unwrap();
                    writeln!(input,"null").unwrap();
                },
                r => {
                    assert_eq!(r,format!("done {expected}"));
                    break;
                }
            }
        }
        assert!(bridge.wait().unwrap().success());
        assert!(!get_catalogue(reviewer).service.unwrap().enabled);
        println!("ATTENDED_FAULT {expected} observed_liquid={}",sample["liquid"]);
    }
}
