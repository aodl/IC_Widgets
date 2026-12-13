use candid::{Principal, decode_one, encode_args, encode_one};
use nexus_domain::sha256;
use nexus_reviewer::{PreparedCatalogue, PreparedRead, Sources};
use pocket_ic::{PocketIcBuilder, PocketIc};
use std::{path::PathBuf, time::{Duration, SystemTime}};

fn update<T: candid::CandidType + serde::de::DeserializeOwned>(pic: &PocketIc, to: Principal, caller: Principal, method: &str, arg: Vec<u8>) -> T {
    decode_one(&pic.update_call(to, caller, method, arg).unwrap()).unwrap()
}

#[test]
fn observe_first_scheduled_batch_liquidity_with_exact_frozen_review_package() {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let fixture = std::fs::read(root.join(".local/prepared-readiness/slow-source-fixture-verified.wasm")).unwrap();
    let wasm = std::fs::read(root.join("../IC_Widgets_Pilot_Production_Evidence/prepared-production-readiness-20261212/candidate/reviewer.wasm.gz")).unwrap();
    let approved = "9ad558b70333d5afd940b1b74dfd0ec1e9a94e2cab9a92234602cac048a26c1e";
    assert_eq!(sha256(&wasm).iter().map(|b| format!("{b:02x}")).collect::<String>(), approved);
    let pic = PocketIcBuilder::new().with_nns_subnet().with_fiduciary_subnet()
        .with_initial_time(SystemTime::now().into()).build();
    let controller = Principal::self_authenticating(b"fourth-pilot-liquidity-probe");
    let subnet = pic.topology().get_fiduciary().unwrap();
    let governance = Sources::canonical().governance;
    pic.create_canister_with_id(Some(controller), None, governance).unwrap();
    for canister in [governance] {
        pic.install_canister(canister, fixture.clone(), encode_args(()).unwrap(), Some(controller));
    }
    let delay = pic.create_canister_on_subnet(Some(controller), None, subnet);
    pic.install_canister(delay, fixture, encode_args(()).unwrap(), Some(controller));
    update::<()>(&pic, governance, controller, "enable_demo_listing", encode_args(()).unwrap());
    update::<()>(&pic, governance, controller, "configure_pipeline_delay",
        encode_args((delay, vec![4_250u64,4_750,3_900,6_100,4_400,2_800,2_900])).unwrap());
    let reviewer = pic.create_canister_on_subnet(Some(controller), None, subnet);
    pic.install_canister(reviewer, wasm, encode_one(None::<Sources>).unwrap(), Some(controller));
    let _ = update::<Result<(),String>>(&pic, reviewer, controller, "start_prepared_pilot",
        encode_args((7_200u64,500_000_000_000u128)).unwrap()).unwrap();
    let get = || -> PreparedCatalogue {
        let response: PreparedRead = decode_one(&pic.query_call(reviewer,controller,"prepared_catalogue",encode_args(()).unwrap()).unwrap()).unwrap();
        decode_one(&response.snapshot_bytes).unwrap()
    };
    let before = pic.cycle_balance(reviewer);
    let mut maximum = 0;
    let mut last = None;
    for round in 0..100 {
        pic.advance_time(Duration::from_millis(250));
        pic.tick();
        let cat = get();
        let s = cat.service.unwrap();
        let status = pic.canister_status(reviewer, Some(controller)).unwrap();
        let liquid = status.cycles.0.to_string().parse::<u128>().unwrap();
        maximum = maximum.max(before - liquid);
        assert_eq!(status.reserved_cycles.0.to_string(), "0");
        let paid = s.pilot.as_ref().unwrap().accounted_cycles;
        let record = (s.state.as_str(), s.jobs_started, s.source_calls, paid, before - liquid);
        let marker = (record.0.to_string(),record.1,record.2,record.3,record.4);
        if last.as_ref() != Some(&marker) {
            println!("LIQUIDITY {}", serde_json::json!({
                "round":round,"state":record.0,"jobs":record.1,"settledCalls":record.2,"accounted":paid,
                "observedLiquidDecrease":record.4,"managementReserved":0,"settledPeakBatch":s.peak_batch_prepayment,
            }));
            last=Some(marker);
        }
        if s.source_calls >= 2 && s.state != "Checking proposal sources" {
            assert!(s.source_calls >= 2);
            assert!(paid < 250_000_000_000);
            assert!(maximum >= 220_000_000_000);
            println!("SETTLEMENT maximum={maximum} settled={}",before-liquid);
            return;
        }
    }
    panic!("first scheduled batch did not settle");
}
