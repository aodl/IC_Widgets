#![cfg(feature = "prepared-spike")]

use std::{
    path::PathBuf,
    time::{Duration, Instant, SystemTime},
};

use candid::{CandidType, Principal, decode_one, encode_args, encode_one};
use nexus_domain::{CanisterRange, SplitSubnet, sha256};
use nexus_ic_sources::governance::{
    Action, ExecuteNnsFunction, Proposal, ProposalId, ProposalInfo,
};
use nexus_reviewer::{
    LiveReceipt, LiveResponse, LiveReview, PreparedRead, PreparedSnapshot, PreparedSourceReply,
    Sources, SplitObservation,
};
use pocket_ic::{PocketIc, PocketIcBuilder};
use serde::de::DeserializeOwned;

#[derive(CandidType)]
struct Change {
    subnet_id: Principal,
    node_ids_add: Vec<Principal>,
    node_ids_remove: Vec<Principal>,
}

fn id(kind: u8, index: u16) -> Principal {
    let mut bytes = [kind; 29];
    bytes[..2].copy_from_slice(&index.to_be_bytes());
    bytes[28] = 2;
    Principal::from_slice(&bytes)
}

fn call<T: CandidType + DeserializeOwned>(
    pic: &PocketIc,
    canister: Principal,
    caller: Principal,
    method: &str,
    bytes: Vec<u8>,
) -> T {
    decode_one(&pic.update_call(canister, caller, method, bytes).unwrap()).unwrap()
}

fn read(
    pic: &PocketIc,
    reviewer: Principal,
    caller: Principal,
) -> (PreparedRead, PreparedSnapshot) {
    let reply: PreparedRead = decode_one(
        &pic.query_call(
            reviewer,
            caller,
            "prepared_spike_read",
            encode_args(()).unwrap(),
        )
        .unwrap(),
    )
    .unwrap();
    assert!(
        reply
            .certificate
            .as_ref()
            .is_some_and(|certificate| !certificate.is_empty())
    );
    let snapshot = decode_one(&reply.snapshot_bytes).unwrap();
    (reply, snapshot)
}

#[test]
#[ignore = "requires disposable PocketIC and the locally built prepared-spike Wasms"]
fn prepared_membership_and_split_reuse_a_certified_slot() {
    let wasm_path =
        PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").expect("fixture Wasm directory"));
    let wasm = |name: &str| std::fs::read(wasm_path.join(name)).unwrap();
    let now = (SystemTime::now() - Duration::from_secs(1)).into();
    let mut pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .with_initial_time(now)
        .build();
    let topology = pic.topology();
    let controller = id(190, 1);
    let viewer_a = id(190, 2);
    let viewer_b = id(190, 3);
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    const FUNDING: u128 = 10_000_000_000_000;
    pic.add_cycles(fixture, FUNDING);
    pic.add_cycles(reviewer, FUNDING);
    let interactive =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    pic.add_cycles(interactive, FUNDING);
    let reviewer_wasm = wasm("nexus_reviewer.wasm");
    pic.install_canister(
        fixture,
        wasm("nexus_source_fixture.wasm"),
        encode_args(()).unwrap(),
        Some(controller),
    );
    for method in ["prepare_direct_registry", "enable_demo_listing"] {
        call::<()>(&pic, fixture, controller, method, encode_args(()).unwrap());
    }
    let sources = Sources {
        governance: fixture,
        registry: fixture,
    };
    pic.install_canister(
        reviewer,
        reviewer_wasm.clone(),
        encode_one(Some(sources)).unwrap(),
        Some(controller),
    );

    pic.install_canister(
        interactive,
        reviewer_wasm.clone(),
        encode_one(Some(sources)).unwrap(),
        Some(controller),
    );
    let seconds = pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000;
    let deadline = seconds + 80;
    let write = |pic: &PocketIc,
                 status,
                 reward_status,
                 deadline_timestamp_seconds,
                 executed_timestamp_seconds| {
        let proposal = ProposalInfo {
            id: Some(ProposalId { id: 90 }),
            status,
            reward_status: Some(reward_status),
            deadline_timestamp_seconds: Some(deadline_timestamp_seconds),
            executed_timestamp_seconds,
            failed_timestamp_seconds: None,
            decided_timestamp_seconds: None,
            topic: 3,
            proposal_timestamp_seconds: seconds,
            proposal: Some(Proposal {
                title: Some("Synthetic 50-member replacement".into()),
                summary: "Disposable recorded-service fixture".into(),
                action: Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                    nns_function: 31,
                    payload: encode_one(Change {
                        subnet_id: id(22, 0),
                        node_ids_add: vec![id(21, 1201)],
                        node_ids_remove: vec![id(21, 1)],
                    })
                    .unwrap(),
                })),
            }),
        };
        call::<()>(
            pic,
            fixture,
            controller,
            "set_demo_proposal",
            encode_args((90u64, encode_one(Some(proposal)).unwrap())).unwrap(),
        );
    };
    let tick = |pic: &PocketIc, caller| {
        call::<Result<(), String>>(
            pic,
            reviewer,
            caller,
            "prepared_spike_tick",
            encode_args(()).unwrap(),
        )
    };

    write(&pic, 1, 1, deadline, 0);
    assert!(tick(&pic, viewer_a).unwrap_err().contains("controller"));
    for viewer in [viewer_a, viewer_b] {
        let before = pic.cycle_balance(interactive);
        let start = Instant::now();
        let response = call::<Result<LiveResponse<LiveReview>, String>>(
            &pic,
            interactive,
            viewer,
            "review_on_demand",
            encode_one([90u64]).unwrap(),
        )
        .unwrap();
        assert!(response.outcome.is_ok());
        println!(
            "Interactive baseline: {} ms, {} source calls, {} reply bytes, {} instructions, {} cycles",
            start.elapsed().as_millis(),
            response.usage.calls,
            response.usage.source_bytes,
            response.usage.instructions,
            before - pic.cycle_balance(interactive),
        );
    }
    let initial_balance = pic.cycle_balance(reviewer);
    let initial_stable = pic
        .canister_status(reviewer, Some(controller))
        .unwrap()
        .memory_metrics
        .stable_memory_size;
    let start = Instant::now();
    tick(&pic, controller).unwrap();
    let prepare_ms = start.elapsed().as_millis();
    let cold_cost = initial_balance - pic.cycle_balance(reviewer);

    let start = Instant::now();
    let (first_read, prepared) = read(&pic, reviewer, viewer_a);
    let first_ms = start.elapsed().as_millis();
    let start = Instant::now();
    let (second_read, repeated) = read(&pic, reviewer, viewer_b);
    let second_ms = start.elapsed().as_millis();
    assert_eq!(first_read.snapshot_bytes, second_read.snapshot_bytes);
    assert_eq!(prepared.source_calls, repeated.source_calls);
    assert_eq!(prepared.state, "Prepared");
    assert!(prepared.complete_discovery);
    assert_eq!(prepared.proposal, Some(90));
    assert_eq!(prepared.result_schema, Some(1));
    let result = prepared.result.as_ref().unwrap();
    assert_eq!(prepared.result_sha256, Some(sha256(result)));
    let (analysis, provenance, review, receipts, archive): (
        u16,
        Sources,
        LiveReview,
        Vec<LiveReceipt>,
        Option<Vec<PreparedSourceReply>>,
    ) = candid::decode_args(result).unwrap();
    let archive = archive.unwrap();
    let relevant: Vec<_> = receipts
        .iter()
        .filter(|receipt| receipt.method != "list_proposals")
        .collect();
    assert_eq!(archive.len(), relevant.len());
    assert!(
        relevant
            .iter()
            .any(|receipt| receipt.method == "get_latest_version")
    );
    assert!(relevant.iter().any(|receipt| receipt.method == "get_value"));
    assert!(
        relevant
            .iter()
            .filter(|receipt| receipt.method == "get_proposal_info")
            .count()
            >= 2
    );
    for (wire, receipt) in archive.iter().zip(relevant) {
        assert_eq!(wire.observation, receipt.id);
        assert_eq!(sha256(&wire.argument), receipt.argument_hash);
        assert_eq!(
            wire.reply.as_ref().map(|bytes| sha256(bytes)),
            receipt.reply_hash
        );
        assert_eq!(
            wire.reply.as_ref().map_or(0, |bytes| bytes.len() as u64),
            receipt.reply_bytes
        );
    }
    assert_eq!(analysis, nexus_review_engine::ANALYSIS_VERSION);
    assert_eq!(provenance.governance, fixture);
    assert!(review.review_context.is_none());
    let comparison = &review.report.scenarios[0].subnets[&id(22, 0)];
    let proposed = comparison.after_steps[0].as_ref().unwrap();
    assert_eq!(comparison.baseline.member_count, 50);
    assert_eq!(proposed.member_count, 50);
    assert_eq!(proposed.added, [id(21, 1201)]);
    assert_eq!(proposed.removed, [id(21, 1)]);

    check_browser(&mut pic, reviewer, "membership");

    write(&pic, 4, 1, deadline + 60, seconds);
    tick(&pic, controller).unwrap();
    let (_, after_execution) = read(&pic, reviewer, viewer_a);
    assert_eq!(after_execution.source_calls - prepared.source_calls, 1);
    assert_eq!(after_execution.result_sha256, prepared.result_sha256);
    assert_eq!(
        after_execution.observed.unwrap().deadline_seconds,
        Some(deadline + 60)
    );
    pic.upgrade_canister(
        reviewer,
        reviewer_wasm,
        encode_args(()).unwrap(),
        Some(controller),
    )
    .unwrap();
    let (_, reopened) = read(&pic, reviewer, viewer_b);
    assert_eq!(reopened.result_sha256, prepared.result_sha256);
    assert_eq!(reopened.source_calls, after_execution.source_calls);

    pic.advance_time(Duration::from_secs(141));
    let (_, before_fresh_reply) = read(&pic, reviewer, viewer_b);
    assert_eq!(before_fresh_reply.result_sha256, prepared.result_sha256);
    write(&pic, 4, 2, deadline + 60, seconds);
    tick(&pic, controller).unwrap();
    let (_, closed) = read(&pic, reviewer, viewer_b);
    assert_eq!(closed.state, "Voting closed");
    assert_eq!(closed.observed.unwrap().decision_status, 4);
    assert!(closed.result.is_none());
    assert!(closed.result_sha256.is_none());
    assert!(closed.result_schema.is_none());
    assert_eq!(closed.source_calls - reopened.source_calls, 1);
    tick(&pic, controller).unwrap();
    let (_, still_closed) = read(&pic, reviewer, viewer_a);
    assert_eq!(still_closed.proposal, Some(90));
    assert_eq!(still_closed.state, "Voting closed");

    let range_end = |index| Principal::from_slice(&[0, 0, 0, 0, 0, 0, 0, index, 1, 1]);
    let proposal = ProposalInfo {
        id: Some(ProposalId { id: 91 }),
        status: 1,
        reward_status: Some(1),
        deadline_timestamp_seconds: Some(deadline + 600),
        executed_timestamp_seconds: 0,
        failed_timestamp_seconds: None,
        decided_timestamp_seconds: None,
        topic: 3,
        proposal_timestamp_seconds: seconds + 141,
        proposal: Some(Proposal {
            title: Some("Synthetic Split".into()),
            summary: "Disposable recorded-service fixture".into(),
            action: Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: 56,
                payload: encode_one(SplitSubnet {
                    source_subnet_id: id(22, 0),
                    destination_node_ids: (25..50).map(|index| id(21, index)).collect(),
                    destination_canister_ranges: vec![CanisterRange {
                        start: range_end(1),
                        end: range_end(9),
                    }],
                    initial_dkg_subnet_id: None,
                })
                .unwrap(),
            })),
        }),
    };
    call::<()>(
        &pic,
        fixture,
        controller,
        "set_demo_proposal",
        encode_args((91u64, encode_one(Some(proposal)).unwrap())).unwrap(),
    );
    let before_split = pic.cycle_balance(reviewer);
    let split_start = Instant::now();
    tick(&pic, controller).unwrap();
    let (first_split, prepared_split) = read(&pic, reviewer, viewer_a);
    let (second_split, _) = read(&pic, reviewer, viewer_b);
    assert_eq!(prepared_split.proposal, Some(91));
    assert_eq!(prepared_split.result_schema, Some(2));
    assert_eq!(first_split.snapshot_bytes, second_split.snapshot_bytes);
    let split_bytes = prepared_split.result.as_ref().unwrap();
    assert_eq!(prepared_split.result_sha256, Some(sha256(split_bytes)));
    let (analysis, provenance, response, archive): (
        u16,
        Sources,
        LiveResponse<SplitObservation>,
        Option<Vec<PreparedSourceReply>>,
    ) = candid::decode_args(split_bytes).unwrap();
    assert_eq!(analysis, nexus_review_engine::ANALYSIS_VERSION);
    assert_eq!(provenance.registry, fixture);
    assert!(response.registry_version.is_some());
    assert!(response.outcome.is_ok());
    assert!(!archive.unwrap().is_empty());
    println!(
        "Split preparation and two queries: {} ms, {} cycles, {} additional source calls, {} result bytes",
        split_start.elapsed().as_millis(),
        before_split - pic.cycle_balance(reviewer),
        prepared_split.source_calls - still_closed.source_calls,
        split_bytes.len()
    );
    check_browser(&mut pic, reviewer, "split");
    let final_stable = pic
        .canister_status(reviewer, Some(controller))
        .unwrap()
        .memory_metrics
        .stable_memory_size;
    println!(
        "Cold preparation: {prepare_ms} ms, {cold_cost} cycles, {} source calls, {} bytes, {} instructions",
        prepared.source_calls, prepared.source_bytes, prepared.latest_tick_instructions
    );
    println!(
        "Prepared result {} bytes. Shared query {} bytes, viewers {first_ms}/{second_ms} ms. Stable allocation {initial_stable}/{final_stable} bytes before/after.",
        result.len(),
        first_read.snapshot_bytes.len()
    );
    let output = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../.local/proposal-overview");
    std::fs::create_dir_all(&output).unwrap();
    std::fs::write(
        output.join("prepared-read.didbin"),
        encode_one(first_read).unwrap(),
    )
    .unwrap();
    std::fs::write(output.join("prepared-root.der"), pic.root_key().unwrap()).unwrap();
    std::fs::write(output.join("prepared-canister.txt"), reviewer.to_text()).unwrap();
}

fn check_browser(pic: &mut PocketIc, reviewer: Principal, family: &str) {
    if std::env::var_os("CHECK_PREPARED_BROWSER").is_none() {
        return;
    }
    let gateway = pic.make_live(None);
    let script =
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../web/check-prepared-browser.mjs");
    let root_key: String = pic
        .root_key()
        .unwrap()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    let status = std::process::Command::new("node")
        .arg(script)
        .args([gateway.as_str(), &reviewer.to_text(), &root_key, family])
        .status()
        .unwrap();
    pic.stop_live();
    assert!(
        status.success(),
        "prepared-result browser check for {family}"
    );
}
