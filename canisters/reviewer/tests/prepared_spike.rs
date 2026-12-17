#![cfg(feature = "prepared-spike")]

use std::{
    path::{Path, PathBuf},
    time::{Duration, Instant, SystemTime},
};

use candid::{CandidType, Principal, decode_one, encode_args, encode_one};
use nexus_domain::{CanisterRange, SplitSubnet, sha256};
use nexus_ic_sources::governance::{
    Action, ExecuteNnsFunction, Proposal, ProposalId, ProposalInfo,
};
use nexus_ic_sources::{
    registry::wire::{registry as pb, types::v1 as ids},
    subnet_operations::{MERGE_SUBNETS, MergeSubnets, UPDATE_SUBNET},
};
use nexus_reviewer::{
    AdministrationObservation, LiveReceipt, LiveResponse, LiveReview, PreparedCatalogue,
    PreparedRead, PreparedSnapshot, PreparedSourceReply, ProposalInspection, Sources,
    SplitObservation,
};
use pocket_ic::{CanisterSettings, PocketIc, PocketIcBuilder};
use prost::Message;
use serde::de::DeserializeOwned;

#[derive(CandidType)]
struct Change {
    subnet_id: Principal,
    node_ids_add: Vec<Principal>,
    node_ids_remove: Vec<Principal>,
}

#[derive(CandidType)]
struct Remove {
    node_ids: Vec<Principal>,
}

#[derive(CandidType, serde::Deserialize)]
struct CapturedMembershipProfiles {
    comparisons: std::collections::BTreeMap<Principal, nexus_review_engine::MembershipComparison>,
    data_centers: std::collections::BTreeMap<
        String,
        nexus_review_engine::Record<nexus_review_engine::DataCenter>,
    >,
}

type MembershipResult = (
    u16,
    Sources,
    LiveReview,
    Vec<LiveReceipt>,
    Option<Vec<PreparedSourceReply>>,
    CapturedMembershipProfiles,
);

#[derive(CandidType)]
struct Configure {
    subnet_id: Principal,
    cooling_down: Option<bool>,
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

fn catalogue(
    pic: &PocketIc,
    reviewer: Principal,
    caller: Principal,
) -> (PreparedRead, PreparedCatalogue) {
    let reply: PreparedRead = decode_one(
        &pic.query_call(
            reviewer,
            caller,
            "prepared_catalogue",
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
    let catalogue = decode_one(&reply.snapshot_bytes).unwrap();
    (reply, catalogue)
}

fn read_result(
    pic: &PocketIc,
    reviewer: Principal,
    caller: Principal,
    id: u64,
    revision: [u8; 32],
) -> Result<PreparedRead, String> {
    decode_one(
        &pic.query_call(
            reviewer,
            caller,
            "prepared_result",
            encode_args((id, revision)).unwrap(),
        )
        .unwrap(),
    )
    .unwrap()
}

fn read(
    pic: &PocketIc,
    reviewer: Principal,
    caller: Principal,
    id: u64,
) -> (PreparedRead, PreparedSnapshot) {
    let (proof, catalogue) = catalogue(pic, reviewer, caller);
    let row = catalogue.rows.iter().find(|row| row.id == id).unwrap();
    let reply = read_result(pic, reviewer, caller, id, row.result_sha256.unwrap()).unwrap();
    assert_eq!(reply.catalogue_bytes.as_ref(), Some(&proof.snapshot_bytes));
    assert_eq!(row.snapshot_sha256, Some(sha256(&reply.snapshot_bytes)));
    let snapshot = decode_one(&reply.snapshot_bytes).unwrap();
    (reply, snapshot)
}

#[test]
#[ignore = "requires disposable PocketIC and the locally built prepared-spike Wasms"]
fn prepared_membership_and_split_share_the_certified_catalogue() {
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
    let center = pb::dc::v1::DataCenterRecord {
        id: "example".into(),
        region: "EU,GB,London".into(),
        owner: "Fixture owner".into(),
        gps: Some(pb::dc::v1::Gps {
            latitude: 51.5,
            longitude: -0.1,
        }),
    };
    let no_operator = pb::node::v1::NodeRecord {
        node_operator_id: id(23, 42).as_slice().to_vec(),
        ..Default::default()
    };
    for (key, bytes) in [
        (
            "data_center_record_example".to_owned(),
            center.encode_to_vec(),
        ),
        (
            format!("node_record_{}", id(21, 2)),
            no_operator.encode_to_vec(),
        ),
    ] {
        call::<()>(
            &pic,
            fixture,
            controller,
            "set_direct_registry_record",
            encode_args((key, Some(bytes))).unwrap(),
        );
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
    let facilitated = std::env::var_os("PREPARED_NEXUS_SESSION_SECONDS").is_some();
    let original_pin_regression = std::env::var_os("PREPARED_ORIGINAL_PIN_REGRESSION").is_some();
    let deadline = seconds
        + if original_pin_regression {
            1_800
        } else if facilitated {
            1_200
        } else {
            80
        };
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
    if let Some(path) = std::env::var_os("PREVIOUS_PREPARED_SPIKE_WASM") {
        let predecessor =
            pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
        pic.add_cycles(predecessor, FUNDING);
        pic.install_canister(
            predecessor,
            std::fs::read(path).unwrap(),
            encode_one(Some(sources)).unwrap(),
            Some(controller),
        );
        call::<Result<(), String>>(
            &pic,
            predecessor,
            controller,
            "prepared_spike_tick",
            encode_args(()).unwrap(),
        )
        .unwrap();
        let old: PreparedRead = decode_one(
            &pic.query_call(
                predecessor,
                viewer_a,
                "prepared_spike_read",
                encode_args(()).unwrap(),
            )
            .unwrap(),
        )
        .unwrap();
        let before: PreparedSnapshot = decode_one(&old.snapshot_bytes).unwrap();
        assert_eq!(before.proposal, Some(90));
        assert!(before.result.is_some());
        assert!(old.catalogue_bytes.is_none());
        pic.upgrade_canister(
            predecessor,
            reviewer_wasm.clone(),
            encode_args(()).unwrap(),
            Some(controller),
        )
        .unwrap();
        let (_, migrated) = read(&pic, predecessor, viewer_b, 90);
        assert_eq!(before.result, migrated.result);
        assert_eq!(before.result_sha256, migrated.result_sha256);
        assert_eq!(before.source_calls, migrated.source_calls);
        println!("Migrated the preceding single-slot Wasm with unchanged result bytes.");
        if std::env::var_os("CHECK_PREPARED_BROWSER").is_some() {
            check_browser(&mut pic, predecessor, "membership-legacy", None);
        }
    }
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
        proposal_timestamp_seconds: seconds,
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
    let discover = |pic: &PocketIc, caller| {
        call::<Result<(), String>>(
            pic,
            reviewer,
            caller,
            "prepared_spike_discover",
            encode_args(()).unwrap(),
        )
    };
    assert!(tick(&pic, viewer_a).unwrap_err().contains("controller"));
    assert!(discover(&pic, viewer_a).unwrap_err().contains("controller"));
    discover(&pic, controller).unwrap();
    let (_, pending) = catalogue(&pic, reviewer, viewer_a);
    assert!(pending.complete_discovery);
    assert_eq!(
        pending.rows.iter().map(|row| row.id).collect::<Vec<_>>(),
        [91, 90]
    );
    assert!(pending.rows.iter().all(|row| row.result_sha256.is_none()));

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
    let (first_read, prepared) = read(&pic, reviewer, viewer_a, 90);
    let first_ms = start.elapsed().as_millis();
    let start = Instant::now();
    let (second_read, repeated) = read(&pic, reviewer, viewer_b, 90);
    let second_ms = start.elapsed().as_millis();
    assert_eq!(first_read.snapshot_bytes, second_read.snapshot_bytes);
    assert_eq!(prepared.source_calls, repeated.source_calls);
    assert_eq!(prepared.state, "Prepared");
    assert!(prepared.complete_discovery);
    assert_eq!(prepared.proposal, Some(90));
    assert_eq!(prepared.result_schema, Some(7));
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

    let (_, _, _, _, _, profiles): MembershipResult = candid::decode_args(result).unwrap();
    let profile = &profiles.comparisons[&id(22, 0)];
    assert_eq!(profile.selected.members, proposed.members);
    assert_eq!(profile.baseline.members, comparison.baseline.members);
    assert_eq!(profile.selected.distances.valid_pairs, 49 * 48 / 2);
    assert_eq!(profile.selected.distances.total_pairs, 50 * 49 / 2);

    if std::env::var("PREPARED_NEXUS_FRESHNESS").as_deref() == Ok("1") {
        pic.set_time(SystemTime::now().into());
        let close = pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000 + 20;
        write(&pic, 1, 1, close, 0);
        tick(&pic, controller).unwrap(); // Prepare the other, older entry first.
        tick(&pic, controller).unwrap();
        let (_, ready) = read(&pic, reviewer, viewer_a, 90);
        assert_eq!(ready.observed.unwrap().deadline_seconds, Some(close));
        assert_eq!(ready.result_sha256, prepared.result_sha256);
        check_browser(&mut pic, reviewer, "nexus", None);
        return;
    }
    if std::env::var_os("PREPARED_NEXUS_ROOT").is_some() {
        check_browser(&mut pic, reviewer, "nexus", None);
    }
    check_browser(&mut pic, reviewer, "membership", None);

    let before_split = pic.cycle_balance(reviewer);
    let split_start = Instant::now();
    tick(&pic, controller).unwrap();
    let (first_split, prepared_split) = read(&pic, reviewer, viewer_a, 91);
    let (second_split, _) = read(&pic, reviewer, viewer_b, 91);
    assert_eq!(prepared_split.proposal, Some(91));
    assert_eq!(prepared_split.result_schema, Some(2));
    assert_eq!(first_split.snapshot_bytes, second_split.snapshot_bytes);
    let split_bytes = prepared_split.result.as_ref().unwrap();
    assert_eq!(prepared_split.result_sha256, Some(sha256(split_bytes)));
    let (analysis, provenance, response, split_archive): (
        u16,
        Sources,
        LiveResponse<SplitObservation>,
        Option<Vec<PreparedSourceReply>>,
    ) = candid::decode_args(split_bytes).unwrap();
    assert_eq!(analysis, nexus_review_engine::ANALYSIS_VERSION);
    assert_eq!(provenance.registry, fixture);
    assert!(response.registry_version.is_some());
    assert!(response.outcome.is_ok());
    let split_archive = split_archive.unwrap();
    let mut shared_records = 0;
    for reused in response
        .receipts
        .iter()
        .filter(|row| row.reused == Some(true))
    {
        let Some(original) = receipts.iter().find(|row| {
            row.source == reused.source
                && row.method == reused.method
                && row.item == reused.item
                && row.observed_at == reused.observed_at
                && row.argument_hash == reused.argument_hash
        }) else {
            continue;
        };
        assert_eq!(reused.reply_hash, original.reply_hash);
        let old = archive
            .iter()
            .find(|row| row.observation == original.id)
            .unwrap();
        let current = split_archive
            .iter()
            .find(|row| row.observation == reused.id)
            .unwrap();
        assert_eq!(old.argument, current.argument);
        assert_eq!(old.reply, current.reply);
        shared_records += 1;
    }
    assert!(
        shared_records >= 50,
        "same-pin Membership and Split share original wire observations"
    );

    println!(
        "Split preparation and two queries: {} ms, {} cycles, {} additional source calls, {} result bytes",
        split_start.elapsed().as_millis(),
        before_split - pic.cycle_balance(reviewer),
        prepared_split.source_calls,
        split_bytes.len()
    );
    check_browser(&mut pic, reviewer, "split", None);
    let (shared, both) = catalogue(&pic, reviewer, viewer_a);
    assert!(shared.snapshot_bytes.len() < 2048);
    println!(
        "Two-entry catalogue: {} certified bytes before certificate overhead",
        shared.snapshot_bytes.len()
    );
    assert_eq!(both.rows.len(), 2);
    assert_eq!(
        both.rows
            .iter()
            .filter(|row| row.result_sha256.is_some())
            .count(),
        2
    );
    assert!(
        read_result(
            &pic,
            reviewer,
            viewer_a,
            91,
            prepared.result_sha256.unwrap()
        )
        .is_err()
    );

    seed_operations(&pic, fixture, controller, seconds, deadline + 600);
    discover(&pic, controller).unwrap();
    for proposal in [92, 93] {
        tick(&pic, controller).unwrap();
        let (_, operation) = read(&pic, reviewer, viewer_a, proposal);
        assert_eq!(operation.result_schema, Some(3));
        let (version, provenance, response, archive): (
            u16,
            Sources,
            LiveResponse<ProposalInspection>,
            Option<Vec<PreparedSourceReply>>,
        ) = candid::decode_args(operation.result.as_ref().unwrap()).unwrap();
        assert_eq!(version, nexus_review_engine::ANALYSIS_VERSION);
        assert_eq!(provenance.registry, fixture);
        assert!(response.registry_version.is_some());
        assert!(response.outcome.is_ok());
        let replies = archive.unwrap();
        let discovery = response
            .receipts
            .iter()
            .find(|receipt| receipt.method == "get_changes_since");
        if proposal == 92 {
            assert_eq!(operation.state, "Prepared · bounded routing coverage");
            let discovery = discovery.unwrap();
            assert!(discovery.reply_bytes > 192 * 1024);
            assert!(discovery.reply_hash.is_some());
            assert!(
                !replies
                    .iter()
                    .any(|reply| reply.observation == discovery.id)
            );
            let shard = response
                .receipts
                .iter()
                .find(|receipt| receipt.item.starts_with("canister_ranges_"))
                .unwrap();
            let reply = replies
                .iter()
                .find(|reply| reply.observation == shard.id)
                .unwrap();
            assert_eq!(
                sha256(reply.reply.as_ref().unwrap()),
                shard.reply_hash.unwrap()
            );
            println!(
                "Prepared Merge: {} result bytes; {}-byte routing discovery page bound by its receipt",
                operation.result.unwrap().len(),
                discovery.reply_bytes
            );
        } else {
            assert!(discovery.is_none());
        }
    }
    if original_pin_regression {
        let before = [90u64, 91, 92, 93].map(|id| (id, read(&pic, reviewer, viewer_a, id).1));
        call::<()>(
            &pic,
            fixture,
            controller,
            "set_direct_registry_record",
            encode_args(("policy_fixture_newer_registry", Some(vec![1u8]))).unwrap(),
        );
        pic.advance_time(Duration::from_secs(16 * 60));
        for _ in &before {
            tick(&pic, controller).unwrap();
        }
        for (id, earlier) in before {
            let (_, after) = read(&pic, reviewer, viewer_b, id);
            assert_eq!(after.result, earlier.result, "proposal {id}");
            assert_eq!(
                after.source_calls,
                earlier.source_calls + 1,
                "proposal {id}"
            );
        }
        println!(
            "Membership, Split, Merge and subnet configuration kept identical prepared bytes across the Registry change."
        );
        return;
    }
    if facilitated {
        // Keep the accepted Membership evidence while Governance advances
        // independently to Executed with voting still open.
        let observed = pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000;
        write(&pic, 4, 1, deadline, observed);
        let closed = ProposalInfo {
            id: Some(ProposalId { id: 95 }),
            status: 1,
            reward_status: Some(2),
            deadline_timestamp_seconds: Some(seconds - 1),
            executed_timestamp_seconds: 0,
            failed_timestamp_seconds: None,
            decided_timestamp_seconds: None,
            topic: 3,
            proposal_timestamp_seconds: seconds - 60,
            proposal: Some(Proposal {
                title: Some("Synthetic motion after its voting deadline".into()),
                summary: "Disposable lifecycle fixture".into(),
                action: Some(Action::Motion {
                    motion_text: "Record a synthetic change.".into(),
                }),
            }),
        };
        call::<()>(
            &pic,
            fixture,
            controller,
            "set_demo_proposal",
            encode_args((95u64, encode_one(Some(closed)).unwrap())).unwrap(),
        );
        discover(&pic, controller).unwrap();
        for _ in 0..5 {
            pic.advance_time(Duration::from_millis(10));
            tick(&pic, controller).unwrap();
        }
        let schedule = |enabled| {
            call::<Result<(), String>>(
                &pic,
                reviewer,
                controller,
                "set_prepared_schedule",
                encode_one(enabled).unwrap(),
            )
            .unwrap();
        };
        schedule(true);
        assert!(std::env::var_os("CHECK_PREPARED_BROWSER").is_some());
        check_browser(&mut pic, reviewer, "nexus-session", None);
        call::<Result<(), String>>(
            &pic,
            reviewer,
            controller,
            "set_prepared_schedule",
            encode_one(false).unwrap(),
        )
        .unwrap();
        return;
    }
    check_browser(&mut pic, reviewer, "operations", None);

    write(&pic, 4, 1, deadline + 60, seconds);
    tick(&pic, controller).unwrap();
    let (_, after_execution) = read(&pic, reviewer, viewer_a, 90);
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
    let (_, reopened) = read(&pic, reviewer, viewer_b, 90);
    assert_eq!(reopened.result_sha256, prepared.result_sha256);
    assert_eq!(reopened.source_calls, after_execution.source_calls);

    pic.advance_time(Duration::from_secs(141));
    let (_, before_fresh_reply) = read(&pic, reviewer, viewer_b, 90);
    assert_eq!(before_fresh_reply.result_sha256, prepared.result_sha256);
    // The other entry remains independently eligible for its scheduled lifecycle refresh.
    write(&pic, 1, 2, deadline + 60, 0);
    for _ in 0..4 {
        tick(&pic, controller).unwrap();
    }
    let (_, closed) = catalogue(&pic, reviewer, viewer_a);
    let retired = closed.rows.iter().find(|row| row.id == 90).unwrap();
    assert_eq!(retired.state, "Voting closed");
    assert_eq!(retired.observed.as_ref().unwrap().decision_status, 1);
    assert!(retired.result_sha256.is_none());
    assert!(retired.snapshot_sha256.is_none());
    assert!(
        read_result(
            &pic,
            reviewer,
            viewer_a,
            90,
            prepared.result_sha256.unwrap()
        )
        .is_err()
    );
    let (_, still_split) = read(&pic, reviewer, viewer_b, 91);
    assert_eq!(still_split.result_sha256, prepared_split.result_sha256);

    let mut removal = ProposalInfo {
        id: Some(ProposalId { id: 94 }),
        status: 1,
        reward_status: Some(1),
        deadline_timestamp_seconds: Some(deadline + 600),
        executed_timestamp_seconds: 0,
        failed_timestamp_seconds: None,
        decided_timestamp_seconds: None,
        topic: 3,
        proposal_timestamp_seconds: seconds,
        proposal: Some(Proposal {
            title: Some("Synthetic removal from two subnets".into()),
            summary: String::new(),
            action: Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: 13,
                payload: encode_one(Remove {
                    node_ids: vec![id(21, 1), id(21, 51)],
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
        encode_args((94u64, encode_one(Some(&removal)).unwrap())).unwrap(),
    );
    discover(&pic, controller).unwrap();
    tick(&pic, controller).unwrap();
    let (_, multiple) = read(&pic, reviewer, viewer_a, 94);
    let (_, _, _, _, _, profiles): MembershipResult =
        candid::decode_args(multiple.result.as_ref().unwrap()).unwrap();
    assert_eq!(profiles.comparisons.len(), 2);
    for (subnet, removed) in [(id(22, 0), id(21, 1)), (id(22, 1), id(21, 51))] {
        let profile = &profiles.comparisons[&subnet];
        assert_eq!(profile.baseline.member_count, 50);
        assert_eq!(profile.selected.member_count, 49);
        assert_eq!(profile.selected.removed, [removed]);
        assert!(!profile.selected.members.contains(&removed));
    }
    check_browser(&mut pic, reviewer, "membership-multi", None);

    let oversized = pb::node::v1::NodeRecord {
        node_operator_id: id(23, 1).as_slice().to_vec(),
        hostos_version_id: Some("x".repeat(200 * 1024)),
        ..Default::default()
    };
    call::<()>(
        &pic,
        fixture,
        controller,
        "set_direct_registry_record",
        encode_args((
            format!("node_record_{}", id(21, 3)),
            Some(oversized.encode_to_vec()),
        ))
        .unwrap(),
    );
    removal.id = Some(ProposalId { id: 95 });
    call::<()>(
        &pic,
        fixture,
        controller,
        "set_demo_proposal",
        encode_args((95u64, encode_one(Some(removal)).unwrap())).unwrap(),
    );
    discover(&pic, controller).unwrap();
    tick(&pic, controller).unwrap();
    let (_, roster_only) = read(&pic, reviewer, viewer_a, 95);
    assert_eq!(roster_only.result_schema, Some(1));
    let (_, _, review, _, _): (
        u16,
        Sources,
        LiveReview,
        Vec<LiveReceipt>,
        Option<Vec<PreparedSourceReply>>,
    ) = candid::decode_args(roster_only.result.as_ref().unwrap()).unwrap();
    assert_eq!(review.report.scenarios[0].subnets.len(), 2);

    // Fill the bounded source fixture until its listing drops both original cases.
    for id in 200..209 {
        let motion = ProposalInfo {
            id: Some(ProposalId { id }),
            status: if id == 208 { 4 } else { 1 },
            reward_status: Some(1),
            deadline_timestamp_seconds: (id != 208).then_some(deadline + 600),
            executed_timestamp_seconds: 0,
            failed_timestamp_seconds: None,
            decided_timestamp_seconds: None,
            topic: 3,
            proposal_timestamp_seconds: seconds,
            proposal: Some(Proposal {
                title: Some("Public motion fixture".into()),
                summary: String::new(),
                action: Some(Action::Motion {
                    motion_text: String::new(),
                }),
            }),
        };
        call::<()>(
            &pic,
            fixture,
            controller,
            "set_demo_proposal",
            encode_args((id, encode_one(Some(motion)).unwrap())).unwrap(),
        );
    }
    let omitted: Option<ProposalInfo> = decode_one(
        &pic.query_call(
            fixture,
            viewer_a,
            "get_proposal_info",
            encode_one(91u64).unwrap(),
        )
        .unwrap(),
    )
    .unwrap();
    assert!(omitted.is_none());
    discover(&pic, controller).unwrap();
    let (_, limited) = catalogue(&pic, reviewer, viewer_a);
    assert!(limited.complete_discovery);
    assert_eq!(limited.coverage.as_ref().unwrap().unsupported, 8);
    assert!(limited.rows.iter().all(|row| row.id < 200));

    assert!(
        limited
            .rows
            .iter()
            .any(|row| row.id == 90 && row.state == "Voting closed")
    );
    let (_, omitted_but_retained) = read(&pic, reviewer, viewer_b, 91);
    assert_eq!(
        omitted_but_retained.result_sha256,
        prepared_split.result_sha256
    );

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

fn seed_operations(
    pic: &PocketIc,
    fixture: Principal,
    controller: Principal,
    created: u64,
    deadline: u64,
) {
    let source = id(22, 2);
    let destination = id(22, 3);
    let write = |key: String, bytes: Vec<u8>| {
        call::<()>(
            pic,
            fixture,
            controller,
            "set_direct_registry_record",
            encode_args((key, Some(bytes))).unwrap(),
        );
    };
    for (subnet, start) in [(source, 100), (destination, 150)] {
        let record = pb::subnet::v1::SubnetRecord {
            membership: (start..start + 13)
                .map(|index| id(21, index).as_slice().to_vec())
                .collect(),
            subnet_type: 1,
            ..Default::default()
        };
        write(format!("subnet_record_{subnet}"), record.encode_to_vec());
    }
    use pb::routing_table::v1 as routing;
    let canister = |index| ids::CanisterId {
        principal_id: Some(ids::PrincipalId {
            raw: vec![0, 0, 0, 0, 0, 0, 0, index, 1, 1],
        }),
    };
    let range = |start, end| routing::CanisterIdRange {
        start_canister_id: Some(canister(start)),
        end_canister_id: Some(canister(end)),
    };
    let subnet = |id: Principal| ids::SubnetId {
        principal_id: Some(ids::PrincipalId {
            raw: id.as_slice().to_vec(),
        }),
    };
    write(
        "canister_ranges_00000000000000000101".into(),
        routing::RoutingTable {
            entries: vec![
                routing::routing_table::Entry {
                    range: Some(range(0, 9)),
                    subnet_id: Some(subnet(source)),
                },
                routing::routing_table::Entry {
                    range: Some(range(10, 19)),
                    subnet_id: Some(subnet(destination)),
                },
            ],
        }
        .encode_to_vec(),
    );
    write(
        "canister_migrations".into(),
        routing::CanisterMigrations {
            entries: vec![routing::canister_migrations::Entry {
                range: Some(range(2, 4)),
                subnet_ids: vec![subnet(source), subnet(destination)],
            }],
        }
        .encode_to_vec(),
    );
    write("unrelated_fixture_record".into(), vec![5; 212 * 1024]);
    for (id, title, function, payload) in [
        (
            92,
            "Synthetic routing merge",
            MERGE_SUBNETS,
            encode_one(MergeSubnets {
                source_subnet: source,
                destination_subnet: destination,
            })
            .unwrap(),
        ),
        (
            93,
            "Synthetic subnet configuration",
            UPDATE_SUBNET,
            encode_one(Configure {
                subnet_id: source,
                cooling_down: Some(true),
            })
            .unwrap(),
        ),
    ] {
        let proposal = ProposalInfo {
            id: Some(ProposalId { id }),
            status: 1,
            reward_status: Some(1),
            deadline_timestamp_seconds: Some(deadline),
            executed_timestamp_seconds: 0,
            failed_timestamp_seconds: None,
            decided_timestamp_seconds: None,
            topic: 3,
            proposal_timestamp_seconds: created,
            proposal: Some(Proposal {
                title: Some(title.into()),
                summary: "Disposable subnet-operation fixture".into(),
                action: Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                    nns_function: function,
                    payload,
                })),
            }),
        };
        call::<()>(
            pic,
            fixture,
            controller,
            "set_demo_proposal",
            encode_args((id, encode_one(Some(proposal)).unwrap())).unwrap(),
        );
    }
}

fn check_browser(
    pic: &mut PocketIc,
    reviewer: Principal,
    family: &str,
    earlier_proof: Option<&Path>,
) {
    if std::env::var_os("CHECK_PREPARED_BROWSER").is_none()
        || (std::env::var_os("PREPARED_NEXUS_SESSION_SECONDS").is_some()
            && family != "nexus-session")
    {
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
        .args(earlier_proof)
        .status()
        .unwrap();
    pic.stop_live();
    assert!(
        status.success(),
        "prepared-result browser check for {family}"
    );
}

#[test]
#[ignore = "requires disposable PocketIC and the locally built prepared-spike Wasms"]
fn prepared_boundary_uses_the_registered_pool_and_withholds_unverified_projection() {
    use nexus_review_engine::{MembershipComparison, ProposalEvidence};

    #[derive(CandidType, serde::Deserialize)]
    struct Pool {
        roster: Vec<Principal>,
        registry_version: u64,
    }
    #[derive(CandidType, serde::Deserialize)]
    struct BoundaryReview {
        pool: Option<Pool>,
        scenarios: Vec<Scenario>,
        final_verification: Option<Result<Vec<ProposalEvidence>, nexus_reviewer::LiveError>>,
    }
    #[derive(CandidType, serde::Deserialize)]
    struct Scenario {
        steps: Vec<Step>,
    }
    #[derive(CandidType, serde::Deserialize)]
    struct Step {
        comparison: Option<MembershipComparison>,
    }

    let wasm_path =
        PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").expect("fixture Wasm directory"));
    let mut pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .with_initial_time((SystemTime::now() - Duration::from_secs(1)).into())
        .build();
    let controller = id(190, 1);
    let viewer_a = id(190, 2);
    let viewer_b = id(190, 3);
    let topology = pic.topology();
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    pic.add_cycles(fixture, 10_000_000_000_000);
    pic.add_cycles(reviewer, 10_000_000_000_000);
    pic.install_canister(
        fixture,
        std::fs::read(wasm_path.join("nexus_source_fixture.wasm")).unwrap(),
        encode_args(()).unwrap(),
        Some(controller),
    );
    pic.install_canister(
        reviewer,
        std::fs::read(wasm_path.join("nexus_reviewer.wasm")).unwrap(),
        encode_one(Some(Sources {
            governance: fixture,
            registry: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    let deadline = pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000 + 300;
    let load = |pic: &PocketIc, mode| {
        call::<()>(
            pic,
            fixture,
            controller,
            "load_prepared_boundary_fixture",
            encode_args((mode, deadline)).unwrap(),
        )
    };
    let tick = |pic: &PocketIc| {
        call::<Result<(), String>>(
            pic,
            reviewer,
            controller,
            "prepared_spike_tick",
            encode_args(()).unwrap(),
        )
        .unwrap()
    };
    let decode = |snapshot: &PreparedSnapshot| -> (
        u16,
        Sources,
        LiveResponse<BoundaryReview>,
        Option<Vec<PreparedSourceReply>>,
    ) { candid::decode_args(snapshot.result.as_ref().unwrap()).unwrap() };
    const PROPOSAL: u64 = 990_430;
    load(&pic, 0u8);
    call::<Result<(), String>>(
        &pic,
        reviewer,
        controller,
        "prepared_spike_discover",
        encode_args(()).unwrap(),
    )
    .unwrap();
    let (_, initial) = catalogue(&pic, reviewer, viewer_a);
    assert!(initial.complete_discovery);
    assert_eq!(
        initial
            .rows
            .iter()
            .find(|row| row.id == PROPOSAL)
            .unwrap()
            .family
            .as_deref(),
        Some("Boundary")
    );
    tick(&pic);
    let (first, snapshot) = read(&pic, reviewer, viewer_a, PROPOSAL);
    let (second, _) = read(&pic, reviewer, viewer_b, PROPOSAL);
    assert_eq!(first.snapshot_bytes, second.snapshot_bytes);
    assert_eq!(snapshot.result_schema, Some(4));
    let (version, sources, response, archive) = decode(&snapshot);
    assert_eq!(version, nexus_review_engine::ANALYSIS_VERSION);
    assert_eq!(sources.registry, fixture);
    assert_eq!(response.registry_version, Some(70_000));
    let boundary = response.outcome.unwrap();
    let pool = boundary.pool.unwrap();
    assert_eq!(pool.registry_version, 70_000);
    assert_eq!(pool.roster.len(), 2);
    assert_eq!(
        boundary.final_verification.unwrap().unwrap()[0].id,
        PROPOSAL
    );
    assert_eq!(
        boundary.scenarios[0].steps[0]
            .comparison
            .as_ref()
            .unwrap()
            .selected
            .member_count,
        3
    );
    let roster = response
        .receipts
        .iter()
        .find(|row| row.method == "get_api_boundary_node_ids")
        .unwrap();
    let raw = archive
        .unwrap()
        .into_iter()
        .find(|item| item.observation == roster.id)
        .unwrap();
    assert_eq!(Some(sha256(&raw.reply.unwrap())), roster.reply_hash);
    println!(
        "Prepared Boundary: {} result bytes, {} source calls and {} reply bytes",
        snapshot.result.as_ref().unwrap().len(),
        snapshot.source_calls,
        snapshot.source_bytes
    );
    check_browser(&mut pic, reviewer, "boundary", None);

    // A changed executable loses the earlier active pointer. An unelected
    // version yields a retained baseline and findings, without a projection.
    load(&pic, 6u8);
    for _ in 0..initial.rows.len() {
        tick(&pic);
    }
    assert!(
        read_result(
            &pic,
            reviewer,
            viewer_b,
            PROPOSAL,
            snapshot.result_sha256.unwrap()
        )
        .is_err()
    );
    for _ in 0..initial.rows.len() {
        tick(&pic);
    }
    let (_, limited) = read(&pic, reviewer, viewer_a, PROPOSAL);
    assert!(
        limited
            .state
            .contains("eligibility or verification incomplete")
    );
    let incomplete = decode(&limited).2.outcome.unwrap();
    assert_eq!(incomplete.pool.unwrap().roster.len(), 2);
    assert!(incomplete.scenarios[0].steps[0].comparison.is_none());

    let roster_at = |pin: Option<u64>| {
        call::<Result<LiveResponse<Vec<Principal>>, String>>(
            &pic,
            reviewer,
            controller,
            "prepared_spike_boundary_roster",
            encode_one(pin).unwrap(),
        )
        .unwrap()
    };
    load(&pic, 15u8);
    let before = roster_at(Some(70_000));
    assert!(before.outcome.is_err() && before.registry_version.is_none());
    assert_eq!(before.receipts.len(), 1);
    // The current roster now contains a different member. It is usable only
    // with the actual current head, never as the original roster.
    let current = roster_at(None);
    assert_eq!(current.outcome.unwrap().len(), 1);
    assert_eq!(current.registry_version, Some(70_001));

    load(&pic, 16u8);
    let during = roster_at(Some(70_000));
    assert!(during.outcome.is_err() && during.registry_version.is_none());
    assert_eq!(
        during
            .receipts
            .iter()
            .map(|row| row.method.as_str())
            .collect::<Vec<_>>(),
        [
            "get_latest_version",
            "get_api_boundary_node_ids",
            "get_latest_version"
        ]
    );
}

#[derive(serde::Deserialize)]
struct FirewallGate {
    proposals: Vec<(u64, i32, Vec<u8>)>,
    replica: Vec<u8>,
    refreshed_replica: Vec<u8>,
    global: Vec<u8>,
}

#[derive(CandidType, serde::Deserialize)]
struct FirewallResultHash {
    result_hash: [u8; 32],
}

#[derive(CandidType, serde::Deserialize)]
struct PreparedFirewallResult {
    projection: Option<Result<FirewallResultHash, String>>,
}

fn firewall_gate() -> FirewallGate {
    let script =
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../web/firewall-gate-fixture.mjs");
    let output = std::process::Command::new("node")
        .arg(script)
        .arg("--json")
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "Firewall fixture generation failed"
    );
    serde_json::from_slice(&output.stdout).unwrap()
}

#[test]
#[ignore = "requires disposable PocketIC and the locally built prepared-spike Wasms"]
fn prepared_firewall_reuses_scoped_ordered_results() {
    #[derive(CandidType, serde::Deserialize)]
    struct Expected {
        expected_hash: String,
    }

    let wasm_path =
        PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").expect("fixture Wasm directory"));
    let gate = firewall_gate();
    let mut pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .with_initial_time((SystemTime::now() - Duration::from_secs(1)).into())
        .build();
    let topology = pic.topology();
    let controller = id(190, 1);
    let viewer_a = id(190, 2);
    let viewer_b = id(190, 3);
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    pic.add_cycles(fixture, 10_000_000_000_000);
    pic.add_cycles(reviewer, 10_000_000_000_000);
    pic.install_canister(
        fixture,
        std::fs::read(wasm_path.join("nexus_source_fixture.wasm")).unwrap(),
        encode_args(()).unwrap(),
        Some(controller),
    );
    pic.install_canister(
        reviewer,
        std::fs::read(wasm_path.join("nexus_reviewer.wasm")).unwrap(),
        encode_one(Some(Sources {
            governance: fixture,
            registry: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    let deadline = pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000 + 300;
    call::<()>(
        &pic,
        fixture,
        controller,
        "prepare_certified_firewall_gate",
        encode_args((&gate.proposals, gate.replica, gate.global, deadline)).unwrap(),
    );
    call::<Result<(), String>>(
        &pic,
        reviewer,
        controller,
        "prepared_spike_discover",
        encode_args(()).unwrap(),
    )
    .unwrap();
    let (_, catalogue) = catalogue(&pic, reviewer, viewer_a);
    assert!(catalogue.complete_discovery);
    assert!(
        catalogue
            .rows
            .iter()
            .all(|row| row.family.as_deref() == Some("Firewall"))
    );
    for (proposal, _, payload) in gate.proposals.iter().rev() {
        call::<Result<(), String>>(
            &pic,
            reviewer,
            controller,
            "prepared_spike_tick",
            encode_args(()).unwrap(),
        )
        .unwrap();
        let (first, snapshot) = read(&pic, reviewer, viewer_a, *proposal);
        let (second, _) = read(&pic, reviewer, viewer_b, *proposal);
        assert_eq!(first.snapshot_bytes, second.snapshot_bytes);
        assert_eq!(snapshot.result_schema, Some(5));
        let (_, _, response, archive): (
            u16,
            Sources,
            LiveResponse<PreparedFirewallResult>,
            Option<Vec<PreparedSourceReply>>,
        ) = candid::decode_args(snapshot.result.as_ref().unwrap()).unwrap();
        let result = response.outcome.unwrap().projection.unwrap().unwrap();
        let expected: Expected = decode_one(payload).unwrap();
        let actual: String = result
            .result_hash
            .iter()
            .map(|byte| format!("{byte:02X}"))
            .collect();
        // This update was authored for a preceding same-scope proposal. Its
        // expected result differs against the current original Registry pin.
        assert_eq!(actual == expected.expected_hash, *proposal != 990_504);
        assert_eq!(archive.unwrap().len(), response.receipts.len());
        if *proposal == 990_505 {
            println!(
                "Prepared Firewall: {} result bytes, {} source calls and {} reply bytes",
                snapshot.result.unwrap().len(),
                snapshot.source_calls,
                snapshot.source_bytes
            );
        }
    }
    check_browser(&mut pic, reviewer, "firewall", None);
}

#[test]
#[ignore = "requires disposable PocketIC and the locally built prepared-spike Wasms"]
fn prepared_administration_replays_portable_evidence() {
    let wasm_path = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
    let mut pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .with_initial_time((SystemTime::now() - Duration::from_secs(1)).into())
        .build();
    let topology = pic.topology();
    let controller = id(191, 1);
    let viewer = id(191, 2);
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    pic.add_cycles(fixture, 10_000_000_000_000);
    pic.add_cycles(reviewer, 10_000_000_000_000);
    pic.install_canister(
        fixture,
        std::fs::read(wasm_path.join("nexus_source_fixture.wasm")).unwrap(),
        encode_args(()).unwrap(),
        Some(controller),
    );
    pic.install_canister(
        reviewer,
        std::fs::read(wasm_path.join("nexus_reviewer.wasm")).unwrap(),
        encode_one(Some(Sources {
            governance: fixture,
            registry: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    let deadline = pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000 + 3_600;
    call::<()>(
        &pic,
        fixture,
        controller,
        "prepare_administration_catalogue",
        encode_one(deadline).unwrap(),
    );
    call::<Result<(), String>>(
        &pic,
        reviewer,
        controller,
        "prepared_spike_discover",
        encode_args(()).unwrap(),
    )
    .unwrap();
    let (_, catalogue) = catalogue(&pic, reviewer, viewer);
    assert!(catalogue.complete_discovery);
    assert_eq!(catalogue.rows.len(), 3);
    assert!(
        catalogue
            .rows
            .iter()
            .all(|row| row.family.as_deref() == Some("Administration"))
    );
    let mut before = Vec::new();
    for proposal in [145280, 145284, 145285] {
        call::<Result<(), String>>(
            &pic,
            reviewer,
            controller,
            "prepared_spike_tick",
            encode_args(()).unwrap(),
        )
        .unwrap();
        let (_, snapshot) = read(&pic, reviewer, viewer, proposal);
        assert_eq!(snapshot.result_schema, Some(6));
        let bytes = snapshot.result.as_ref().unwrap();
        let (_, _, response, archive): (
            _,
            Sources,
            LiveResponse<AdministrationObservation>,
            Option<Vec<PreparedSourceReply>>,
        ) = candid::decode_args::<(u16, Sources, _, _)>(bytes).unwrap();
        assert_eq!(response.registry_version, Some(67059));
        let archive = archive.unwrap();
        assert_eq!(archive.len(), response.receipts.len());
        for (index, (row, receipt)) in archive.iter().zip(&response.receipts).enumerate() {
            assert_eq!(row.observation, index as u64 + 1);
            assert_eq!(row.observation, receipt.id);
            assert_eq!(sha256(&row.argument), receipt.argument_hash);
            assert_eq!(row.reply.as_deref().map(sha256), receipt.reply_hash);
        }
        let portable = encode_one(Ok::<_, String>(response)).unwrap();
        let validated: Result<[u8; 32], String> = decode_one(
            &pic.query_call(
                reviewer,
                viewer,
                "validate_administration_observation",
                encode_one(&portable).unwrap(),
            )
            .unwrap(),
        )
        .unwrap();
        assert_eq!(validated, Ok(sha256(&portable)));
        println!(
            "Prepared Administration #{proposal}: {} result bytes, {} source calls and {} reply bytes",
            bytes.len(),
            snapshot.source_calls,
            snapshot.source_bytes
        );
        before.push((proposal, snapshot));
    }
    check_browser(&mut pic, reviewer, "administration", None);
    pic.advance_time(Duration::from_secs(16 * 60));
    for _ in &before {
        call::<Result<(), String>>(
            &pic,
            reviewer,
            controller,
            "prepared_spike_tick",
            encode_args(()).unwrap(),
        )
        .unwrap();
    }
    for (proposal, earlier) in before {
        let (_, after) = read(&pic, reviewer, viewer, proposal);
        assert_eq!(after.source_calls, earlier.source_calls + 1);
        assert_eq!(after.result, earlier.result);
    }
}

#[test]
#[ignore = "requires disposable PocketIC and the locally built prepared-spike Wasms"]
fn operator_removal_captures_bounded_native_evidence() {
    #[derive(CandidType)]
    struct Selection {
        proposal: u64,
        predecessor: Option<Principal>,
        operators: Vec<Principal>,
        nodes: Vec<Principal>,
    }
    #[derive(candid::CandidType, serde::Deserialize)]
    enum State {
        Registered(Option<Principal>),
        Missing,
        Unavailable,
    }
    #[derive(candid::CandidType, serde::Deserialize)]
    struct NodeEvidence {
        state: State,
    }
    #[derive(candid::CandidType, serde::Deserialize)]
    struct RegisteredOperator {
        operator: Principal,
    }
    #[derive(candid::CandidType, serde::Deserialize)]
    enum OperatorState {
        Registered(RegisteredOperator),
        Absent,
        Unavailable(String),
    }
    #[derive(candid::CandidType, serde::Deserialize)]
    struct OperatorEvidence {
        state: OperatorState,
    }
    #[derive(candid::CandidType, serde::Deserialize)]
    struct Capture {
        accepted: bool,
        operator_nodes: Option<Vec<NodeEvidence>>,
        original_operators: std::collections::BTreeMap<Principal, OperatorEvidence>,
    }
    let wasm = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_fiduciary_subnet()
        .build();
    let topology = pic.topology();
    let controller = id(191, 1);
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_fiduciary().unwrap());
    pic.add_cycles(fixture, 10_000_000_000_000);
    pic.add_cycles(reviewer, 10_000_000_000_000);
    pic.install_canister(
        fixture,
        std::fs::read(wasm.join("nexus_source_fixture.wasm")).unwrap(),
        encode_args(()).unwrap(),
        Some(controller),
    );
    pic.install_canister(
        reviewer,
        std::fs::read(wasm.join("nexus_reviewer.wasm")).unwrap(),
        encode_one(Some(Sources {
            governance: fixture,
            registry: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    call::<()>(
        &pic,
        fixture,
        controller,
        "set_administration_fixture",
        encode_one(1u8).unwrap(),
    );
    let operator =
        Principal::from_text("yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae")
            .unwrap();
    let second =
        Principal::from_text("5atxd-q4jom-dtpxr-awd3p-e562x-hpavj-godtj-g6vmz-of2c6-ildhh-fae")
            .unwrap();
    let absent = id(191, 100);
    let proposal = 990_023;
    #[derive(CandidType)]
    struct LegacyPayload {
        node_operators_to_remove: Vec<Vec<u8>>,
    }
    let payload = encode_one(LegacyPayload {
        node_operators_to_remove: [operator, second, absent]
            .into_iter()
            .map(|id| id.as_slice().to_vec())
            .collect(),
    })
    .unwrap();
    let captured = include_bytes!(
        "../../../crates/ic-sources/tests/fixtures/administration-145280/proposal.didbin"
    );
    let mut info = decode_one::<Option<ProposalInfo>>(captured)
        .unwrap()
        .unwrap();
    info.id = Some(ProposalId { id: proposal });
    info.status = 1;
    info.executed_timestamp_seconds = 0;
    info.failed_timestamp_seconds = None;
    info.proposal.as_mut().unwrap().action = Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
        nns_function: 23,
        payload,
    }));
    call::<()>(
        &pic,
        fixture,
        controller,
        "set_demo_proposal",
        encode_args((proposal, encode_one(Some(info)).unwrap())).unwrap(),
    );
    let argument = encode_one(Selection {
        proposal,
        predecessor: None,
        operators: vec![],
        nodes: vec![Principal::from_slice(&[53, 2])],
    })
    .unwrap();
    let stable_bytes = || {
        pic.canister_status(reviewer, Some(controller))
            .unwrap()
            .memory_metrics
            .stable_memory_size
    };
    let initial_stable = stable_bytes();
    for phase in ["cold", "repeat"] {
        let started = Instant::now();
        let ingress = pic
            .submit_call(
                reviewer,
                controller,
                "observe_administration",
                argument.clone(),
            )
            .unwrap();
        if phase == "cold" {
            pic.tick();
            let busy = call::<Result<LiveResponse<Capture>, String>>(
                &pic,
                reviewer,
                id(191, 2),
                "observe_administration",
                argument.clone(),
            );
            assert!(
                matches!(busy, Err(ref reason) if reason.contains("another on-demand request"))
            );
        }
        let wire = pic.await_call(ingress).unwrap();
        let response = decode_one::<Result<LiveResponse<Capture>, String>>(&wire)
            .unwrap()
            .unwrap();
        assert_eq!(response.registry_version, Some(67059));
        let capture = response.outcome.unwrap();
        assert!(capture.accepted);
        assert!(
            matches!(&capture.original_operators[&operator].state, OperatorState::Registered(record) if record.operator == operator)
        );
        assert!(
            matches!(&capture.original_operators[&second].state, OperatorState::Registered(record) if record.operator == second)
        );
        assert!(matches!(
            &capture.original_operators[&absent].state,
            OperatorState::Absent
        ));
        let nodes = capture.operator_nodes.unwrap();
        assert_eq!(nodes.len(), 1);
        assert!(matches!(nodes[0].state, State::Registered(Some(owner)) if owner == operator));
        assert_eq!(response.usage.calls, 8);
        assert_eq!(response.usage.cache.as_ref().unwrap().reused_receipts, 0);
        let validated: Result<[u8; 32], String> = decode_one(
            &pic.query_call(
                reviewer,
                controller,
                "validate_administration_observation",
                encode_one(&wire).unwrap(),
            )
            .unwrap(),
        )
        .unwrap();
        assert_eq!(validated, Ok(sha256(&wire)));
        assert_eq!(stable_bytes(), initial_stable);
        println!(
            "Operator removal {phase}: {} calls, {} reused, {} source bytes, {} result bytes, {} peak prepayment, {} settled cycle decrease, {} ms wall time",
            response.usage.calls,
            response.usage.cache.unwrap().reused_receipts,
            response.usage.source_bytes,
            wire.len(),
            response.usage.peak_batch_reservation,
            response
                .usage
                .balance_before
                .saturating_sub(response.usage.balance_after),
            started.elapsed().as_millis(),
        );
    }
}

#[test]
#[ignore = "requires disposable PocketIC and the locally built prepared-spike Wasms"]
fn prepared_schedule_resumes_and_retires_only_after_fresh_closure() {
    let wasm_path = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
    let now = SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .unwrap()
        .as_secs();
    let start = SystemTime::UNIX_EPOCH + Duration::from_secs(now / 86_400 * 86_400 + 60);
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .with_initial_time(start.into())
        .build();
    let topology = pic.topology();
    let controller = id(193, 1);
    let viewer = id(193, 2);
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    pic.add_cycles(fixture, 10_000_000_000_000);
    pic.add_cycles(reviewer, 10_000_000_000_000);
    pic.install_canister(
        fixture,
        std::fs::read(wasm_path.join("nexus_source_fixture.wasm")).unwrap(),
        encode_args(()).unwrap(),
        Some(controller),
    );
    let reviewer_wasm = std::fs::read(wasm_path.join("nexus_reviewer.wasm")).unwrap();
    pic.install_canister(
        reviewer,
        reviewer_wasm.clone(),
        encode_one(Some(Sources {
            governance: fixture,
            registry: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    for method in ["prepare_direct_registry", "enable_demo_listing"] {
        call::<()>(&pic, fixture, controller, method, encode_args(()).unwrap());
    }
    let seconds = pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000;
    let proposal: u64 = 90;
    let initial_deadline = seconds + 40;
    let write = |deadline, reward_status| {
        let row = ProposalInfo {
            id: Some(ProposalId { id: proposal }),
            status: 1,
            reward_status: Some(reward_status),
            deadline_timestamp_seconds: Some(deadline),
            executed_timestamp_seconds: 0,
            failed_timestamp_seconds: None,
            decided_timestamp_seconds: None,
            topic: 3,
            proposal_timestamp_seconds: seconds,
            proposal: Some(Proposal {
                title: Some("Synthetic scheduled membership review".into()),
                summary: "Disposable scheduling fixture".into(),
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
            &pic,
            fixture,
            controller,
            "set_demo_proposal",
            encode_args((proposal, encode_one(Some(row)).unwrap())).unwrap(),
        );
    };
    let toggle = |caller, enabled| {
        call::<Result<(), String>>(
            &pic,
            reviewer,
            caller,
            "set_prepared_schedule",
            encode_one(enabled).unwrap(),
        )
    };
    let read_catalogue = || catalogue(&pic, reviewer, viewer).1;
    let drive = |ready: &dyn Fn(&PreparedCatalogue) -> bool| {
        for _ in 0..60 {
            pic.advance_time(Duration::from_millis(100));
            pic.tick();
            let catalogue = read_catalogue();
            if ready(&catalogue) {
                return catalogue;
            }
        }
        let catalogue = read_catalogue();
        let logs: Vec<_> = pic
            .fetch_canister_logs(reviewer, controller)
            .unwrap()
            .into_iter()
            .map(|record| String::from_utf8_lossy(&record.content).into_owned())
            .collect();
        panic!(
            "automatic work did not settle, service {:?}, rows {:?}, canister logs {logs:?}",
            catalogue.service.map(|s| (
                s.state,
                s.jobs_started,
                s.source_calls,
                s.reserved_today,
                s.peak_batch_prepayment
            )),
            catalogue
                .rows
                .iter()
                .map(|row| (&row.id, &row.state))
                .collect::<Vec<_>>()
        );
    };

    write(initial_deadline, 1);
    let initial = read_catalogue().service.unwrap();
    assert!(!initial.enabled);
    assert_eq!(initial.jobs_started, 0);
    assert!(toggle(viewer, true).is_err());
    toggle(controller, true).unwrap();
    assert!(
        call::<Result<(), String>>(
            &pic,
            reviewer,
            controller,
            "prepared_spike_discover",
            encode_args(()).unwrap()
        )
        .is_err()
    );

    let discovering = drive(&|value| {
        value.service.as_ref().is_some_and(|service| {
            service.jobs_started == 1 && service.state == "Checking proposal sources"
        })
    });
    toggle(controller, false).unwrap();
    for _ in 0..8 {
        pic.tick();
    }
    let fenced = read_catalogue();
    assert!(
        fenced.rows.is_empty(),
        "discovery settled after losing its generation"
    );
    let fenced_stats = fenced.service.unwrap();
    assert_eq!(fenced_stats.jobs_started, 1);
    assert_eq!(
        fenced_stats.reserved_today,
        discovering.service.unwrap().reserved_today
    );
    toggle(controller, true).unwrap();

    drive(&|value| {
        value.service.as_ref().is_some_and(|service| {
            service.jobs_started == 3 && service.state == "Checking proposal sources"
        })
    });
    let review = || {
        call::<Result<LiveResponse<LiveReview>, String>>(
            &pic,
            reviewer,
            viewer,
            "review_on_demand",
            encode_one(vec![proposal]).unwrap(),
        )
    };
    assert!(matches!(review(), Err(reason) if reason == "another on-demand request is running"));
    let yielded = drive(&|value| {
        value
            .service
            .as_ref()
            .is_some_and(|service| service.state == "Yielded to interactive review")
    });
    assert!(yielded.rows.iter().all(|row| row.result_sha256.is_none()));
    assert!(review().unwrap().outcome.is_ok());
    pic.advance_time(Duration::from_secs(16));
    let prepared = drive(&|value| value.rows.iter().any(|row| row.result_sha256.is_some()));
    let stats = prepared.service.unwrap();
    assert_eq!(
        stats.jobs_started, 4,
        "discovery and preparation, with one paused attempt and one foreground yield"
    );
    assert!(stats.source_calls > 2);
    assert!(stats.reserved_today <= stats.daily_allowance);
    assert!(stats.observed_cycle_decrease < stats.reserved_today);
    assert!(stats.peak_batch_prepayment > 0);
    println!(
        "Before first publication, {} jobs, {} source calls, {} peak batch prepayment, {} observed cycle decrease, {} accounted cycles.",
        stats.jobs_started,
        stats.source_calls,
        stats.peak_batch_prepayment,
        stats.observed_cycle_decrease,
        stats.reserved_today
    );
    let first = read(&pic, reviewer, viewer, proposal).1;
    assert_eq!(
        read(&pic, reviewer, controller, proposal).1.result_sha256,
        first.result_sha256
    );
    assert_eq!(
        read_catalogue().service.unwrap().source_calls,
        stats.source_calls
    );

    toggle(controller, false).unwrap();
    pic.advance_time(Duration::from_secs(41));
    for _ in 0..4 {
        pic.tick();
    }
    let paused = read_catalogue().service.unwrap();
    assert!(!paused.enabled);
    assert_eq!(paused.jobs_started, 4);
    assert_eq!(
        read(&pic, reviewer, viewer, proposal).1.result,
        first.result
    );

    let extended = initial_deadline + 40;
    write(extended, 1);
    toggle(controller, true).unwrap();
    drive(&|value| {
        value.service.as_ref().is_some_and(|service| {
            service.jobs_started == 5 && service.state == "Checking proposal sources"
        })
    });
    pic.upgrade_canister(
        reviewer,
        reviewer_wasm,
        encode_args(()).unwrap(),
        Some(controller),
    )
    .unwrap();
    let reopened = drive(&|value| {
        value.rows.iter().any(|row| {
            row.observed
                .as_ref()
                .is_some_and(|observed| observed.deadline_seconds == Some(extended))
        })
    });
    let reopened_stats = reopened.service.unwrap();
    assert!(reopened_stats.jobs_started >= 5);
    assert!(
        reopened_stats.reserved_today >= paused.reserved_today,
        "upgrade must keep earlier settled work and interrupted reservations"
    );
    assert_eq!(
        read(&pic, reviewer, viewer, proposal).1.result,
        first.result
    );

    pic.stop_canister(fixture, Some(controller)).unwrap();
    pic.advance_time(Duration::from_secs(41));
    assert_eq!(
        read(&pic, reviewer, viewer, proposal).1.result,
        first.result
    );
    let failed = drive(&|value| {
        value
            .rows
            .iter()
            .any(|row| row.state.starts_with("Refresh failed"))
    });
    let during_outage = failed.rows.iter().find(|row| row.id == proposal).unwrap();
    assert_eq!(during_outage.result_sha256, first.result_sha256);
    assert_eq!(
        during_outage.observed.as_ref().unwrap().deadline_seconds,
        Some(extended)
    );
    pic.start_canister(fixture, Some(controller)).unwrap();
    write(extended, 2);
    pic.advance_time(Duration::from_secs(16));
    let closed = drive(&|value| value.rows.iter().any(|row| row.state == "Voting closed"));
    let retired = closed.rows.iter().find(|row| row.id == proposal).unwrap();
    assert_eq!(retired.observed.as_ref().unwrap().decision_status, 1);
    assert!(retired.result_sha256.is_none());
    assert!(
        read_result(
            &pic,
            reviewer,
            viewer,
            proposal,
            first.result_sha256.unwrap()
        )
        .is_err()
    );
    println!(
        "Automatic schedule prepared and reused one revision, resumed across upgrade, and confirmed closure in {} total jobs.",
        closed.service.unwrap().jobs_started
    );
}

#[test]
#[ignore = "requires disposable PocketIC and the locally built prepared-spike Wasms"]
fn prepared_policy_preserves_accepted_and_intrinsically_limited_bytes() {
    let wasm_path = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
    let gate = firewall_gate();
    let proposal = 990_505;
    let first = gate.proposals.iter().find(|row| row.0 == proposal).unwrap();
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .with_fiduciary_subnet()
        .with_initial_time((SystemTime::now() - Duration::from_secs(60 * 60)).into())
        .build();
    let topology = pic.topology();
    let controller = id(194, 1);
    let viewer = id(194, 2);
    let nns = topology.get_nns().unwrap();
    let governance = pic.create_canister_on_subnet(Some(controller), None, nns);
    let registry = pic.create_canister_on_subnet(Some(controller), None, nns);
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    let source_wasm = std::fs::read(wasm_path.join("nexus_source_fixture.wasm")).unwrap();
    let delayed_registry =
        std::env::var_os("PREPARED_DELAYED_REGISTRY_WASM").map(|path| std::fs::read(path).unwrap());
    for source in [governance, registry] {
        pic.add_cycles(source, 10_000_000_000_000);
        pic.install_canister(
            source,
            if source == registry {
                delayed_registry.as_ref().unwrap_or(&source_wasm).clone()
            } else {
                source_wasm.clone()
            },
            encode_args(()).unwrap(),
            Some(controller),
        );
    }
    let candidate = std::fs::read(wasm_path.join("nexus_reviewer.wasm")).unwrap();
    let previous =
        std::env::var_os("PREPARED_POLICY_PREVIOUS_WASM").map(|path| std::fs::read(path).unwrap());
    pic.add_cycles(reviewer, 10_000_000_000_000);
    pic.install_canister(
        reviewer,
        previous.clone().unwrap_or_else(|| candidate.clone()),
        encode_one(Some(Sources {
            governance,
            registry,
        }))
        .unwrap(),
        Some(controller),
    );
    let deadline = pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000 + 6 * 3600;
    call::<()>(
        &pic,
        governance,
        controller,
        "enable_demo_listing",
        encode_args(()).unwrap(),
    );
    let instruction = ProposalInfo {
        id: Some(ProposalId { id: proposal }),
        status: 1,
        reward_status: Some(1),
        deadline_timestamp_seconds: Some(deadline),
        executed_timestamp_seconds: 0,
        failed_timestamp_seconds: None,
        decided_timestamp_seconds: None,
        topic: 3,
        proposal_timestamp_seconds: deadline - 6 * 3600,
        proposal: Some(Proposal {
            title: Some("Initial Firewall title".into()),
            summary: "Synthetic exact-pin policy qualification.".into(),
            action: Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: first.1,
                payload: first.2.clone(),
            })),
        }),
    };
    call::<()>(
        &pic,
        governance,
        controller,
        "set_demo_proposal",
        encode_args((proposal, encode_one(Some(instruction)).unwrap())).unwrap(),
    );
    call::<()>(
        &pic,
        registry,
        controller,
        "prepare_direct_registry",
        encode_args(()).unwrap(),
    );
    let change_rules = |pic: &PocketIc, rules: Option<Vec<u8>>| {
        call::<()>(
            pic,
            registry,
            controller,
            "set_direct_registry_record",
            encode_args(("firewall_rules_replica_nodes", rules)).unwrap(),
        )
    };
    change_rules(&pic, Some(gate.replica));
    let tick = |pic: &PocketIc| {
        call::<Result<(), String>>(
            pic,
            reviewer,
            controller,
            "prepared_spike_tick",
            encode_args(()).unwrap(),
        )
    };
    let basis = |pic: &PocketIc| {
        catalogue(pic, reviewer, viewer)
            .1
            .rows
            .into_iter()
            .find(|row| row.id == proposal)
            .unwrap()
            .evidence_basis
            .unwrap()
    };
    let hash = |snapshot: &PreparedSnapshot| {
        let (_, _, response, _): (
            u16,
            Sources,
            LiveResponse<PreparedFirewallResult>,
            Option<Vec<PreparedSourceReply>>,
        ) = candid::decode_args(snapshot.result.as_ref().unwrap()).unwrap();
        response
            .outcome
            .unwrap()
            .projection
            .and_then(Result::ok)
            .map(|row| row.result_hash)
    };

    call::<Result<(), String>>(
        &pic,
        reviewer,
        controller,
        "prepared_spike_discover",
        encode_args(()).unwrap(),
    )
    .unwrap();
    if let Some(delay_wasm) = delayed_registry {
        let relay = pic.create_canister_on_subnet(
            Some(controller),
            None,
            topology.get_fiduciary().unwrap(),
        );
        pic.add_cycles(relay, 10_000_000_000_000);
        pic.install_canister(
            relay,
            delay_wasm,
            encode_args(()).unwrap(),
            Some(controller),
        );
        let configure = |delay| {
            call::<()>(
                &pic,
                registry,
                controller,
                "configure_pipeline_delay",
                encode_args((relay, vec![1_u64, 1, 1, 1, 1, 1, delay])).unwrap(),
            );
        };
        let drive_tick = || {
            let ingress = pic
                .submit_call(
                    reviewer,
                    controller,
                    "prepared_spike_tick",
                    encode_args(()).unwrap(),
                )
                .unwrap();
            let reply = (0..160)
                .find_map(|_| {
                    pic.advance_time(Duration::from_millis(250));
                    pic.tick();
                    pic.ingress_status(ingress.clone())
                })
                .expect("bounded qualification ingress")
                .unwrap();
            decode_one::<Result<(), String>>(&reply).unwrap().unwrap();
        };
        configure(12_000);
        drive_tick();
        let (_, partial) = read(&pic, reviewer, viewer, proposal);
        let original_pin = basis(&pic).registry_version.unwrap();
        assert_eq!(partial.state, "Prepared · Firewall comparison unavailable");
        assert!(hash(&partial).is_none());
        assert_ne!(basis(&pic).refresh_after_ns, u64::MAX);

        configure(1);
        change_rules(&pic, Some(gate.refreshed_replica));
        pic.advance_time(Duration::from_secs(16 * 60));
        drive_tick();
        let (_, recovered) = read(&pic, reviewer, viewer, proposal);
        assert!(
            hash(&recovered).is_some(),
            "the original rule record satisfies the instruction"
        );
        assert_ne!(recovered.result_sha256, partial.result_sha256);
        assert_eq!(basis(&pic).registry_version, Some(original_pin));
        assert_eq!(basis(&pic).refresh_after_ns, u64::MAX);
        let (_, _, response, _): (
            u16,
            Sources,
            LiveResponse<PreparedFirewallResult>,
            Option<Vec<PreparedSourceReply>>,
        ) = candid::decode_args(recovered.result.as_ref().unwrap()).unwrap();
        assert_eq!(response.registry_version, Some(original_pin));
        assert!(response.receipts.iter().all(|row| row.reject.is_none()));

        change_rules(&pic, None);
        pic.advance_time(Duration::from_secs(16 * 60));
        drive_tick();
        let (_, retained) = read(&pic, reviewer, viewer, proposal);
        assert_eq!(retained.result, recovered.result);
        assert_eq!(retained.source_calls, recovered.source_calls + 1);
        assert_eq!(basis(&pic).registry_version, Some(original_pin));
        println!(
            "Transient Registry timeout recovered at original pin {original_pin}; newer Registry changes kept the accepted bytes."
        );
        return;
    }
    tick(&pic).unwrap();
    let prepared = catalogue(&pic, reviewer, viewer).1.rows;
    let initial = prepared
        .iter()
        .find(|row| row.id == proposal)
        .expect("configured Firewall proposal discovered");
    assert!(
        initial.result_sha256.is_some(),
        "initial preparation: {}",
        initial.state
    );
    let (_, older) = read(&pic, reviewer, viewer, proposal);
    assert!(hash(&older).is_some());
    let original_basis = basis(&pic);
    let first_pin = original_basis.registry_version.unwrap();

    if previous.is_some() {
        assert_ne!(original_basis.refresh_after_ns, u64::MAX);
        pic.upgrade_canister(
            reviewer,
            candidate.clone(),
            encode_args(()).unwrap(),
            Some(controller),
        )
        .unwrap();
        assert_eq!(
            read(&pic, reviewer, viewer, proposal).1.result,
            older.result
        );
    } else {
        assert_eq!(original_basis.refresh_after_ns, u64::MAX);
    }

    let replace = |pic: &PocketIc, update: &dyn Fn(&mut ProposalInfo)| {
        let bytes = pic
            .query_call(
                governance,
                viewer,
                "get_proposal_info",
                encode_one(proposal).unwrap(),
            )
            .unwrap();
        let mut info = decode_one::<Option<ProposalInfo>>(&bytes).unwrap().unwrap();
        update(&mut info);
        call::<()>(
            pic,
            governance,
            controller,
            "set_demo_proposal",
            encode_args((proposal, encode_one(Some(info)).unwrap())).unwrap(),
        );
    };

    change_rules(&pic, None);
    replace(&pic, &|info| {
        info.proposal.as_mut().unwrap().title = Some("Edited title".into());
        info.deadline_timestamp_seconds = Some(deadline + 600);
    });
    pic.advance_time(Duration::from_secs(16 * 60));
    pic.stop_canister(registry, Some(controller)).unwrap();
    tick(&pic).unwrap();
    let (_, unchanged) = read(&pic, reviewer, viewer, proposal);
    assert_eq!(unchanged.result, older.result);
    assert_eq!(unchanged.result_sha256, older.result_sha256);
    assert_eq!(unchanged.source_calls - older.source_calls, 1);
    assert_eq!(
        unchanged.observed.unwrap().deadline_seconds,
        Some(deadline + 600)
    );
    assert_eq!(basis(&pic).registry_version, Some(first_pin));
    assert_eq!(basis(&pic).prepared_at_ns, original_basis.prepared_at_ns);

    pic.start_canister(registry, Some(controller)).unwrap();
    replace(&pic, &|info| {
        let alternative = gate.proposals.iter().find(|row| row.0 == 990_501).unwrap();
        info.proposal.as_mut().unwrap().action =
            Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: alternative.1,
                payload: alternative.2.clone(),
            }));
    });
    tick(&pic).unwrap();
    assert!(
        catalogue(&pic, reviewer, viewer)
            .1
            .rows
            .into_iter()
            .find(|row| row.id == proposal)
            .unwrap()
            .result_sha256
            .is_none()
    );
    tick(&pic).unwrap();
    let incomplete = catalogue(&pic, reviewer, viewer).1.rows;
    let next = incomplete.iter().find(|row| row.id == proposal).unwrap();
    assert!(
        next.result_sha256.is_some(),
        "incomplete preparation: {}",
        next.state
    );
    let (_, partial) = read(&pic, reviewer, viewer, proposal);
    assert!(partial.result.is_some() && hash(&partial).is_none());
    assert_ne!(partial.result_sha256, older.result_sha256);
    assert_eq!(basis(&pic).registry_version, Some(first_pin + 1));

    change_rules(&pic, Some(gate.refreshed_replica));
    pic.advance_time(Duration::from_secs(16 * 60));
    tick(&pic).unwrap();
    let (_, retried) = read(&pic, reviewer, viewer, proposal);
    assert_eq!(retried.source_calls, partial.source_calls + 1);
    assert_eq!(retried.result, partial.result);
    assert_eq!(basis(&pic).registry_version, Some(first_pin + 1));

    if let Some(previous) = previous {
        pic.upgrade_canister(
            reviewer,
            previous,
            encode_args(()).unwrap(),
            Some(controller),
        )
        .unwrap();
        assert_eq!(
            read(&pic, reviewer, viewer, proposal).1.result,
            partial.result
        );
        pic.upgrade_canister(
            reviewer,
            candidate,
            encode_args(()).unwrap(),
            Some(controller),
        )
        .unwrap();
        assert_eq!(
            read(&pic, reviewer, viewer, proposal).1.result,
            partial.result
        );
    }

    replace(&pic, &|info| {
        info.status = 2;
        info.reward_status = Some(2);
        info.deadline_timestamp_seconds =
            Some(pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000);
    });
    tick(&pic).unwrap();
    let closed = catalogue(&pic, reviewer, viewer)
        .1
        .rows
        .into_iter()
        .find(|row| row.id == proposal)
        .unwrap();
    assert_eq!(closed.state, "Voting closed");
    assert!(closed.result_sha256.is_none());
    assert!(
        read_result(
            &pic,
            reviewer,
            viewer,
            proposal,
            partial.result_sha256.unwrap()
        )
        .is_err()
    );
    println!(
        "Retained the accepted Registry {first_pin} revision through title, deadline and Registry changes; kept intrinsically limited evidence at {} without another Registry call and retired it on confirmed closure.",
        first_pin + 1
    );
}

#[test]
#[ignore = "requires the canonical prepared Reviewer and exact Inspector and Nexus Wasms"]
fn prepared_release_packages_use_canonical_sources_and_approved_framing() {
    let wasm_path = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
    let release = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
    let mut pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .with_initial_time((SystemTime::now() - Duration::from_secs(1)).into())
        .build();
    let controller = id(195, 1);
    let viewer = id(195, 2);
    let app = pic.topology().get_app_subnets()[0];
    let reviewer = pic.create_canister_on_subnet(Some(controller), None, app);
    let inspector = pic.create_canister_on_subnet(Some(controller), None, app);
    let host = pic.create_canister_on_subnet(Some(controller), None, app);
    let previous_host = pic.create_canister_on_subnet(Some(controller), None, app);
    let sources = Sources::canonical();
    // The canonical NNS IDs exist only inside this disposable replica.
    let fixture = std::fs::read(wasm_path.join("nexus_source_fixture.wasm")).unwrap();
    for source in [sources.governance, sources.registry] {
        assert_eq!(
            pic.create_canister_with_id(Some(controller), None, source)
                .unwrap(),
            source
        );
        pic.install_canister(
            source,
            fixture.clone(),
            encode_args(()).unwrap(),
            Some(controller),
        );
    }
    let packages = [
        (
            "reviewer.wasm.gz",
            reviewer,
            encode_one(None::<Sources>).unwrap(),
        ),
        ("inspector.wasm.gz", inspector, encode_args(()).unwrap()),
        ("host.wasm.gz", host, encode_args(()).unwrap()),
    ];
    let status =
        |pic: &PocketIc, canister| pic.canister_status(canister, Some(controller)).unwrap();
    let upgrade = |pic: &PocketIc, canister, bytes: Vec<u8>| {
        let before = status(pic, canister).module_hash;
        for attempt in 0..=6 {
            match pic.upgrade_canister(
                canister,
                bytes.clone(),
                encode_args(()).unwrap(),
                Some(controller),
            ) {
                Ok(()) => return,
                Err(error)
                    if error.error_code == pocket_ic::ErrorCode::CanisterInstallCodeRateLimited
                        && attempt < 6 =>
                {
                    assert_eq!(status(pic, canister).module_hash, before);
                    for _ in 0..20 {
                        pic.tick();
                    }
                }
                Err(error) => panic!("upgrade {canister}: {error:?}"),
            }
        }
    };
    let replace_package = |pic: &PocketIc, canister, bytes: Vec<u8>| {
        let previous_settings = status(pic, canister).settings;
        let digest = sha256(&bytes).to_vec();
        if canister == reviewer {
            // A successful stop drains callbacks from both scheduled and
            // interactive reviews before the Reviewer module is replaced.
            pic.stop_canister(reviewer, Some(controller)).unwrap();
            assert!(
                pic.query_call(
                    reviewer,
                    viewer,
                    "prepared_catalogue",
                    encode_args(()).unwrap()
                )
                .is_err()
            );
        }
        upgrade(pic, canister, bytes);
        let installed = status(pic, canister);
        assert_eq!(installed.module_hash, Some(digest));
        assert_eq!(
            encode_one(installed.settings).unwrap(),
            encode_one(previous_settings).unwrap(),
        );
        if canister == reviewer {
            pic.start_canister(reviewer, Some(controller)).unwrap();
        }
    };
    let rollback = release.join("rollback");
    for (file, canister, init) in &packages {
        let predecessor = std::fs::read(rollback.join(file)).unwrap();
        let digest = sha256(&predecessor).to_vec();
        pic.install_canister(*canister, predecessor, init.clone(), Some(controller));
        assert_eq!(status(&pic, *canister).module_hash, Some(digest));
    }
    let legacy_status = |pic: &PocketIc| {
        let registry = call::<Result<nexus_reviewer::RegistryStatus, String>>(
            pic,
            reviewer,
            controller,
            "registry_status",
            encode_args(()).unwrap(),
        )
        .unwrap();
        let mut collector = call::<Result<nexus_reviewer::CollectionStatus, String>>(
            pic,
            reviewer,
            controller,
            "collection_status",
            encode_args(()).unwrap(),
        )
        .unwrap();
        assert!(!collector.enabled && collector.in_flight.is_none());
        let pages = collector.allocated_pages;
        assert_eq!(
            status(pic, reviewer).memory_metrics.stable_memory_size,
            candid::Nat::from(pages * 65_536)
        );
        // This public field reports total stable memory, including the prepared service.
        collector.allocated_pages = 0;
        (encode_args((registry, collector)).unwrap(), pages)
    };
    let (legacy_checkpoint, predecessor_pages) = legacy_status(&pic);
    let predecessor = std::fs::read(rollback.join("host.wasm.gz")).unwrap();
    let digest = sha256(&predecessor).to_vec();
    pic.install_canister(
        previous_host,
        predecessor,
        encode_args(()).unwrap(),
        Some(controller),
    );
    assert_eq!(status(&pic, previous_host).module_hash, Some(digest));
    let tracker = std::env::var_os("PREPARED_JUPITER_TRACKER_WASM").map(|path| {
        let wasm = std::fs::read(path).unwrap();
        let digest = sha256(&wasm);
        // Frozen reviewed gallery package. Its Tracker assets were compared
        // with the owner-installed production frontend independently.
        assert_eq!(
            digest.map(|byte| format!("{byte:02x}")).concat(),
            "b6c9ddcb37d00547d03f9c0bab268f0537dbb1404297c7a19ab365410f7fe7d9"
        );
        let canister = pic.create_canister_on_subnet(Some(controller), None, app);
        pic.install_canister(canister, wasm, encode_args(()).unwrap(), Some(controller));
        assert_eq!(status(&pic, canister).module_hash, Some(digest.to_vec()));
        canister
    });
    for (file, canister, _) in &packages {
        let candidate = std::fs::read(release.join(file)).unwrap();
        replace_package(&pic, *canister, candidate);
    }
    let (upgraded_legacy, upgraded_pages) = legacy_status(&pic);
    assert_eq!(upgraded_legacy, legacy_checkpoint);
    assert!((predecessor_pages..=predecessor_pages + 256).contains(&upgraded_pages));
    let (_, initial) = catalogue(&pic, reviewer, viewer);
    assert!(initial.rows.is_empty() && initial.scanned_at_ns.is_none());
    let initial_schedule = initial.service.unwrap();
    assert!(!initial_schedule.enabled);
    assert_eq!(initial_schedule.jobs_started, 0);
    assert_eq!(initial_schedule.source_calls, 0);
    for method in ["prepared_spike_discover", "prepared_spike_tick"] {
        assert!(
            pic.update_call(reviewer, controller, method, encode_args(()).unwrap())
                .is_err()
        );
    }
    let schedule = |pic: &PocketIc, caller, enabled| {
        call::<Result<(), String>>(
            pic,
            reviewer,
            caller,
            "set_prepared_schedule",
            encode_one(enabled).unwrap(),
        )
    };
    assert!(schedule(&pic, viewer, true).is_err());

    let gate = firewall_gate();
    let proposal = 990_505;
    let proposals = gate
        .proposals
        .into_iter()
        .filter(|row| row.0 == proposal)
        .collect::<Vec<_>>();
    let deadline = pic.get_time().as_nanos_since_unix_epoch() / 1_000_000_000 + 300;
    for source in [sources.governance, sources.registry] {
        call::<()>(
            &pic,
            source,
            controller,
            "prepare_certified_firewall_gate",
            encode_args((&proposals, &gate.replica, &gate.global, deadline)).unwrap(),
        );
    }
    schedule(&pic, controller, true).unwrap();
    let mut prepared = false;
    for _ in 0..60 {
        pic.advance_time(Duration::from_millis(100));
        pic.tick();
        if catalogue(&pic, reviewer, viewer)
            .1
            .rows
            .iter()
            .any(|row| row.result_sha256.is_some())
        {
            prepared = true;
            break;
        }
    }
    assert!(
        prepared,
        "canonical source fixture did not produce a result"
    );
    let (_, snapshot) = read(&pic, reviewer, viewer, proposal);
    let (_, observed, response, _): (
        u16,
        Sources,
        LiveResponse<PreparedFirewallResult>,
        Option<Vec<PreparedSourceReply>>,
    ) = candid::decode_args(snapshot.result.as_ref().unwrap()).unwrap();
    assert_eq!(observed.registry, sources.registry);
    assert_eq!(observed.governance, sources.governance);
    assert!(response.outcome.unwrap().projection.unwrap().is_ok());
    schedule(&pic, controller, false).unwrap();

    let check_delivery = |pic: &mut PocketIc, mode| {
        let gateway = pic.make_live(None);
        let script = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../web/verify-prepared-overview-package.mjs");
        let mut command = std::process::Command::new("node");
        command.arg(script).args([
            gateway.as_str(),
            &inspector.to_text(),
            &host.to_text(),
            "s34gv-3qaaa-aaaar-qcifa-cai",
            "https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net",
            "https://mepoc-vyaaa-aaaas-am2cq-cai.icp.net",
            mode,
            &pic.get_time().as_nanos_since_unix_epoch().to_string(),
            &previous_host.to_text(),
        ]);
        if let Some(tracker) = tracker {
            command.arg(tracker.to_text());
        }
        let result = command.status().unwrap();
        pic.stop_live();
        assert!(result.success(), "certified frontend delivery for {mode}");
    };
    check_delivery(&mut pic, "candidate");

    for (file, canister, _) in packages.iter().rev() {
        let predecessor = std::fs::read(rollback.join(file)).unwrap();
        replace_package(&pic, *canister, predecessor);
    }
    let (restored_legacy, rollback_pages) = legacy_status(&pic);
    assert_eq!(restored_legacy, legacy_checkpoint);
    assert!((upgraded_pages..=predecessor_pages + 256).contains(&rollback_pages));
    println!(
        "Legacy Registry and collector checkpoint preserved while disabled. Stable pages before/upgrade/rollback: {predecessor_pages}/{upgraded_pages}/{rollback_pages}."
    );
    check_delivery(&mut pic, "rollback");

    let reviewer_candidate = std::fs::read(release.join("reviewer.wasm.gz")).unwrap();
    replace_package(&pic, reviewer, reviewer_candidate);
    let (_, resumed) = read(&pic, reviewer, viewer, proposal);
    assert_eq!(resumed.result, snapshot.result);
    assert!(!catalogue(&pic, reviewer, viewer).1.service.unwrap().enabled);
    println!(
        "Restored the exact three predecessors in reverse order. Stopped and restarted Reviewer for every module replacement, and recovered the paused prepared result after re-upgrading Reviewer."
    );
}

struct PreparedPilot {
    pic: PocketIc,
    controller: Principal,
    viewer: Principal,
    reviewer: Principal,
    sources: Sources,
}

impl PreparedPilot {
    fn start() -> Self {
        let fixture = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
        Self::start_with_fixture(std::fs::read(fixture.join("nexus_source_fixture.wasm")).unwrap())
    }

    fn start_with_fixture(wasm: Vec<u8>) -> Self {
        let release = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
        Self::install(wasm, &release)
    }

    fn install(wasm: Vec<u8>, release: &Path) -> Self {
        Self::install_on_subnet(wasm, release, false)
    }

    fn install_on_subnet(wasm: Vec<u8>, release: &Path, fiduciary: bool) -> Self {
        let now = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .unwrap()
            .as_secs();
        let start = SystemTime::UNIX_EPOCH + Duration::from_secs(now / 86_400 * 86_400 + 60);
        let builder = PocketIcBuilder::new()
            .with_nns_subnet()
            .with_initial_time(start.into());
        let pic = if fiduciary {
            builder.with_fiduciary_subnet()
        } else {
            builder.with_application_subnet()
        }
        .build();
        let controller = id(196, 1);
        let viewer = id(196, 2);
        let sources = Sources::canonical();
        for canister in [sources.governance, sources.registry] {
            pic.create_canister_with_id(Some(controller), None, canister)
                .unwrap();
            pic.install_canister(
                canister,
                wasm.clone(),
                encode_args(()).unwrap(),
                Some(controller),
            );
        }
        call::<()>(
            &pic,
            sources.governance,
            controller,
            "enable_demo_listing",
            encode_args(()).unwrap(),
        );
        call::<()>(
            &pic,
            sources.registry,
            controller,
            "prepare_direct_registry",
            encode_args(()).unwrap(),
        );

        let subnet = if fiduciary {
            pic.topology().get_fiduciary().unwrap()
        } else {
            pic.topology().get_app_subnets()[0]
        };
        let reviewer = pic.create_canister_on_subnet(Some(controller), None, subnet);
        let candidate = std::fs::read(release.join("reviewer.wasm.gz")).unwrap();
        let identity = sha256(&candidate).to_vec();
        pic.install_canister(
            reviewer,
            candidate,
            encode_one(None::<Sources>).unwrap(),
            Some(controller),
        );
        assert_eq!(
            pic.canister_status(reviewer, Some(controller))
                .unwrap()
                .module_hash,
            Some(identity)
        );
        Self {
            pic,
            controller,
            viewer,
            reviewer,
            sources,
        }
    }

    fn upgrade_from_release(&self, release: &Path) {
        let wasm = std::fs::read(release.join("reviewer.wasm.gz")).unwrap();
        let digest = sha256(&wasm).to_vec();
        self.pic
            .stop_canister(self.reviewer, Some(self.controller))
            .unwrap();
        self.pic
            .upgrade_canister(
                self.reviewer,
                wasm,
                encode_args(()).unwrap(),
                Some(self.controller),
            )
            .unwrap();
        self.pic
            .start_canister(self.reviewer, Some(self.controller))
            .unwrap();
        assert_eq!(
            self.pic
                .canister_status(self.reviewer, Some(self.controller))
                .unwrap()
                .module_hash,
            Some(digest),
        );
    }

    fn now(&self) -> u64 {
        self.pic.get_time().as_nanos_since_unix_epoch()
    }

    fn catalogue(&self) -> PreparedCatalogue {
        catalogue(&self.pic, self.reviewer, self.viewer).1
    }

    fn schedule(&self, enabled: bool) {
        call::<Result<(), String>>(
            &self.pic,
            self.reviewer,
            self.controller,
            "set_prepared_schedule",
            encode_one(enabled).unwrap(),
        )
        .unwrap();
    }

    fn start_bounded(
        &self,
        caller: Principal,
        seconds: u64,
        allowance: u128,
    ) -> Result<(), String> {
        call(
            &self.pic,
            self.reviewer,
            caller,
            "start_prepared_pilot",
            encode_args((seconds, allowance)).unwrap(),
        )
    }

    fn bounded_stop(&self, reason: &str) -> PreparedCatalogue {
        (0..25)
            .find_map(|_| {
                self.pic.advance_time(Duration::from_secs(1));
                let catalogue = self.tick_to_settlement();
                let service = catalogue.service.as_ref().unwrap();
                (!service.enabled && service.state == reason).then_some(catalogue)
            })
            .expect("bounded pilot stopped")
    }

    fn proposal(
        &self,
        proposal: u64,
        function: i32,
        payload: Vec<u8>,
        status: i32,
        reward: i32,
        deadline: u64,
    ) {
        self.proposal_with_action(
            proposal,
            Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: function,
                payload,
            })),
            status,
            Some(reward),
            Some(deadline),
        );
    }

    fn proposal_with_action(
        &self,
        proposal: u64,
        action: Option<Action>,
        status: i32,
        reward: Option<i32>,
        deadline: Option<u64>,
    ) {
        let now = self.now() / 1_000_000_000;
        let info = ProposalInfo {
            id: Some(ProposalId { id: proposal }),
            status,
            reward_status: reward,
            deadline_timestamp_seconds: deadline,
            executed_timestamp_seconds: if status == 4 { now - 1 } else { 0 },
            failed_timestamp_seconds: None,
            decided_timestamp_seconds: None,
            topic: 3,
            proposal_timestamp_seconds: now / 86_400 * 86_400,
            proposal: Some(Proposal {
                title: Some(format!("Disposable pilot proposal #{proposal}")),
                summary: "Synthetic inputs for scheduled preparation qualification.".into(),
                action,
            }),
        };
        call::<()>(
            &self.pic,
            self.sources.governance,
            self.controller,
            "set_demo_proposal",
            encode_args((proposal, encode_one(Some(info)).unwrap())).unwrap(),
        );
    }

    fn tick_to_settlement(&self) -> PreparedCatalogue {
        // Dispatch a due timer without advancing the clock across its source awaits.
        for _ in 0..4 {
            self.pic.tick();
        }
        for _ in 0..120 {
            let catalogue = self.catalogue();
            if catalogue.service.as_ref().unwrap().state != "Checking proposal sources" {
                return catalogue;
            }
            for _ in 0..4 {
                self.pic.tick();
            }
        }
        panic!("scheduled job failed to settle within the simulated round bound");
    }

    fn stable_bytes(&self) -> u64 {
        self.pic
            .canister_status(self.reviewer, Some(self.controller))
            .unwrap()
            .memory_metrics
            .stable_memory_size
            .0
            .try_into()
            .unwrap()
    }

    fn seed_mixed_workload(&self) -> (Vec<u8>, Vec<u8>, u64) {
        let gate = firewall_gate();
        let firewall_payload = gate
            .proposals
            .into_iter()
            .find(|row| row.0 == 990_505)
            .unwrap()
            .2;
        call::<()>(
            &self.pic,
            self.sources.registry,
            self.controller,
            "set_direct_registry_record",
            encode_args(("firewall_rules_replica_nodes", Some(gate.replica))).unwrap(),
        );
        if std::env::var_os("PREPARED_PROFILE_WITH_UNAVAILABLE_LOCATION").is_none() {
            let center = pb::dc::v1::DataCenterRecord {
                id: "example".into(),
                region: "EU,GB,London".into(),
                owner: "Fixture owner".into(),
                gps: Some(pb::dc::v1::Gps {
                    latitude: 51.5,
                    longitude: -0.1,
                }),
            };
            call::<()>(
                &self.pic,
                self.sources.registry,
                self.controller,
                "set_direct_registry_record",
                encode_args(("data_center_record_example", Some(center.encode_to_vec()))).unwrap(),
            );
        }
        if let Some(size) = std::env::var("PREPARED_PROFILE_PADDED_RECORD_BYTES")
            .ok()
            .map(|size| size.parse::<usize>().expect("record padding in bytes"))
        {
            let node = pb::node::v1::NodeRecord {
                node_operator_id: id(23, 1).as_slice().to_vec(),
                hostos_version_id: Some("x".repeat(size)),
                ..Default::default()
            };
            call::<()>(
                &self.pic,
                self.sources.registry,
                self.controller,
                "set_direct_registry_record",
                encode_args((
                    format!("node_record_{}", id(21, 3)),
                    Some(node.encode_to_vec()),
                ))
                .unwrap(),
            );
        }
        let membership_payload = PreparedPilot::membership_payload();
        let deadline = self.now() / 1_000_000_000 + 2 * 86_400;
        for proposal in 1000..1008 {
            let (function, payload) = if proposal % 2 == 0 {
                (31, &membership_payload)
            } else {
                (25, &firewall_payload)
            };
            self.proposal(proposal, function, payload.clone(), 1, 1, deadline);
        }
        (membership_payload, firewall_payload, deadline)
    }

    fn membership_payload() -> Vec<u8> {
        encode_one(Change {
            subnet_id: id(22, 0),
            node_ids_add: vec![id(21, 1201)],
            node_ids_remove: vec![id(21, 1)],
        })
        .unwrap()
    }
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_reuses_capacity_after_successive_voting_closures() {
    let pilot = PreparedPilot::start();
    let (membership, firewall, deadline) = pilot.seed_mixed_workload();
    let initial_stable = pilot.stable_bytes();
    pilot
        .start_bounded(pilot.controller, 1_800, 500_000_000_000)
        .unwrap();
    let settle_until = |check: &dyn Fn(&PreparedCatalogue) -> bool| {
        (0..36)
            .find_map(|_| {
                pilot.pic.advance_time(Duration::from_secs(5));
                let catalogue = pilot.tick_to_settlement();
                assert!(catalogue.rows.len() <= 8);
                check(&catalogue).then_some(catalogue)
            })
            .expect("the catalogue reached the requested state")
    };
    let full = settle_until(&|catalogue| {
        catalogue.rows.len() == 8 && catalogue.rows.iter().all(|row| row.result_sha256.is_some())
    });
    let prepared = |catalogue: &PreparedCatalogue| {
        catalogue
            .rows
            .iter()
            .filter(|row| row.result_sha256.is_some())
            .map(|row| {
                let (_, snapshot) = read(&pilot.pic, pilot.reviewer, pilot.viewer, row.id);
                (
                    row.id,
                    snapshot.result_sha256.unwrap(),
                    snapshot.result.unwrap(),
                )
            })
            .collect::<Vec<_>>()
    };
    let mut active = prepared(&full);
    let warm_stable = pilot.stable_bytes();
    let mut cohorts = Vec::new();
    let proposal = |id, decision, reward, deadline| {
        let (function, payload) = if id % 2 == 0 {
            (31, &membership)
        } else {
            (25, &firewall)
        };
        pilot.proposal(id, function, payload.clone(), decision, reward, deadline);
    };
    for start in [1004, 1008, 1012] {
        let expiring = start..start + 4;
        let fresh = start + 4..start + 8;
        let now = pilot.now() / 1_000_000_000;
        for id in expiring.clone() {
            proposal(id, 2, 2, now - 1);
        }
        let pinned = active.iter().find(|(id, _, _)| *id == 1000).unwrap();
        let readers_ready = std::sync::Barrier::new(5);
        let closed = std::thread::scope(|scope| {
            let readers = [3, 4, 5, 6].map(|viewer| {
                let pilot = &pilot;
                let readers_ready = &readers_ready;
                scope.spawn(move || {
                    readers_ready.wait();
                    let reply = read_result(
                        &pilot.pic,
                        pilot.reviewer,
                        id(196, viewer),
                        pinned.0,
                        pinned.1,
                    )
                    .unwrap();
                    assert!(reply.certificate.is_some());
                    let result: PreparedSnapshot = decode_one(&reply.snapshot_bytes).unwrap();
                    assert_eq!(result.result_sha256, Some(pinned.1));
                    assert_eq!(result.result.as_ref(), Some(&pinned.2));
                })
            });
            readers_ready.wait();
            let closed = settle_until(&|catalogue| {
                expiring.clone().all(|id| {
                    catalogue.rows.iter().any(|row| {
                        row.id == id && row.state == "Voting closed" && row.result_sha256.is_none()
                    })
                })
            });
            for reader in readers {
                reader.join().unwrap();
            }
            closed
        });
        let siblings = prepared(&closed);
        let expected = active
            .iter()
            .filter(|(id, _, _)| !expiring.contains(id))
            .cloned()
            .collect::<Vec<_>>();
        assert_eq!(siblings, expected);
        for (proposal, digest, _) in active.iter().filter(|(id, _, _)| expiring.contains(id)) {
            assert!(
                read_result(&pilot.pic, pilot.reviewer, pilot.viewer, *proposal, *digest).is_err()
            );
        }

        // Keep the original siblings in the source fixture's own bounded store.
        for id in 1000..1004 {
            proposal(id, 1, 1, deadline);
        }
        for id in fresh.clone() {
            proposal(id, 1, 1, deadline);
        }
        let replenished = settle_until(&|catalogue| {
            catalogue.rows.len() == 8
                && catalogue.rows.iter().all(|row| row.result_sha256.is_some())
                && fresh
                    .clone()
                    .all(|id| catalogue.rows.iter().any(|row| row.id == id))
        });
        active = prepared(&replenished);
        assert_eq!(
            active
                .iter()
                .filter(|(id, _, _)| *id < 1004)
                .cloned()
                .collect::<Vec<_>>(),
            expected
        );
        assert!(
            replenished
                .rows
                .iter()
                .all(|row| !expiring.contains(&row.id))
        );
        assert_eq!(pilot.stable_bytes(), warm_stable);
        cohorts.push(serde_json::json!({
            "retired": expiring.collect::<Vec<_>>(),
            "replacement": fresh.collect::<Vec<_>>(),
            "retainedLogicalBytes": siblings.iter().map(|(_, _, bytes)| bytes.len()).sum::<usize>(),
            "refilledLogicalBytes": active.iter().map(|(_, _, bytes)| bytes.len()).sum::<usize>(),
        }));
    }
    pilot.schedule(false);
    println!(
        "PREPARED_CAPACITY {}",
        serde_json::json!({
            "initialAllocatedStableBytes": initial_stable,
            "allocatedStableBytesAfterWarmup": warm_stable,
            "allocatedStableBytesAfterReplacements": pilot.stable_bytes(),
            "replacementCohorts": cohorts,
            "preservedOriginalResults": 4,
            "concurrentSiblingReads": 12,
        })
    );
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_paginates_and_preserves_results_when_a_continuation_fails() {
    let pilot = PreparedPilot::start();
    let deadline = pilot.now() / 1_000_000_000 + 3_600;
    let membership = PreparedPilot::membership_payload();
    pilot.proposal(1000, 31, membership.clone(), 1, 1, deadline);
    pilot
        .start_bounded(pilot.controller, 600, 500_000_000_000)
        .unwrap();
    let initially_ready = (0..24).any(|_| {
        pilot.pic.advance_time(Duration::from_secs(5));
        pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.result_sha256.is_some())
    });
    assert!(initially_ready);
    let (_, original) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    let previous_scan = pilot.catalogue().scanned_at_ns.unwrap();

    let configure = |reject_at| {
        call::<()>(
            &pilot.pic,
            pilot.sources.governance,
            pilot.controller,
            "configure_demo_pagination",
            encode_args((2u32, reject_at)).unwrap(),
        );
    };
    configure(Some(1003u64));
    pilot.proposal(1001, 31, membership, 1, 1, deadline);
    let expired = pilot.now() / 1_000_000_000 - 1;
    for (proposal, decision, reward) in [(1002, 1, 1), (1003, 1, 2), (1004, 4, 1)] {
        pilot.proposal_with_action(
            proposal,
            Some(Action::Motion {
                motion_text: "Synthetic pagination marker".into(),
            }),
            decision,
            Some(reward),
            Some(if reward == 2 { expired } else { deadline }),
        );
    }
    let partial = (0..32)
        .find_map(|_| {
            pilot.pic.advance_time(Duration::from_secs(5));
            let current = pilot.tick_to_settlement();
            (current.scanned_at_ns > Some(previous_scan)).then_some(current)
        })
        .expect("a new discovery published its partial coverage");
    assert!(!partial.complete_discovery);
    let partial_coverage = partial.coverage.as_ref().unwrap();
    assert!(!partial_coverage.source_issues.is_empty());
    assert!((2..5).contains(&partial_coverage.proposals_observed));
    assert_eq!(
        partial.rows.iter().map(|row| row.id).collect::<Vec<_>>(),
        [1000]
    );
    assert_eq!(
        read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000)
            .1
            .result,
        original.result
    );

    configure(None);
    let complete = (0..24)
        .find_map(|_| {
            pilot.pic.advance_time(Duration::from_secs(5));
            let current = pilot.tick_to_settlement();
            (current.complete_discovery
                && current
                    .rows
                    .iter()
                    .any(|row| row.id == 1001 && row.result_sha256.is_some()))
            .then_some(current)
        })
        .expect("the complete two-row pages found and prepared the older proposal");
    assert_eq!(
        complete.rows.iter().map(|row| row.id).collect::<Vec<_>>(),
        [1001, 1000]
    );
    let complete_coverage = complete.coverage.as_ref().unwrap();
    assert_eq!(complete_coverage.proposals_observed, 5);
    assert!(complete_coverage.source_issues.is_empty());
    let (_, prepared) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1001);
    assert_eq!(prepared.observed.unwrap().hydrated, Some(true));
    assert_ne!(prepared.result_sha256, original.result_sha256);
    assert_eq!(
        read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000)
            .1
            .result,
        original.result
    );
    pilot.schedule(false);
    println!(
        "A failed continuation left accepted bytes intact. Complete two-row pages found an older proposal and individual hydration supplied its omitted payload."
    );
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_sustains_eight_entries_and_foreground_work() {
    let pilot = PreparedPilot::start();
    let (membership_payload, firewall_payload, deadline) = pilot.seed_mixed_workload();
    let initial_stable = pilot.stable_bytes();
    let initial_balance = pilot.pic.cycle_balance(pilot.reviewer);
    pilot
        .start_bounded(pilot.controller, 7_200, 500_000_000_000)
        .unwrap();
    let start = pilot.now();
    let warm = (0..24)
        .find_map(|_| {
            pilot.pic.advance_time(Duration::from_secs(5));
            let catalogue = pilot.tick_to_settlement();
            (catalogue.rows.len() == 8
                && catalogue.rows.iter().all(|row| row.result_sha256.is_some()))
            .then_some(catalogue)
        })
        .expect("all eight entries should prepare within two virtual minutes");
    let warmed_ns = pilot.now();
    let warm_stable = pilot.stable_bytes();
    let warm_jobs = warm.service.as_ref().unwrap().jobs_started;
    let warm_calls = warm.service.as_ref().unwrap().source_calls;
    for id in [1000, 1002, 1004, 1006] {
        let (_, snapshot) = read(&pilot.pic, pilot.reviewer, pilot.viewer, id);
        assert_eq!(
            snapshot.result_schema,
            Some(7),
            "scheduled Membership profile #{id}"
        );
    }
    let exact = warm
        .rows
        .iter()
        .find(|row| row.id == 1004)
        .unwrap()
        .result_sha256
        .unwrap();

    let (_, original_title) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1002);
    let before_reads = pilot.catalogue().service.unwrap().source_calls;
    // Independent callers fetch the same accepted result through the public query.
    for _ in 0..8 {
        std::thread::scope(|scope| {
            let a = scope.spawn(|| {
                read_result(&pilot.pic, pilot.reviewer, pilot.viewer, 1004, exact).unwrap()
            });
            let b = scope.spawn(|| {
                read_result(&pilot.pic, pilot.reviewer, id(196, 3), 1004, exact).unwrap()
            });
            assert_eq!(
                a.join().unwrap().snapshot_bytes,
                b.join().unwrap().snapshot_bytes
            );
        });
    }
    assert_eq!(
        pilot.catalogue().service.unwrap().source_calls,
        before_reads
    );
    let (_, missing_baseline) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    let mut healthy_ages = Vec::new();
    let mut foreground_ms = Vec::new();
    let mut overload_seen = false;
    let mut closure_at = None;
    let mut closure_delay_secs = None;
    let mut replacement_seen = false;
    let extended_deadline = deadline + 3_600;
    let mut listed_extension_seen = false;
    for step in 1..=240 {
        pilot.pic.advance_time(Duration::from_secs(5));
        let catalogue = pilot.tick_to_settlement();
        let now = pilot.now();
        assert!(catalogue.rows.len() <= 8);
        let costs = catalogue.service.as_ref().unwrap();
        assert!(costs.reserved_today <= costs.daily_allowance);
        let window = costs.pilot.as_ref().expect("bounded workload");
        assert_eq!(window.accounted_cycles, costs.reserved_today);
        assert!(window.accounted_cycles <= window.cycle_allowance);

        if step < 60 {
            healthy_ages.extend(catalogue.rows.iter().filter_map(|row| {
                row.observed
                    .as_ref()
                    .map(|seen| now.saturating_sub(seen.received_at_ns) / 1_000_000_000)
            }));
        }
        if step == 10 {
            pilot.proposal(
                1004,
                31,
                membership_payload.clone(),
                1,
                1,
                extended_deadline,
            );
        }
        if !listed_extension_seen && step > 10 && step < 60 {
            let row = catalogue.rows.iter().find(|row| row.id == 1004).unwrap();
            if let Some(observed) = row.observed.as_ref()
                && observed.deadline_seconds == Some(extended_deadline)
                && observed.hydrated == Some(false)
            {
                assert_ne!(observed.receipt_sha256, [0; 32]);
                assert_eq!(row.result_sha256, Some(exact));
                let (_, prepared) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1004);
                assert_eq!(prepared.observed.unwrap().deadline_seconds, Some(deadline));
                listed_extension_seen = true;
            }
        }
        if step == 60 {
            // The bounded demo source replaces its oldest row. Its absence cannot prove closure.
            pilot.proposal(1008, 31, membership_payload.clone(), 1, 1, deadline);
        }
        if step == 80 {
            let bytes = pilot
                .pic
                .query_call(
                    pilot.sources.governance,
                    pilot.viewer,
                    "get_proposal_info",
                    encode_one(1002u64).unwrap(),
                )
                .unwrap();
            let mut proposal = decode_one::<Option<ProposalInfo>>(&bytes).unwrap().unwrap();
            proposal.proposal.as_mut().unwrap().title = Some("Corrected review title".into());
            call::<()>(
                &pilot.pic,
                pilot.sources.governance,
                pilot.controller,
                "set_demo_proposal",
                encode_args((1002u64, encode_one(Some(proposal)).unwrap())).unwrap(),
            );
        }
        if step == 120 {
            let closed = now / 1_000_000_000;
            pilot.proposal(1001, 25, firewall_payload.clone(), 2, 2, closed);
            closure_at = Some(now);
        }
        if step > 60
            && step < 120
            && catalogue
                .coverage
                .as_ref()
                .is_some_and(|c| c.eligible_not_admitted > 0)
        {
            assert!(catalogue.complete_discovery);
            overload_seen = true;
        }
        if let Some(closed) = closure_at
            && catalogue
                .rows
                .iter()
                .all(|row| row.id != 1001 || row.result_sha256.is_none())
        {
            closure_delay_secs.get_or_insert(now.saturating_sub(closed) / 1_000_000_000);
        }
        replacement_seen |= catalogue
            .rows
            .iter()
            .any(|row| row.id == 1008 && row.result_sha256.is_some());
        if step % 48 == 0 {
            let entered = Instant::now();
            let response = call::<Result<LiveResponse<LiveReview>, String>>(
                &pilot.pic,
                pilot.reviewer,
                pilot.viewer,
                "review_on_demand",
                encode_one(vec![1002u64]).unwrap(),
            );
            let review = response
                .expect("foreground review is admitted between scheduled jobs")
                .outcome
                .unwrap();
            assert!(review.report.scenarios[0].completed);
            foreground_ms.push(entered.elapsed().as_millis());
        }
    }
    let final_catalogue = pilot.catalogue();
    let counts = final_catalogue.service.as_ref().unwrap();
    assert!(!healthy_ages.is_empty());
    assert!(overload_seen && replacement_seen);
    assert!(listed_extension_seen);
    assert!(closure_delay_secs.is_some_and(|seconds| seconds <= 120));
    let (_, missing_after) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    assert_eq!(missing_after.result_sha256, missing_baseline.result_sha256);
    assert!(missing_after.state.starts_with("Refresh failed"));
    let (_, renewed) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1004);
    assert_eq!(renewed.result_sha256, Some(exact));
    let renewed_basis = final_catalogue
        .rows
        .iter()
        .find(|row| row.id == 1004)
        .unwrap()
        .evidence_basis
        .as_ref()
        .unwrap();
    assert!(renewed_basis.revalidation.is_some());
    let (_, corrected_title) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1002);
    assert_ne!(corrected_title.result_sha256, original_title.result_sha256);
    let (_, _, review, _, _, _): MembershipResult =
        candid::decode_args(corrected_title.result.as_ref().unwrap()).unwrap();
    assert_eq!(
        review.proposal_text.unwrap()[0].title.as_deref(),
        Some("Corrected review title")
    );
    assert_eq!(foreground_ms.len(), 5);
    let logical_bytes: usize = final_catalogue
        .rows
        .iter()
        .filter(|row| row.result_sha256.is_some())
        .map(|row| {
            read(&pilot.pic, pilot.reviewer, pilot.viewer, row.id)
                .1
                .result
                .unwrap()
                .len()
        })
        .sum();
    assert!(logical_bytes <= 8 * 256 * 1024);
    let count_fresh = healthy_ages.iter().filter(|&&age| age <= 30).count();
    healthy_ages.sort_unstable();
    let p95_age = healthy_ages[(healthy_ages.len() * 95).div_ceil(100) - 1];
    println!(
        "PILOT_LOAD {}",
        serde_json::json!({
            "virtualSeconds": (pilot.now() - warmed_ns) / 1_000_000_000,
            "warmupSeconds": (warmed_ns - start) / 1_000_000_000,
            "initialStableBytes": initial_stable,
            "warmStableBytes": warm_stable,
            "finalStableBytes": pilot.stable_bytes(),
            "finalLogicalResultBytes": logical_bytes,
            "warmupJobs": warm_jobs,
            "warmupSourceCalls": warm_calls,
            "jobs": counts.jobs_started,
            "sourceCalls": counts.source_calls,
            "sourceReplyBytes": counts.source_reply_bytes,
            "peakBatchPrepayment": counts.peak_batch_prepayment,
            "observedSettledCycleDecrease": counts.observed_cycle_decrease,
            "accountedCycleAllowance": counts.reserved_today,
            "totalBalanceDecrease": initial_balance - pilot.pic.cycle_balance(pilot.reviewer),
            "freshnessSamples": healthy_ages.len(),
            "within30Seconds": count_fresh,
            "p95VotingObservationAgeSeconds": p95_age,
            "closureDelaySeconds": closure_delay_secs,
            "deadlineExtensionPreservedAcceptedResult": listed_extension_seen,
            "foregroundReviewMilliseconds": foreground_ms,
            "cacheQueriesWithNoSourceWork": 16,
        })
    );
    pilot.schedule(false);
}

#[test]
#[ignore = "requires an exact candidate and a disposable canonical NNS replica"]
fn prepared_pilot_profiles_sustained_eight_entry_work() {
    let fiduciary = std::env::var_os("PREPARED_PROFILE_FIDUCIARY").is_some();
    let fixtures = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
    let candidate = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
    let pilot = PreparedPilot::install_on_subnet(
        std::fs::read(fixtures.join("nexus_source_fixture.wasm")).unwrap(),
        &candidate,
        fiduciary,
    );
    pilot.seed_mixed_workload();
    let short = std::env::var_os("PREPARED_PROFILE_SHORT_WINDOW").is_some();
    let bounded = short || std::env::var_os("PREPARED_PROFILE_FULL_PILOT").is_some();
    let initial_balance = pilot.pic.cycle_balance(pilot.reviewer);
    let allowance = 500_000_000_000;
    let duration_seconds = if short { 300 } else { 7_200 };
    let deadline = if bounded {
        pilot
            .start_bounded(pilot.controller, duration_seconds, allowance)
            .unwrap();
        Some(
            pilot
                .catalogue()
                .service
                .unwrap()
                .pilot
                .unwrap()
                .deadline_ns,
        )
    } else {
        pilot.schedule(true);
        None
    };
    let mut previous = (0..24)
        .find_map(|_| {
            pilot.pic.advance_time(Duration::from_secs(5));
            let catalogue = pilot.tick_to_settlement();
            (catalogue.rows.len() == 8
                && catalogue.rows.iter().all(|row| row.result_sha256.is_some()))
            .then_some(catalogue)
        })
        .expect("all eight rows prepared within two virtual minutes");
    let start = pilot.now();
    let mut previous_balance = pilot.pic.cycle_balance(pilot.reviewer);
    let mut counts = [0u64; 5];
    let mut source_calls = [0u64; 5];
    let mut charged = [0u128; 5];
    let mut max_total_cycles = [0u128; 5];
    let mut max_cycles_outside_sample = [0u128; 5];
    let mut margins = [
        std::collections::BTreeMap::<u128, u64>::new(),
        std::collections::BTreeMap::new(),
        std::collections::BTreeMap::new(),
        std::collections::BTreeMap::new(),
        std::collections::BTreeMap::new(),
    ];
    let result_bytes = |catalogue: &PreparedCatalogue| -> usize {
        catalogue
            .rows
            .iter()
            .map(|row| {
                let (_, snapshot) = read(&pilot.pic, pilot.reviewer, pilot.viewer, row.id);
                snapshot.result.unwrap().len()
            })
            .sum()
    };
    let initial_result_bytes = result_bytes(&previous);
    let warm_stable_bytes = pilot.stable_bytes();
    let mut age_samples = 0;
    let mut fresh_samples = 0;
    let mut discovery_ages = Vec::new();
    let changing_registry = std::env::var_os("PREPARED_PROFILE_WITH_REGISTRY_CHURN").is_some();
    let mut advances = 0u64;
    let mut scoped_change = None;
    let mut recapture_delays = std::collections::BTreeMap::new();
    let step_ns = 5_000_000_000;
    let steps = if bounded { duration_seconds / 5 } else { 900 };
    for step in 0..steps {
        let advance = deadline.map_or(step_ns, |until| {
            until.saturating_sub(pilot.now()).min(step_ns)
        });
        if advance == 0 {
            break;
        }
        if changing_registry && step != 0 && step % 24 == 0 {
            advances += 1;
            let mutate = |key: &str, bytes: Vec<u8>| {
                call::<()>(
                    &pilot.pic,
                    pilot.sources.registry,
                    pilot.controller,
                    "set_direct_registry_record",
                    encode_args((key, Some(bytes))).unwrap(),
                );
            };
            if step == 360 {
                let center = pb::dc::v1::DataCenterRecord {
                    id: "example".into(),
                    region: "EU,GB,London".into(),
                    owner: "Fixture owner".into(),
                    gps: Some(pb::dc::v1::Gps {
                        latitude: 55.0,
                        longitude: -3.0,
                    }),
                };
                mutate("data_center_record_example", center.encode_to_vec());
                let reply = pilot
                    .pic
                    .query_call(
                        pilot.sources.registry,
                        pilot.viewer,
                        "get_latest_version",
                        vec![],
                    )
                    .unwrap();
                scoped_change = Some((
                    pilot.now(),
                    nexus_ic_sources::registry::head(&reply).unwrap(),
                ));
            } else {
                mutate(
                    "prepared_pilot_unrelated_record",
                    advances.to_le_bytes().to_vec(),
                );
            }
        }
        pilot.pic.advance_time(Duration::from_nanos(advance));
        let current = pilot.tick_to_settlement();
        let current_balance = pilot.pic.cycle_balance(pilot.reviewer);
        let now = pilot.now();
        assert_eq!(current.rows.len(), 8);
        assert!(current.rows.iter().all(|row| row.result_sha256.is_some()));
        for row in &current.rows {
            if let Some((changed_at, changed_pin)) = scoped_change
                && row.id % 2 == 0
                && !recapture_delays.contains_key(&row.id)
                && row
                    .evidence_basis
                    .as_ref()
                    .and_then(|basis| basis.registry_version)
                    .is_some_and(|pin| pin >= changed_pin)
            {
                let (_, snapshot) = read(&pilot.pic, pilot.reviewer, pilot.viewer, row.id);
                let (_, _, _, _, _, profile): MembershipResult =
                    candid::decode_args(snapshot.result.as_ref().unwrap()).unwrap();
                let point = profile.data_centers["example"]
                    .value()
                    .unwrap()
                    .coordinates
                    .as_ref()
                    .unwrap();
                assert_eq!(point.latitude_e7, 550_000_000);
                assert_eq!(point.longitude_e7, -30_000_000);
                recapture_delays.insert(row.id, (now - changed_at) / 1_000_000_000);
            }
            age_samples += 1;
            if row.observed.as_ref().is_some_and(|seen| {
                now.checked_sub(seen.received_at_ns)
                    .is_some_and(|age| age <= 30_000_000_000)
            }) {
                fresh_samples += 1;
            }
        }
        let before = previous.service.as_ref().unwrap();
        let after = current.service.as_ref().unwrap();
        assert!(after.reserved_today <= after.daily_allowance);
        if let Some(deadline) = deadline {
            let window = after.pilot.as_ref().unwrap();
            assert_eq!(window.accounted_cycles, after.reserved_today);
            assert!(window.accounted_cycles <= allowance);
            if now < deadline {
                assert!(after.enabled, "pilot paused early: {}", after.state);
            }
            if let Some(scan) = current.scanned_at_ns {
                discovery_ages.push((now - scan) / 1_000_000_000);
            }
        }
        let new_jobs = after.jobs_started - before.jobs_started;
        if new_jobs != 0 {
            assert_eq!(new_jobs, 1);
            let cost = after.reserved_today - before.reserved_today;
            let debit = after.observed_cycle_decrease - before.observed_cycle_decrease;
            let margin = cost - debit;
            let class = if current.rows.iter().zip(&previous.rows).any(|(a, b)| {
                let before = b
                    .evidence_basis
                    .as_ref()
                    .and_then(|basis| basis.revalidation.as_ref());
                let current = a
                    .evidence_basis
                    .as_ref()
                    .and_then(|basis| basis.revalidation.as_ref());
                current.is_some_and(|proof| {
                    Some(proof.checked_at_ns) != before.map(|proof| proof.checked_at_ns)
                })
            }) {
                assert_eq!(margin, 100_000_000);
                assert_eq!(after.source_calls - before.source_calls, 3);
                assert!(
                    current
                        .rows
                        .iter()
                        .zip(&previous.rows)
                        .all(|(a, b)| a.result_sha256 == b.result_sha256)
                );
                4 // A fresh Registry head retained the existing capture.
            } else if margin == 100_000_000 {
                0 // One voting page.
            } else if current.scanned_at_ns != previous.scanned_at_ns {
                1 // Discovery published its scan receipt.
            } else if current.rows.iter().zip(&previous.rows).any(|(a, b)| {
                a.evidence_basis.as_ref().map(|basis| basis.prepared_at_ns)
                    != b.evidence_basis.as_ref().map(|basis| basis.prepared_at_ns)
            }) {
                2 // The exact check led to a new evidence capture.
            } else {
                3 // Individual checks and any unsuccessful full jobs.
            };
            counts[class] += 1;
            source_calls[class] += after.source_calls - before.source_calls;
            charged[class] += cost;
            let interval_debit = previous_balance.saturating_sub(current_balance);
            max_total_cycles[class] = max_total_cycles[class].max(interval_debit);
            // This includes idle and pre-sample debits in the interval. It
            // bounds the net decrease outside the usage measurement.
            max_cycles_outside_sample[class] =
                max_cycles_outside_sample[class].max(interval_debit.saturating_sub(debit));
            *margins[class].entry(margin).or_default() += 1;
        }
        previous_balance = current_balance;
        previous = current;
    }
    let names = [
        "votingPage",
        "discovery",
        "evidenceRecapture",
        "individualOrFailed",
        "pinRevalidation",
    ];
    let jobs: std::collections::BTreeMap<_, _> = names
        .into_iter()
        .enumerate()
        .map(|(class, name)| {
            (
                name,
                serde_json::json!({
                    "settlements": counts[class],
                    "sourceCalls": source_calls[class],
                    "accountedCycles": charged[class],
                    "maxCycleDebitIncludingIdle": max_total_cycles[class],
                    "maxCyclesOutsideUsageSample": max_cycles_outside_sample[class],
                    "settlementMarginCounts": margins[class],
                }),
            )
        })
        .collect();
    println!(
        "PILOT_SUSTAINED {}",
        serde_json::json!({
            "virtualSeconds": (pilot.now() - start) / 1_000_000_000,
            "ageSamples": age_samples,
            "within30Seconds": fresh_samples,
            "registryHeadAdvances": advances,
            "locationRefreshDelaySeconds": recapture_delays,
            "initialResultBytes": initial_result_bytes,
            "finalResultBytes": result_bytes(&previous),
            "jobClasses": jobs,
            "stableBytes": pilot.stable_bytes(),
        })
    );
    if let Ok(expected) = std::env::var("PREPARED_PROFILE_EXPECTED_PUBLICATION_MARGIN") {
        let expected = expected
            .parse::<u128>()
            .expect("publication margin in cycles");
        for class in [1, 2] {
            assert!(counts[class] != 0);
            assert_eq!(margins[class], [(expected, counts[class])].into());
            assert!(max_cycles_outside_sample[class] < expected);
        }
    }
    if short {
        assert!(counts[0] > 0 && counts[1] > 0);
    } else if changing_registry {
        assert!(counts[1] >= 30);
        if !bounded {
            assert_eq!(advances, 37);
        }
        assert_eq!(recapture_delays.len(), 4);
        assert!(recapture_delays.values().all(|&delay| delay <= 960));
        assert!(counts[2] >= 32 && counts[4] == 0);
    } else {
        assert!(counts[1] >= 30);
        if std::env::var_os("PREPARED_PROFILE_WITHOUT_REVALIDATION").is_some() {
            assert!(counts[2] >= 32 && counts[4] == 0);
        } else if std::env::var_os("PREPARED_PROFILE_WITH_UNAVAILABLE_LOCATION").is_some() {
            assert!(counts[2] >= 16 && counts[4] >= 16);
        } else {
            assert!(counts[4] >= 32);
        }
    }
    if let Some(deadline) = deadline {
        assert!(pilot.now() >= deadline);
        let status = previous.service.as_ref().unwrap();
        assert!(!status.enabled);
        assert_eq!(status.state, "Pilot deadline reached");
        assert!(fresh_samples * 100 >= age_samples * 95);
        assert_eq!(pilot.stable_bytes(), warm_stable_bytes);
        let final_result_bytes = result_bytes(&previous);
        let debit = initial_balance - pilot.pic.cycle_balance(pilot.reviewer);
        let accepted = previous
            .rows
            .iter()
            .map(|row| {
                let (_, snapshot) = read(&pilot.pic, pilot.reviewer, pilot.viewer, row.id);
                (row.id, snapshot.result.unwrap())
            })
            .collect::<Vec<_>>();
        pilot.pic.advance_time(Duration::from_secs(180));
        let paused = pilot.tick_to_settlement().service.unwrap();
        assert_eq!(paused.state, "Pilot deadline reached");
        assert_eq!(paused.source_calls, status.source_calls);
        assert_eq!(paused.jobs_started, status.jobs_started);
        for (proposal, result) in accepted {
            let (_, snapshot) = read(&pilot.pic, pilot.reviewer, id(196, 3), proposal);
            assert_eq!(snapshot.result.unwrap(), result);
        }
        assert_eq!(
            pilot.catalogue().service.unwrap().source_calls,
            status.source_calls
        );
        discovery_ages.sort_unstable();
        println!(
            "FULL_PILOT {}",
            serde_json::json!({
                "windowSeconds": duration_seconds,
                "warmupSeconds": (start - (deadline - duration_seconds * 1_000_000_000)) / 1_000_000_000,
                "discoveryAgeP95Seconds": discovery_ages[(discovery_ages.len() * 95).div_ceil(100) - 1],
                "discoveryAgeMaxSeconds": discovery_ages.last(),
                "accountedCycles": status.pilot.as_ref().unwrap().accounted_cycles,
                "totalBalanceDecrease": debit,
                "sourceCalls": status.source_calls,
                "sourceReplyBytes": status.source_reply_bytes,
                "jobsStarted": status.jobs_started,
                "retainedResults": previous.rows.len(),
                "resultBytes": final_result_bytes,
                "stableBytes": warm_stable_bytes,
                "sourceWorkAfterDeadline": paused.source_calls - status.source_calls,
            })
        );
    } else {
        pilot.schedule(false);
    }
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_fences_closed_capture_and_preserves_shared_evidence() {
    check_prepared_capture_transition(1, 2, "Voting closed");
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_fences_execution_during_capture_while_voting_continues() {
    check_prepared_capture_transition(4, 1, "Analysis stopped because the proposal changed");
}

fn prepared_membership_before_second_capture(
    proposals: &[(u64, i32)],
) -> (PreparedPilot, u64, Vec<u8>, PreparedSnapshot) {
    let slow_fixture = std::env::var_os("PREPARED_SLOW_SOURCE_WASM").expect("slow source fixture");
    let pilot = PreparedPilot::start_with_fixture(std::fs::read(slow_fixture).unwrap());
    let now = pilot.now() / 1_000_000_000;
    let deadline = now + 600;
    let payload = PreparedPilot::membership_payload();
    for (proposal, status) in proposals {
        pilot.proposal(*proposal, 31, payload.clone(), *status, 1, deadline);
    }
    pilot.schedule(true);
    for _ in 0..20 {
        pilot.pic.advance_time(Duration::from_secs(1));
        if pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.id == 1000 && row.result_sha256.is_some())
        {
            break;
        }
    }
    let (_, sibling) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    (pilot, deadline, payload, sibling)
}

fn hold_next_membership_capture(pilot: &PreparedPilot) {
    // A new pin prevents the first result's wire cache from satisfying the
    // second capture. The fixture holds the location reply across rounds.
    call::<()>(
        &pilot.pic,
        pilot.sources.registry,
        pilot.controller,
        "set_direct_registry_record",
        encode_args(("prepared_closure_fixture", Some(vec![1u8]))).unwrap(),
    );
    call::<()>(
        &pilot.pic,
        pilot.sources.registry,
        pilot.controller,
        "set_delay_target",
        encode_one(pilot.sources.governance).unwrap(),
    );
    pilot.pic.advance_time(Duration::from_secs(1));
    let entered_registry = (0..80).any(|_| {
        pilot.pic.tick();
        let reply = pilot
            .pic
            .query_call(
                pilot.sources.registry,
                pilot.viewer,
                "delayed_registry_reads",
                encode_args(()).unwrap(),
            )
            .unwrap();
        decode_one::<u32>(&reply).unwrap() > 0
    });
    assert!(
        entered_registry,
        "the second capture requested a delayed Registry record"
    );
}

fn check_prepared_capture_transition(decision: i32, reward: i32, expected_state: &str) {
    let (pilot, deadline, payload, sibling) = prepared_membership_before_second_capture(&[
        (1000, 1),
        (1001, 1),
        (1002, 3),
        (1003, 4),
        (1004, 5),
    ]);
    let revision = sibling.result_sha256.unwrap();
    let before = pilot.catalogue().service.unwrap();

    hold_next_membership_capture(&pilot);
    let running = pilot.catalogue().service.unwrap();
    assert_eq!(running.jobs_started, before.jobs_started + 1);
    assert_eq!(running.state, "Checking proposal sources");

    let effective_deadline = if reward == 1 {
        deadline
    } else {
        pilot.now() / 1_000_000_000
    };
    pilot.proposal(1001, 31, payload, decision, reward, effective_deadline);
    let settled = (0..300)
        .find_map(|_| {
            pilot.pic.tick();
            let state = pilot.catalogue();
            let row = state.rows.iter().find(|row| row.id == 1001).unwrap();
            assert!(row.result_sha256.is_none() && row.evidence_basis.is_none());
            (state.service.as_ref().unwrap().state != "Checking proposal sources").then_some(state)
        })
        .expect("the capture settled after the Governance transition");
    let after = settled.service.unwrap();
    assert_eq!(after.jobs_started, before.jobs_started + 1);
    let capture_calls = after.source_calls - before.source_calls;
    assert!(
        capture_calls > 3,
        "the job must enter Registry analysis before observing the transition"
    );
    let row = settled.rows.iter().find(|row| row.id == 1001).unwrap();
    assert_eq!(row.state, expected_state);
    assert!(row.result_sha256.is_none() && row.evidence_basis.is_none());
    let observation = row.observed.as_ref().unwrap();
    assert_eq!(observation.decision_status, decision);
    assert_eq!(observation.reward_status, Some(reward));
    assert_eq!(observation.deadline_seconds, Some(effective_deadline));
    assert_eq!(observation.hydrated, Some(true));

    let current = pilot.catalogue();
    assert!(
        current
            .rows
            .iter()
            .all(|row| ![1002, 1003, 1004].contains(&row.id))
    );
    assert!(current.coverage.unwrap().historical_unavailable >= 3);
    let (_, retained) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    assert_eq!(retained.result_sha256, Some(revision));
    assert_eq!(retained.result, sibling.result);
    pilot.schedule(false);
    println!(
        "A Membership capture made {capture_calls} source calls before Governance changed. The catalogue reported {expected_state:?}, decision {decision}, reward {reward}, and withheld the result. The sibling result was byte-identical. First-seen Adopted, Executed and Failed cases kept their voting state and withheld a historical baseline."
    );
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_reviewer_upgrade_recovers_unexpected_interruption() {
    check_prepared_upgrade(false);
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_reviewer_upgrade_after_drain_has_no_callback_panics() {
    check_prepared_upgrade(true);
}

fn check_prepared_upgrade(drain: bool) {
    let (pilot, .., sibling) = prepared_membership_before_second_capture(&[(1000, 1), (1001, 1)]);
    hold_next_membership_capture(&pilot);
    let admitted = pilot.catalogue().service.unwrap();
    assert_eq!(admitted.state, "Checking proposal sources");
    let logs_before = pilot
        .pic
        .fetch_canister_logs(pilot.reviewer, pilot.controller)
        .unwrap();
    if drain {
        pilot.schedule(false);
        pilot
            .pic
            .stop_canister(pilot.reviewer, Some(pilot.controller))
            .unwrap();
        // A successful stop has drained open call contexts and blocks new ingress.
        assert!(
            pilot
                .pic
                .query_call(
                    pilot.reviewer,
                    pilot.viewer,
                    "prepared_catalogue",
                    encode_args(()).unwrap()
                )
                .is_err()
        );
    }
    let release = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
    let wasm = std::fs::read(release.join("reviewer.wasm.gz")).unwrap();
    let digest = sha256(&wasm).to_vec();
    pilot
        .pic
        .upgrade_canister(
            pilot.reviewer,
            wasm,
            encode_args(()).unwrap(),
            Some(pilot.controller),
        )
        .unwrap();
    assert_eq!(
        pilot
            .pic
            .canister_status(pilot.reviewer, Some(pilot.controller))
            .unwrap()
            .module_hash,
        Some(digest)
    );
    if drain {
        pilot
            .pic
            .start_canister(pilot.reviewer, Some(pilot.controller))
            .unwrap();
    }
    let restarted = pilot.catalogue();
    let restored = restarted.service.unwrap();
    let expected_state = if drain {
        "Paused"
    } else {
        "Resuming after upgrade"
    };
    assert_eq!(restored.state, expected_state);
    assert_eq!(restored.enabled, !drain);
    assert_eq!(restored.jobs_started, admitted.jobs_started);
    assert_eq!(restored.reserved_today, admitted.reserved_today);
    assert_eq!(restored.source_calls, admitted.source_calls);
    let pending = restarted.rows.iter().find(|row| row.id == 1001).unwrap();
    assert!(pending.result_sha256.is_none() && pending.evidence_basis.is_none());
    let (_, retained) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    assert_eq!(retained.result_sha256, sibling.result_sha256);
    assert_eq!(retained.result, sibling.result);

    if drain {
        pilot.schedule(true);
    }
    let recovered = (0..25)
        .find_map(|_| {
            pilot.pic.advance_time(Duration::from_secs(1));
            let catalogue = pilot.tick_to_settlement();
            catalogue
                .rows
                .iter()
                .any(|row| row.id == 1001 && row.result_sha256.is_some())
                .then_some(catalogue)
        })
        .expect("resumed capture produced a verified active result");
    let resumed = recovered.service.unwrap();
    assert_eq!(resumed.jobs_started, admitted.jobs_started + 1);
    assert!(resumed.reserved_today >= admitted.reserved_today);
    let (_, recovered) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1001);
    assert_eq!(recovered.proposal, Some(1001));
    pilot.schedule(false);
    let new_logs = pilot
        .pic
        .fetch_canister_logs(pilot.reviewer, pilot.controller)
        .unwrap();
    let failures: Vec<_> = new_logs
        .iter()
        .skip(logs_before.len())
        .map(|entry| String::from_utf8_lossy(&entry.content))
        .filter(|entry| entry.contains("Panicked") || entry.to_lowercase().contains("trap"))
        .collect();
    if drain {
        assert!(failures.is_empty(), "{failures:?}");
    }
    println!(
        "Reviewer {}: retained the outstanding reservation and the earlier signed result. One new capture admitted. Reviewer callback errors: {failures:?}.",
        if drain {
            "stopped and drained before upgrade"
        } else {
            "upgraded while a callback was outstanding"
        }
    );
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_distinguishes_capability_from_governance_lifecycle() {
    let mut pilot = PreparedPilot::start();
    let deadline = pilot.now() / 1_000_000_000 + 600;
    for (id, action, status, reward, end) in [
        (
            1000,
            Some(Action::InstallCode(candid::Reserved)),
            4,
            Some(1),
            Some(deadline),
        ),
        (
            1001,
            Some(Action::Motion {
                motion_text: "Synthetic fixture".into(),
            }),
            2,
            Some(1),
            Some(deadline),
        ),
        (1002, None, 5, Some(1), Some(deadline)),
        (
            1003,
            Some(Action::Motion {
                motion_text: "Synthetic fixture".into(),
            }),
            3,
            Some(1),
            Some(deadline),
        ),
        (
            1004,
            Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: 31,
                payload: PreparedPilot::membership_payload(),
            })),
            1,
            None,
            Some(deadline),
        ),
        (
            1005,
            Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: 31,
                payload: PreparedPilot::membership_payload(),
            })),
            1,
            Some(1),
            None,
        ),
    ] {
        pilot.proposal_with_action(id, action, status, reward, end);
    }
    pilot.proposal(
        1006,
        31,
        PreparedPilot::membership_payload(),
        1,
        4,
        deadline,
    );
    pilot.schedule(true);
    let verified = (0..20)
        .find_map(|_| {
            pilot.pic.advance_time(Duration::from_secs(1));
            let c = pilot.tick_to_settlement();
            c.scanned_at_ns.is_some().then_some(c)
        })
        .expect("classification scan settles");
    assert!(verified.rows.is_empty());
    assert!(verified.complete_discovery);
    let coverage = verified.coverage.unwrap();
    assert_eq!(coverage.recognised_only, 1);
    assert_eq!(coverage.unsupported, 2);
    assert_eq!(coverage.unresolved, 3);
    assert_eq!(verified.service.unwrap().source_calls, 6);
    pilot.schedule(false);
    check_browser(&mut pilot.pic, pilot.reviewer, "empty-preparation", None);
}

#[test]
#[ignore = "requires exact candidate Reviewer, headed Chromium and an isolated Orca session"]
fn prepared_pilot_browser_checks_nexus_screen_reader_speech() {
    assert!(std::env::var_os("CHECK_PREPARED_BROWSER").is_some());
    assert!(std::env::var_os("PREPARED_NEXUS_SPEECH_LOG").is_some());
    let mut pilot = PreparedPilot::start();
    pilot
        .pic
        .set_time((SystemTime::now() - Duration::from_secs(8)).into());
    let deadline = pilot.now() / 1_000_000_000 + 600;
    pilot.proposal(90, 31, PreparedPilot::membership_payload(), 1, 1, deadline);
    pilot.schedule(true);
    for _ in 0..12 {
        pilot.pic.advance_time(Duration::from_secs(1));
        if pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.result_sha256.is_some())
        {
            break;
        }
    }
    let (_, snapshot) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 90);
    assert_eq!(snapshot.result_schema, Some(7));
    pilot.schedule(false);
    let reviewer = pilot.reviewer;
    check_browser(&mut pilot.pic, reviewer, "nexus", None);
}

#[test]
#[ignore = "requires exact candidate Reviewer, a disposable replica and Chromium"]
fn prepared_pilot_browser_profiles_share_evidence_and_keep_publication_private() {
    assert!(std::env::var_os("CHECK_PREPARED_BROWSER").is_some());
    let mut pilot = PreparedPilot::start();
    pilot
        .pic
        .set_time((SystemTime::now() - Duration::from_secs(8)).into());
    let deadline = pilot.now() / 1_000_000_000 + 600;
    pilot.proposal(90, 31, PreparedPilot::membership_payload(), 1, 1, deadline);
    pilot.schedule(true);
    for _ in 0..12 {
        pilot.pic.advance_time(Duration::from_secs(1));
        if pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.result_sha256.is_some())
        {
            break;
        }
    }
    let (_, accepted) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 90);
    pilot.schedule(false);
    let before = pilot.catalogue().service.unwrap();
    check_browser(&mut pilot.pic, pilot.reviewer, "membership-private", None);
    let after = pilot.catalogue().service.unwrap();
    assert_eq!(after.source_calls, before.source_calls);
    assert_eq!(after.jobs_started, before.jobs_started);
    let (_, retained) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 90);
    assert_eq!(retained.result_sha256, accepted.result_sha256);
    assert_eq!(retained.result, accepted.result);
}

#[test]
#[ignore = "requires exact candidate Reviewer, a disposable replica and Chromium"]
fn prepared_pilot_browser_retains_complete_evidence_across_eviction() {
    assert!(std::env::var_os("CHECK_PREPARED_BROWSER").is_some());
    let mut pilot = PreparedPilot::start();
    // Keep the last accepted certificate fresh in both wall and replica time.
    let start = SystemTime::now() - Duration::from_secs(22);
    pilot.pic.set_time(start.into());
    let deadline = pilot.now() / 1_000_000_000 + 15;
    let payload = PreparedPilot::membership_payload();
    pilot.proposal(1000, 31, payload.clone(), 1, 1, deadline);
    pilot.schedule(true);
    for _ in 0..12 {
        pilot.pic.advance_time(Duration::from_secs(1));
        if pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.result_sha256.is_some())
        {
            break;
        }
    }
    let (before, _) = catalogue(&pilot.pic, pilot.reviewer, pilot.viewer);
    let (accepted, snapshot) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    let id = snapshot.proposal.unwrap();
    let revision = snapshot.result_sha256.unwrap();

    pilot.pic.set_time((start + Duration::from_secs(16)).into());
    pilot.proposal(id, 31, payload, 1, 2, deadline);
    let closed = (0..10)
        .find_map(|_| {
            pilot.pic.advance_time(Duration::from_secs(1));
            let state = pilot.tick_to_settlement();
            state
                .rows
                .into_iter()
                .find(|row| row.id == id && row.state == "Voting closed")
        })
        .expect("fresh closure retired the active result");
    assert!(closed.result_sha256.is_none() && closed.evidence_basis.is_none());
    assert!(read_result(&pilot.pic, pilot.reviewer, pilot.viewer, id, revision).is_err());
    pilot.schedule(false);

    let path =
        std::env::temp_dir().join(format!("prepared-eviction-{}.didbin", std::process::id()));
    std::fs::write(&path, encode_args((before, accepted)).unwrap()).unwrap();
    let reviewer = pilot.reviewer;
    check_browser(&mut pilot.pic, reviewer, "membership-eviction", Some(&path));
    std::fs::remove_file(path).unwrap();
}

#[test]
#[ignore = "requires the previous prepared Reviewer and the exact bounded-pilot candidate"]
fn prepared_pilot_window_upgrades_the_previous_catalogue_without_rewriting_evidence() {
    let fixtures = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
    let predecessor = PathBuf::from(std::env::var_os("PREPARED_PREVIOUS_RELEASE_DIR").unwrap());
    let pilot = PreparedPilot::install(
        std::fs::read(fixtures.join("nexus_source_fixture.wasm")).unwrap(),
        &predecessor,
    );
    let deadline = pilot.now() / 1_000_000_000 + 600;
    pilot.proposal(
        1000,
        31,
        PreparedPilot::membership_payload(),
        1,
        1,
        deadline,
    );
    pilot.schedule(true);
    for _ in 0..20 {
        pilot.pic.advance_time(Duration::from_secs(1));
        if pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.result_sha256.is_some())
        {
            break;
        }
    }
    let (_, before) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    pilot.schedule(false);
    let previous = pilot.catalogue().service.unwrap();
    let candidate = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
    pilot.upgrade_from_release(&candidate);

    let (_, after) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    assert_eq!(after.result_sha256, before.result_sha256);
    assert_eq!(after.result, before.result);
    let restored = pilot.catalogue().service.unwrap();
    assert!(!restored.enabled && restored.pilot.is_none());
    assert_eq!(restored.reserved_today, previous.reserved_today);
    assert_eq!(restored.jobs_started, previous.jobs_started);
    pilot
        .start_bounded(pilot.controller, 100, PILOT_TEST_RESERVATION)
        .unwrap();
    assert_eq!(
        pilot
            .catalogue()
            .service
            .unwrap()
            .pilot
            .unwrap()
            .accounted_cycles,
        0
    );
    pilot.schedule(false);
}

const PILOT_TEST_RESERVATION: u128 = 250_000_000_000;

#[test]
#[ignore = "requires exact predecessor and candidate packages and a disposable fiduciary subnet"]
fn prepared_pilot_acquires_at_production_subnet_prices_and_rolls_back() {
    const PRODUCTION_DISCOVERY_QUOTE: u128 = 220_228_534_766;
    const PILOT_ALLOWANCE: u128 = 500_000_000_000;
    const PROPOSAL: u64 = 1000;
    let fixtures = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
    let predecessor = PathBuf::from(std::env::var_os("PREPARED_PREVIOUS_RELEASE_DIR").unwrap());
    let candidate = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
    let mut pilot = PreparedPilot::install_on_subnet(
        std::fs::read(fixtures.join("nexus_source_fixture.wasm")).unwrap(),
        &predecessor,
        true,
    );
    pilot.pic.set_time(SystemTime::now().into());
    let collector = |pilot: &PreparedPilot| {
        let mut status = call::<Result<nexus_reviewer::CollectionStatus, String>>(
            &pilot.pic,
            pilot.reviewer,
            pilot.controller,
            "collection_status",
            encode_args(()).unwrap(),
        )
        .unwrap();
        assert!(!status.enabled && status.in_flight.is_none());
        status.allocated_pages = 0;
        encode_one(status).unwrap()
    };
    let previous_collector = collector(&pilot);
    pilot.proposal(
        PROPOSAL,
        31,
        PreparedPilot::membership_payload(),
        1,
        1,
        pilot.now() / 1_000_000_000 + 600,
    );
    pilot
        .start_bounded(pilot.controller, 300, PILOT_ALLOWANCE)
        .unwrap();
    pilot.pic.advance_time(Duration::from_secs(1));
    let denied = pilot.tick_to_settlement().service.unwrap();
    assert_eq!(denied.state, "Background job cycle allowance reached");
    assert_eq!(denied.source_calls, 0);
    assert_eq!(denied.peak_batch_prepayment, PRODUCTION_DISCOVERY_QUOTE);
    pilot.schedule(false);

    pilot.upgrade_from_release(&candidate);
    assert_eq!(collector(&pilot), previous_collector);
    let restored = pilot.catalogue().service.unwrap();
    assert!(!restored.enabled);
    assert_eq!(restored.reserved_today, denied.reserved_today);
    assert_eq!(restored.jobs_started, denied.jobs_started);

    let activated_at = pilot.now();
    pilot
        .start_bounded(pilot.controller, 300, PILOT_ALLOWANCE)
        .unwrap();
    pilot.pic.advance_time(Duration::from_secs(1));
    let discovery = pilot.tick_to_settlement();
    assert!(discovery.complete_discovery);
    assert_eq!(discovery.rows.len(), 1);
    assert!(discovery.rows[0].result_sha256.is_none());
    let discovered = discovery.service.unwrap();
    // Both scans observe a proposal, then confirm completion with an empty page.
    assert_eq!(discovered.source_calls, 4);
    assert!(discovered.peak_batch_prepayment >= PRODUCTION_DISCOVERY_QUOTE);
    assert!(discovered.peak_batch_prepayment < PILOT_TEST_RESERVATION);
    let discovery_accounted = discovered.pilot.unwrap().accounted_cycles;
    assert!(discovery_accounted < PILOT_TEST_RESERVATION);
    let warmed = (0..15)
        .find_map(|_| {
            pilot.pic.advance_time(Duration::from_secs(1));
            let catalogue = pilot.tick_to_settlement();
            catalogue.rows[0]
                .result_sha256
                .is_some()
                .then_some(catalogue)
        })
        .expect("prepared Membership at the quoted production tariff");
    let accepted = warmed.rows[0].result_sha256.unwrap();
    let status = warmed.service.unwrap();
    assert!(status.source_calls > discovered.source_calls);
    let accounted = status.pilot.as_ref().unwrap().accounted_cycles;
    assert!(accounted < PILOT_ALLOWANCE - PILOT_TEST_RESERVATION);
    let ready_after_ns = pilot.now() - activated_at;
    let (proof, result) = read(&pilot.pic, pilot.reviewer, pilot.viewer, PROPOSAL);
    assert!(result.result.is_some());
    for caller in [pilot.viewer, id(196, 3), id(196, 4)] {
        let independent =
            read_result(&pilot.pic, pilot.reviewer, caller, PROPOSAL, accepted).unwrap();
        assert_eq!(independent.snapshot_bytes, proof.snapshot_bytes);
        assert!(independent.certificate.is_some());
    }
    assert_eq!(
        pilot.catalogue().service.unwrap().source_calls,
        status.source_calls
    );

    let interactive = call::<Result<LiveResponse<LiveReview>, String>>(
        &pilot.pic,
        pilot.reviewer,
        pilot.viewer,
        "review_on_demand",
        encode_one(vec![PROPOSAL]).unwrap(),
    )
    .unwrap();
    assert!(interactive.outcome.unwrap().report.scenarios[0].completed);
    let foreground_prepaid = interactive.usage.peak_batch_reservation;
    let foreground_debit = interactive.usage.balance_before - interactive.usage.balance_after;
    // Foreground submits its own payloads, so its quote need not equal discovery's.
    assert!(
        foreground_prepaid > 100_000_000_000,
        "foreground quote: {foreground_prepaid}"
    );
    assert!(foreground_debit < foreground_prepaid);
    pilot.schedule(false);
    assert_eq!(collector(&pilot), previous_collector);
    let paused = pilot.catalogue().service.unwrap();
    let gateway = pilot.pic.make_live(None);
    let verification = std::process::Command::new("node")
        .current_dir(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../web"))
        .args(["--input-type=module", "-e", r#"
            import assert from 'node:assert/strict';
            import { connectPrepared, readPreparedCatalogue, readPreparedReply } from './prepared-spike-client.mjs';
            const [host, canisterId, proposal] = process.argv.slice(1);
            const connection = await connectPrepared({ host, canisterId, local: true });
            const { rows } = await readPreparedCatalogue(await connection.catalogue(), connection.trust);
            const { id, result_sha256: [revision] } = rows.find(row => row.id === BigInt(proposal));
            const review = await readPreparedReply(await connection.result(id, revision), connection.trust);
            assert.equal(review.snapshot.proposal[0], id);
            assert.ok(review.review.report.scenarios[0].completed && review.membership);
        "#, gateway.as_str(), &pilot.reviewer.to_text(), &PROPOSAL.to_string()])
        .output()
        .unwrap();
    pilot.pic.stop_live();
    assert!(
        verification.status.success(),
        "{}",
        String::from_utf8_lossy(&verification.stderr)
    );
    assert_eq!(
        pilot.catalogue().service.unwrap().source_calls,
        paused.source_calls
    );
    pilot.upgrade_from_release(&predecessor);
    assert_eq!(collector(&pilot), previous_collector);
    let rolled_back = pilot.catalogue().service.unwrap();
    assert!(!rolled_back.enabled);
    assert_eq!(rolled_back.reserved_today, paused.reserved_today);
    assert_eq!(
        rolled_back.pilot.unwrap().accounted_cycles,
        paused.pilot.unwrap().accounted_cycles
    );
    let (rolled_back_proof, _) = read(&pilot.pic, pilot.reviewer, pilot.viewer, PROPOSAL);
    assert_eq!(rolled_back_proof.snapshot_bytes, proof.snapshot_bytes);

    println!(
        "FIDUCIARY_ADMISSION {}",
        serde_json::json!({
            "replicaDiscoveryQuoteCycles": PRODUCTION_DISCOVERY_QUOTE,
            "firstResultAfterNanoseconds": ready_after_ns,
            "discoverySourceCalls": discovered.source_calls,
            "discoveryPeakBatchPrepaymentCycles": discovered.peak_batch_prepayment,
            "callsThroughFirstResult": status.source_calls,
            "replyBytesThroughFirstResult": status.source_reply_bytes,
            "discoveryAccountedCycles": discovery_accounted,
            "firstResultAccountedCycles": accounted,
            "firstResultObservedDecreaseCycles": status.observed_cycle_decrease - denied.observed_cycle_decrease,
            "sourceFreeIndependentReads": 3,
            "foregroundPeakBatchReservationCycles": foreground_prepaid,
            "foregroundSettledDebitCycles": foreground_debit,
        })
    );
}

#[test]
#[ignore = "requires the exact Reviewer package and disposable canonical NNS sources"]
fn prepared_pilot_waits_for_liquid_cycles_without_hiding_accepted_evidence() {
    let pilot = PreparedPilot::start();
    let deadline = pilot.now() / 1_000_000_000 + 180 * 86_400;
    pilot.proposal(
        1000,
        31,
        PreparedPilot::membership_payload(),
        1,
        1,
        deadline,
    );
    pilot
        .start_bounded(pilot.controller, 300, 2 * PILOT_TEST_RESERVATION)
        .unwrap();
    for _ in 0..20 {
        pilot.pic.advance_time(Duration::from_secs(1));
        if pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.result_sha256.is_some())
        {
            break;
        }
    }
    let (_, accepted) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    pilot.schedule(false);

    // Burn fixture cycles through ordinary replica accounting while admission is paused.
    let settings = |allocation| CanisterSettings {
        compute_allocation: Some(candid::Nat::from(allocation)),
        freezing_threshold: Some(candid::Nat::from(0u64)),
        ..Default::default()
    };
    pilot
        .pic
        .update_canister_settings(pilot.reviewer, Some(pilot.controller), settings(1u64))
        .unwrap();
    let status = pilot
        .pic
        .canister_status(pilot.reviewer, Some(pilot.controller))
        .unwrap();
    let balance = pilot.pic.cycle_balance(pilot.reviewer);
    let idle_per_day: u128 = status.idle_cycles_burned_per_day.0.try_into().unwrap();
    let target = 130_000_000_000;
    let elapsed = ((balance - target) * 86_400 / idle_per_day)
        .try_into()
        .unwrap();
    pilot.pic.advance_time(Duration::from_secs(elapsed));
    pilot.pic.tick();
    pilot
        .pic
        .update_canister_settings(pilot.reviewer, Some(pilot.controller), settings(0u64))
        .unwrap();
    let low_balance = pilot.pic.cycle_balance(pilot.reviewer);
    assert!(
        (50_000_000_000..150_000_000_000).contains(&low_balance),
        "balance was {low_balance}"
    );
    assert!(pilot.now() / 1_000_000_000 < deadline);

    pilot
        .start_bounded(pilot.controller, 300, 2 * PILOT_TEST_RESERVATION)
        .unwrap();
    let before = pilot.catalogue();
    let expected = before.service.unwrap();
    for _ in 0..2 {
        pilot.pic.advance_time(Duration::from_secs(16));
        let catalogue = pilot.tick_to_settlement();
        assert_eq!(catalogue.scanned_at_ns, before.scanned_at_ns);
        let service = catalogue.service.unwrap();
        assert!(service.enabled);
        assert_eq!(service.state, "Waiting for liquid cycle reserve");
        assert_eq!(service.jobs_started, expected.jobs_started);
        assert_eq!(service.source_calls, expected.source_calls);
        assert_eq!(service.pilot.unwrap().accounted_cycles, 0);
        let (_, retained) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
        assert_eq!(retained.result_sha256, accepted.result_sha256);
        assert_eq!(retained.result, accepted.result);
    }

    // Restore ample execution headroom before observing the automatic retry.
    let restored_balance = pilot
        .pic
        .add_cycles(pilot.reviewer, 10 * PILOT_TEST_RESERVATION);
    let recovered = (0..35)
        .find_map(|_| {
            pilot.pic.advance_time(Duration::from_secs(1));
            let service = pilot.tick_to_settlement().service.unwrap();
            (service.jobs_started > expected.jobs_started).then_some(service)
        })
        .unwrap_or_else(|| {
            panic!(
                "The scheduler did not resume after balance reached {restored_balance}: {}",
                pilot.catalogue().service.unwrap().state
            )
        });
    assert!(recovered.source_calls > expected.source_calls);
    println!(
        "At {low_balance} fixture cycles the certified catalogue retained its last scan and result through two waits. Automatic work resumed after restoring the fixture balance to {restored_balance} cycles."
    );
}

#[test]
#[ignore = "requires Node, the exact Reviewer package and a disposable HTTP gateway"]
fn prepared_pilot_operator_reads_certified_accounting_without_source_work() {
    let mut pilot = PreparedPilot::start();
    pilot.pic.set_time(SystemTime::now().into());
    let deadline = pilot.now() / 1_000_000_000 + 600;
    pilot.proposal(
        1000,
        31,
        PreparedPilot::membership_payload(),
        1,
        1,
        deadline,
    );
    let allowance = 2 * PILOT_TEST_RESERVATION;
    pilot
        .start_bounded(pilot.controller, 300, allowance)
        .unwrap();
    for _ in 0..20 {
        pilot.pic.advance_time(Duration::from_millis(200));
        if pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.result_sha256.is_some())
        {
            break;
        }
    }
    let (_, result) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    assert!(result.result_sha256.is_some());
    pilot.schedule(false);
    let before = pilot.catalogue();
    let expected = before.service.unwrap();
    let window = expected.pilot.as_ref().unwrap();
    assert!(expected.source_calls > 0 && !expected.enabled);

    let gateway = pilot.pic.make_live(None);
    let script =
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../web/inspect-prepared-pilot.mjs");
    let output = std::process::Command::new("node")
        .arg(script)
        .args([gateway.as_str(), &pilot.reviewer.to_text(), "--local"])
        .output()
        .unwrap();
    pilot.pic.stop_live();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let report: serde_json::Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(report["trust"], "disposable replica");
    assert_eq!(report["discovery"]["complete"], before.complete_discovery);
    assert_eq!(
        report["discovery"]["observedAtNs"],
        before.scanned_at_ns.unwrap().to_string()
    );
    let scheduler = &report["scheduler"];
    assert_eq!(scheduler["enabled"], false);
    assert_eq!(scheduler["state"], expected.state);
    assert_eq!(scheduler["jobsStarted"], expected.jobs_started.to_string());
    assert_eq!(scheduler["sourceCalls"], expected.source_calls.to_string());
    assert_eq!(
        scheduler["dailyAccountedCycles"],
        expected.reserved_today.to_string()
    );
    assert_eq!(scheduler["pilot"]["allowanceCycles"], allowance.to_string());
    assert_eq!(
        scheduler["pilot"]["accountedCycles"],
        window.accounted_cycles.to_string()
    );
    assert_eq!(
        scheduler["pilot"]["deadlineNs"],
        window.deadline_ns.to_string()
    );
    let row = report["entries"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["proposal"] == "1000")
        .unwrap();
    let observation = before.rows.iter().find(|row| row.id == 1000).unwrap();
    assert_eq!(row["analysis"], observation.state);
    assert_eq!(
        row["votingObservationAtNs"],
        observation
            .observed
            .as_ref()
            .unwrap()
            .received_at_ns
            .to_string()
    );
    let after = pilot.catalogue().service.unwrap();
    assert_eq!(after.source_calls, expected.source_calls);
    assert_eq!(after.jobs_started, expected.jobs_started);
    assert_eq!(after.reserved_today, expected.reserved_today);

    pilot.pic.advance_time(Duration::from_secs(120));
    let still_paused = pilot.tick_to_settlement().service.unwrap();
    assert!(!still_paused.enabled);
    assert_eq!(still_paused.jobs_started, expected.jobs_started);
    assert_eq!(still_paused.source_calls, expected.source_calls);
    assert_eq!(
        still_paused.pilot.unwrap().accounted_cycles,
        window.accounted_cycles
    );
    let (_, while_paused) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    assert_eq!(while_paused.result, result.result);

    pilot.schedule(true);
    let resumed = pilot.catalogue().service.unwrap();
    assert!(resumed.enabled);
    let resumed_window = resumed.pilot.unwrap();
    assert_eq!(resumed_window.deadline_ns, window.deadline_ns);
    assert_eq!(resumed_window.cycle_allowance, window.cycle_allowance);
    assert_eq!(resumed_window.accounted_cycles, window.accounted_cycles);
    pilot.pic.advance_time(Duration::from_secs(2));
    let settled = pilot.tick_to_settlement().service.unwrap();
    assert!(settled.jobs_started > expected.jobs_started);
    assert!(settled.source_calls > expected.source_calls);
    let settled_window = settled.pilot.unwrap();
    assert!(settled_window.accounted_cycles > window.accounted_cycles);
    assert_eq!(settled_window.deadline_ns, window.deadline_ns);

    pilot.schedule(false);
    pilot
        .pic
        .advance_time(Duration::from_nanos(window.deadline_ns - pilot.now() + 1));
    let expired = call::<Result<(), String>>(
        &pilot.pic,
        pilot.reviewer,
        pilot.controller,
        "set_prepared_schedule",
        encode_one(true).unwrap(),
    );
    assert_eq!(expired.unwrap_err(), "Pilot deadline reached");
    let final_state = pilot.tick_to_settlement().service.unwrap();
    assert!(!final_state.enabled);
    assert_eq!(final_state.jobs_started, settled.jobs_started);
    assert_eq!(final_state.source_calls, settled.source_calls);
    let (_, after_expiry) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    assert_eq!(after_expiry.result, result.result);
    println!(
        "The certified operator read started no work. Pause preserved the result and ledger, resume kept the original deadline and charged new work, and resume after expiry was refused."
    );
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_window_stops_when_remaining_allowance_cannot_fund_another_job() {
    let pilot = PreparedPilot::start();
    let allowance = PILOT_TEST_RESERVATION;
    assert!(pilot.start_bounded(pilot.viewer, 90, allowance).is_err());
    assert!(pilot.start_bounded(pilot.controller, 0, allowance).is_err());
    assert!(
        pilot
            .start_bounded(pilot.controller, 7201, allowance)
            .is_err()
    );
    assert!(
        pilot
            .start_bounded(pilot.controller, 90, allowance - 1)
            .is_err()
    );
    assert!(
        pilot
            .start_bounded(pilot.controller, 90, 500_000_000_001)
            .is_err()
    );
    pilot
        .start_bounded(pilot.controller, 90, allowance)
        .unwrap();
    assert!(
        pilot
            .start_bounded(pilot.controller, 120, allowance)
            .is_err()
    );

    let stopped = pilot
        .bounded_stop("Pilot allowance reached")
        .service
        .unwrap();
    assert_eq!(stopped.jobs_started, 1);
    let window = stopped.pilot.unwrap();
    assert_eq!(window.cycle_allowance, allowance);
    assert_eq!(window.accounted_cycles, stopped.reserved_today);
    assert!(window.accounted_cycles > 0 && window.accounted_cycles <= allowance);
    pilot.pic.advance_time(Duration::from_secs(86_400));
    let still_stopped = pilot.tick_to_settlement().service.unwrap();
    assert_eq!(still_stopped.jobs_started, stopped.jobs_started);
    assert_eq!(
        still_stopped.pilot.unwrap().accounted_cycles,
        window.accounted_cycles
    );
    println!(
        "The pilot stopped after one settled discovery because its remaining allowance could not cover another full job reservation."
    );
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_window_keeps_the_fenced_reservation_across_utc_rollover() {
    let pilot = PreparedPilot::start();
    let sample = pilot.now() / 1_000_000_000;
    let midnight = (sample / 86_400 + 1) * 86_400;
    pilot
        .pic
        .advance_time(Duration::from_secs(midnight - sample - 4));
    pilot
        .start_bounded(pilot.controller, 20, PILOT_TEST_RESERVATION)
        .unwrap();
    pilot.pic.advance_time(Duration::from_secs(2));
    let admitted = (0..25)
        .find_map(|_| {
            pilot.pic.tick();
            let service = pilot.catalogue().service.unwrap();
            (service.state == "Checking proposal sources").then_some(service)
        })
        .expect("pilot admitted a job before midnight");
    assert_eq!(
        admitted.pilot.unwrap().accounted_cycles,
        PILOT_TEST_RESERVATION
    );
    pilot.schedule(false);
    let release = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
    pilot.upgrade_from_release(&release);
    pilot.pic.advance_time(Duration::from_secs(5));
    let resume = call::<Result<(), String>>(
        &pilot.pic,
        pilot.reviewer,
        pilot.controller,
        "set_prepared_schedule",
        encode_one(true).unwrap(),
    );
    assert_eq!(resume.unwrap_err(), "Pilot allowance reached");
    let paused = pilot.tick_to_settlement().service.unwrap();
    assert!(!paused.enabled);
    assert_eq!(paused.jobs_started, admitted.jobs_started);
    assert_eq!(
        paused.pilot.unwrap().accounted_cycles,
        PILOT_TEST_RESERVATION
    );
    println!(
        "Pausing an admitted job retained its full pilot reservation across midnight and a legacy resume could not reset it."
    );
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_window_fences_outstanding_work_at_the_deadline() {
    let pilot = PreparedPilot::start();
    pilot
        .start_bounded(pilot.controller, 5, 500_000_000_000)
        .unwrap();
    pilot.pic.advance_time(Duration::from_secs(1));
    let admitted = (0..30)
        .find_map(|_| {
            pilot.pic.tick();
            let status = pilot.catalogue().service.unwrap();
            (status.state == "Checking proposal sources").then_some(status)
        })
        .expect("discovery was outstanding before the pilot deadline");
    let window = admitted.pilot.unwrap();
    assert_eq!(window.accounted_cycles, PILOT_TEST_RESERVATION);
    pilot.pic.advance_time(Duration::from_secs(5));
    let stopped = pilot.bounded_stop("Pilot deadline reached");
    assert!(stopped.rows.is_empty());
    let service = stopped.service.unwrap();
    assert_eq!(service.jobs_started, admitted.jobs_started);
    let accounted = service.pilot.unwrap().accounted_cycles;
    // A callback can settle at the deadline before the timer fences it.
    // Its measured charge replaces the reservation in that ordering.
    assert!((1..=window.accounted_cycles).contains(&accounted));
    pilot.pic.advance_time(Duration::from_secs(600));
    let later = pilot.tick_to_settlement().service.unwrap();
    assert_eq!(later.state, "Pilot deadline reached");
    assert_eq!(later.jobs_started, admitted.jobs_started);
    assert_eq!(later.source_calls, service.source_calls);
    assert_eq!(later.pilot.unwrap().accounted_cycles, accounted);
    println!(
        "The scheduler reached its deadline with a discovery outstanding, then remained paused with no additional source calls."
    );
}

#[test]
#[ignore = "requires exact candidate Reviewer and disposable canonical NNS sources"]
fn prepared_pilot_budget_stops_new_work_and_preserves_the_signed_result() {
    let pilot = PreparedPilot::start();
    let deadline = pilot.now() / 1_000_000_000 + 2 * 86_400;
    pilot.proposal(
        1000,
        31,
        PreparedPilot::membership_payload(),
        1,
        1,
        deadline,
    );
    pilot.schedule(true);
    for _ in 0..20 {
        pilot.pic.advance_time(Duration::from_secs(1));
        if pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.result_sha256.is_some())
        {
            break;
        }
    }
    let (_, prepared) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    let revision = prepared.result_sha256.unwrap();
    pilot.schedule(false);

    // Pause between admission and settlement. The durable reservation covers
    // an attempt whose callback can no longer settle the accounting.
    let admitted_before_pause = pilot.catalogue().service.unwrap();
    let interrupted = (admitted_before_pause.daily_allowance
        - admitted_before_pause.reserved_today)
        / PILOT_TEST_RESERVATION;
    for _ in 0..interrupted {
        let jobs = pilot.catalogue().service.unwrap().jobs_started;
        pilot.schedule(true);
        pilot
            .pic
            .advance_time(Duration::from_secs(1) + Duration::from_millis(10));
        for _ in 0..25 {
            pilot.pic.tick();
            if pilot.catalogue().service.unwrap().state == "Checking proposal sources" {
                break;
            }
        }
        let running = pilot.catalogue().service.unwrap();
        assert_eq!(running.jobs_started, jobs + 1);
        assert_eq!(running.state, "Checking proposal sources");
        pilot.schedule(false);
        pilot.tick_to_settlement();
        assert_eq!(
            pilot.catalogue().service.unwrap().reserved_today,
            running.reserved_today
        );
    }

    pilot.schedule(true);
    pilot.pic.advance_time(Duration::from_secs(2));
    let exhausted = pilot.tick_to_settlement().service.unwrap();
    assert_eq!(exhausted.state, "Daily work allowance reached");
    assert!(exhausted.reserved_today < exhausted.daily_allowance);
    assert_eq!(
        read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000)
            .1
            .result_sha256,
        Some(revision)
    );

    pilot.pic.advance_time(Duration::from_secs(60 * 60));
    let still_exhausted = pilot.tick_to_settlement().service.unwrap();
    assert_eq!(still_exhausted.jobs_started, exhausted.jobs_started);
    assert_eq!(still_exhausted.source_calls, exhausted.source_calls);

    let now = pilot.now() / 1_000_000_000;
    pilot
        .pic
        .advance_time(Duration::from_secs((now / 86_400 + 1) * 86_400 - now + 1));
    let resumed = pilot.tick_to_settlement().service.unwrap();
    assert!(resumed.jobs_started > exhausted.jobs_started);
    assert!(resumed.reserved_today < exhausted.reserved_today);
    assert!(resumed.source_calls > exhausted.source_calls);
    assert!(
        read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000)
            .1
            .result
            .is_some()
    );
    println!(
        "PILOT_ALLOWANCE {}",
        serde_json::json!({
            "jobsBeforePause": exhausted.jobs_started,
            "settledCallsBeforePause": exhausted.source_calls,
            "accountedCyclesBeforePause": exhausted.reserved_today,
            "allowance": exhausted.daily_allowance,
            "interruptedReservations": interrupted,
            "afterRolloverAccountedCycles": resumed.reserved_today,
            "afterRolloverJobs": resumed.jobs_started
        })
    );
    pilot.schedule(false);
}

#[test]
#[ignore = "requires exact predecessor and candidate, slow fixtures and a disposable fiduciary subnet"]
fn prepared_mixed_admission_captures_older_supported_work_at_production_prices() {
    const RETAINED: u64 = 1000;
    const SLOW: u64 = 1001;
    const TRANSIENT: u64 = 1002;
    const OMITTED: u64 = 1003;
    const NO_PAYLOAD: u64 = 1004;
    const TWO_HOUR_ALLOWANCE: u128 = 500_000_000_000;
    let fixture = PathBuf::from(std::env::var_os("PREPARED_SLOW_SOURCE_WASM").unwrap());
    let predecessor = PathBuf::from(std::env::var_os("PREPARED_PREVIOUS_RELEASE_DIR").unwrap());
    let candidate = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
    let pilot =
        PreparedPilot::install_on_subnet(std::fs::read(fixture).unwrap(), &predecessor, true);
    pilot.pic.set_time(SystemTime::now().into());
    let governance = pilot.sources.governance;
    let delay = pilot.pic.create_canister_on_subnet(
        Some(pilot.controller),
        None,
        pilot.pic.topology().get_fiduciary().unwrap(),
    );
    pilot.pic.install_canister(
        delay,
        std::fs::read(std::env::var_os("PREPARED_SLOW_SOURCE_WASM").unwrap()).unwrap(),
        encode_args(()).unwrap(),
        Some(pilot.controller),
    );
    let configure_delay = |proposal, milliseconds| {
        call::<()>(
            &pilot.pic,
            governance,
            pilot.controller,
            "configure_mixed_delay",
            encode_args((delay, proposal, milliseconds)).unwrap(),
        );
    };
    let settle_until = |until: &dyn Fn(&PreparedCatalogue) -> bool, max_rounds| {
        for step in 0..max_rounds {
            pilot.pic.advance_time(Duration::from_millis(100));
            pilot.pic.tick();
            if step % 5 == 0 {
                let current = pilot.catalogue();
                if until(&current) {
                    return current;
                }
            }
        }
        panic!(
            "expected state before fixture bound: {:?}",
            pilot.catalogue().service.map(|s| s.state)
        );
    };
    let deadline = pilot.now() / 1_000_000_000 + 640;
    let member = |id| pilot.proposal(id, 31, PreparedPilot::membership_payload(), 1, 1, deadline);
    let has_result = |catalogue: &PreparedCatalogue, id| {
        catalogue
            .rows
            .iter()
            .any(|row| row.id == id && row.result_sha256.is_some())
    };
    let calls = || {
        let raw = pilot
            .pic
            .query_call(
                governance,
                pilot.viewer,
                "mixed_individual_calls",
                encode_args(()).unwrap(),
            )
            .unwrap();
        decode_one::<Vec<(u64, u32)>>(&raw)
            .unwrap()
            .into_iter()
            .collect::<std::collections::BTreeMap<_, _>>()
    };

    member(RETAINED);
    configure_delay(RETAINED, 4_000u64);
    pilot
        .start_bounded(pilot.controller, 300, TWO_HOUR_ALLOWANCE)
        .unwrap();
    settle_until(
        &|state| {
            state
                .rows
                .iter()
                .any(|row| row.id == RETAINED && row.state.contains("Call deadline has expired"))
        },
        270,
    );
    configure_delay(RETAINED, 0u64);
    settle_until(&|state| has_result(state, RETAINED), 780);
    let (retained_proof, retained) = read(&pilot.pic, pilot.reviewer, pilot.viewer, RETAINED);
    let accepted = retained.result_sha256.unwrap();
    pilot.schedule(false);

    call::<()>(
        &pilot.pic,
        governance,
        pilot.controller,
        "configure_mixed_listing",
        encode_args((OMITTED, Some(TRANSIENT))).unwrap(),
    );
    call::<()>(
        &pilot.pic,
        governance,
        pilot.controller,
        "configure_demo_pagination",
        encode_args((3u32, None::<u64>)).unwrap(),
    );
    for id in [SLOW, TRANSIENT, OMITTED] {
        member(id);
    }
    pilot.proposal(NO_PAYLOAD, 31, vec![], 1, 1, deadline);
    for id in 1010..1020 {
        match id % 3 {
            0 => pilot.proposal_with_action(
                id,
                Some(Action::Motion {
                    motion_text: "Synthetic motion".into(),
                }),
                1,
                Some(1),
                Some(deadline),
            ),
            1 => pilot.proposal_with_action(
                id,
                Some(Action::InstallCode(candid::Reserved)),
                1,
                Some(1),
                Some(deadline),
            ),
            _ => pilot.proposal(id, 31, PreparedPilot::membership_payload(), 4, 1, deadline),
        }
    }
    // The old policy fills every spare slot with the newest non-reviewable rows.
    pilot
        .start_bounded(pilot.controller, 300, TWO_HOUR_ALLOWANCE)
        .unwrap();
    let prior = settle_until(
        &|c| {
            c.rows.len() == 8
                && c.rows
                    .iter()
                    .all(|row| ![SLOW, TRANSIENT, OMITTED].contains(&row.id))
        },
        900,
    );
    assert!(prior.rows.iter().any(|row| row.id == RETAINED));
    assert!(!prior.complete_discovery);
    pilot.schedule(false);
    pilot.upgrade_from_release(&candidate);
    assert!(!pilot.catalogue().service.unwrap().enabled);
    assert_eq!(
        read(&pilot.pic, pilot.reviewer, pilot.viewer, RETAINED)
            .0
            .snapshot_bytes,
        retained_proof.snapshot_bytes
    );

    configure_delay(SLOW, 4_000u64);
    let before = pilot.catalogue().service.unwrap();
    let initial_liquid = pilot.pic.cycle_balance(pilot.reviewer);
    let began = pilot.now();
    pilot
        .start_bounded(pilot.controller, 300, TWO_HOUR_ALLOWANCE)
        .unwrap();
    let repaired = settle_until(
        &|c| {
            c.complete_discovery
                && [RETAINED, SLOW, TRANSIENT, OMITTED]
                    .iter()
                    .all(|&id| has_result(c, id))
        },
        1750,
    );
    let coverage = repaired
        .coverage
        .as_ref()
        .expect("bounded certified coverage");
    assert_eq!(coverage.proposals_observed, 15);
    assert_eq!(coverage.eligible_not_admitted, 0);
    assert_eq!(
        (
            coverage.unsupported,
            coverage.recognised_only,
            coverage.historical_unavailable
        ),
        (3, 3, 4)
    );
    assert!(coverage.source_issues.is_empty());
    assert!(coverage.missing_payload > 0);
    assert!(repaired.rows.iter().all(|row| row.id <= NO_PAYLOAD));
    let stats = repaired.service.unwrap();
    let diagnostics = stats.acquisition.as_ref().unwrap();
    assert!(diagnostics.other_source_rejects >= 1);
    assert_eq!(diagnostics.job_deadlines, 0);
    assert!(
        diagnostics.call_deadlines_by_method.is_empty(),
        "{:?}",
        diagnostics.call_deadlines_by_method
    );
    assert!(stats.peak_batch_prepayment > 220_000_000_000);
    assert!(stats.peak_batch_prepayment < 250_000_000_000);
    let charged = stats.pilot.unwrap().accounted_cycles;
    assert!(charged < TWO_HOUR_ALLOWANCE - 250_000_000_000);
    let checked = calls();
    assert!(checked.get(&TRANSIENT).copied().unwrap_or(0) >= 2);
    assert_eq!(checked.get(&NO_PAYLOAD), Some(&1));
    // Some old rows could have been hydrated before the cutover. None are
    // repeatedly hydrated while positive preparation and retry are in flight.
    assert!(
        checked
            .iter()
            .filter(|(id, _)| **id >= 1010)
            .all(|(_, count)| *count <= 1)
    );
    let ready_at = pilot.now();
    let balance_decrease = initial_liquid.saturating_sub(pilot.pic.cycle_balance(pilot.reviewer));
    for id in [SLOW, TRANSIENT, OMITTED] {
        let (proof, fresh) = read(&pilot.pic, pilot.reviewer, pilot.viewer, id);
        let second = read_result(
            &pilot.pic,
            pilot.reviewer,
            super_reader(),
            id,
            fresh.result_sha256.unwrap(),
        )
        .unwrap();
        assert_eq!(second.snapshot_bytes, proof.snapshot_bytes);
    }
    assert_eq!(calls(), checked);
    assert_eq!(
        read(&pilot.pic, pilot.reviewer, pilot.viewer, RETAINED)
            .1
            .result_sha256,
        Some(accepted)
    );

    pilot.schedule(false);
    let mut gateway_pic = PocketIc::new_from_existing_instance(
        pilot.pic.get_server_url(),
        pilot.pic.instance_id(),
        Some(60_000),
    );
    let gateway = gateway_pic.make_live(None);
    let proof = std::process::Command::new("node")
        .current_dir(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../web"))
        .args(["--input-type=module", "-e", r#"
            import assert from 'node:assert/strict';
            import { connectPrepared, readPreparedCatalogue, readPreparedReply } from './prepared-spike-client.mjs';
            const [host, canisterId, ...proposals] = process.argv.slice(1);
            const connection = await connectPrepared({ host, canisterId, local: true });
            const { rows } = await readPreparedCatalogue(await connection.catalogue(), connection.trust);
            for (const id of proposals.map(BigInt)) {
              const { result_sha256: [revision] } = rows.find(row => row.id === id);
              const result = await readPreparedReply(await connection.result(id, revision), connection.trust);
              assert.equal(result.snapshot.proposal[0], id);
              assert.ok(result.review.report.scenarios[0].completed && result.membership);
            }
        "#, gateway.as_str(), &pilot.reviewer.to_text(), &SLOW.to_string(), &TRANSIENT.to_string(), &OMITTED.to_string()])
        .output().unwrap();
    gateway_pic.stop_live();
    assert!(
        proof.status.success(),
        "{}",
        String::from_utf8_lossy(&proof.stderr)
    );
    assert_eq!(calls(), checked);

    // The scheduled guard must yield to an ordinary foreground request
    // without admitting a competing expensive capture.
    pilot.schedule(true);
    for _ in 0..40 {
        pilot.pic.advance_time(Duration::from_millis(100));
        pilot.pic.tick();
        if pilot.catalogue().service.unwrap().state == "Checking proposal sources" {
            break;
        }
    }
    assert_eq!(
        pilot.catalogue().service.unwrap().state,
        "Checking proposal sources"
    );
    let foreground = || {
        call::<Result<LiveResponse<LiveReview>, String>>(
            &pilot.pic,
            pilot.reviewer,
            pilot.viewer,
            "review_on_demand",
            encode_one(vec![RETAINED]).unwrap(),
        )
    };
    assert!(
        matches!(foreground(), Err(reason) if reason == "another on-demand request is running")
    );
    settle_until(
        &|c| {
            c.service
                .as_ref()
                .and_then(|s| s.acquisition.as_ref())
                .is_some_and(|counts| counts.foreground_yields > 0)
        },
        300,
    );
    assert!(foreground().unwrap().outcome.unwrap().report.scenarios[0].completed);

    // A deadline or list omission cannot retire an accepted open observation.
    // Require the public exact lifecycle recheck to retire a closed revision.
    pilot.schedule(false);
    configure_delay(SLOW, 0u64);
    let closed_deadline = pilot.now() / 1_000_000_000;
    let closing_revision = read(&pilot.pic, pilot.reviewer, pilot.viewer, SLOW)
        .1
        .result_sha256
        .unwrap();
    pilot.proposal(
        SLOW,
        31,
        PreparedPilot::membership_payload(),
        2,
        2,
        closed_deadline,
    );
    pilot.schedule(true);
    settle_until(
        &|c| {
            c.rows.iter().any(|row| {
                row.id == SLOW
                    && row.state == "Voting closed"
                    && row.result_sha256.is_none()
                    && row
                        .observed
                        .as_ref()
                        .is_some_and(|observation| observation.hydrated == Some(true))
            })
        },
        1450,
    );
    assert!(
        read_result(
            &pilot.pic,
            pilot.reviewer,
            pilot.viewer,
            SLOW,
            closing_revision
        )
        .is_err()
    );
    assert_eq!(
        read(&pilot.pic, pilot.reviewer, pilot.viewer, RETAINED)
            .1
            .result_sha256,
        Some(accepted)
    );
    pilot.schedule(false);

    // Restore the exact current production WASM while paused and verify that
    // it can read candidate state and the original accepted revision.
    let before_rollback = read(&pilot.pic, pilot.reviewer, pilot.viewer, RETAINED)
        .0
        .snapshot_bytes;
    pilot.upgrade_from_release(&predecessor);
    assert!(!pilot.catalogue().service.unwrap().enabled);
    assert_eq!(
        read(&pilot.pic, pilot.reviewer, pilot.viewer, RETAINED)
            .0
            .snapshot_bytes,
        before_rollback
    );
    println!(
        "MIXED_FIDUCIARY {}",
        serde_json::json!({
            "listed": coverage.proposals_observed, "prepared": 4,
            "elapsedVirtualNanoseconds": ready_at - began,
            "olderSupportedAdmissions": 3,
            "sourceCallsSinceCutover": stats.source_calls - before.source_calls,
            "peakBatchPrepaymentCycles": stats.peak_batch_prepayment,
            "accountedCycles": charged, "observedBalanceDecrease": balance_decrease,
            "temporarySourceRejects": diagnostics.other_source_rejects,
            "unpreparedClassifications": {
                "unsupported": coverage.unsupported, "recognisedOnly": coverage.recognised_only,
                "historicalUnavailable": coverage.historical_unavailable,
            },
            "physicalIndividualCallsByProposal": checked,
        })
    );

    fn super_reader() -> Principal {
        id(196, 9)
    }
}

#[test]
#[ignore = "requires the two frozen Reviewer packages and the delayed source fixture"]
fn preparedness_pipeline_qualifies_delayed_foreground_and_background_sources() {
    let candidate = PathBuf::from(std::env::var_os("PREPARED_RELEASE_DIR").unwrap());
    let predecessor = PathBuf::from(std::env::var_os("PREPARED_PREVIOUS_RELEASE_DIR").unwrap());
    let wasm = std::fs::read(std::env::var_os("PREPARED_SLOW_SOURCE_WASM").unwrap()).unwrap();
    let pilot = PreparedPilot::install_on_subnet(wasm.clone(), &predecessor, true);
    pilot.pic.set_time(SystemTime::now().into());
    let delay = pilot.pic.create_canister_on_subnet(
        Some(pilot.controller),
        None,
        pilot.pic.topology().get_fiduciary().unwrap(),
    );
    pilot.pic.install_canister(
        delay,
        wasm,
        encode_args(()).unwrap(),
        Some(pilot.controller),
    );
    let proposal_end = pilot.now() / 1_000_000_000 + 14_400;
    call::<()>(
        &pilot.pic,
        pilot.sources.governance,
        pilot.controller,
        "configure_mixed_listing",
        encode_args((1001u64, Some(1000u64))).unwrap(),
    );
    let step = || {
        pilot.pic.advance_time(Duration::from_millis(250));
        pilot.pic.tick();
    };
    let wait =
        |label: &str, limit_seconds: usize, satisfied: &dyn Fn(&PreparedCatalogue) -> bool| {
            for step_number in 0..limit_seconds * 4 {
                step();
                if step_number % 8 == 0 {
                    let current = pilot.catalogue();
                    if satisfied(&current) {
                        return current;
                    }
                }
            }
            let state = pilot.catalogue();
            panic!(
                "{label}: {:?}, entries {:?}",
                state.service.map(|s| (
                    s.state,
                    s.jobs_started,
                    s.source_calls,
                    s.acquisition.map(|a| (
                        a.job_deadlines,
                        a.call_deadlines_by_method,
                        a.other_source_rejects
                    ))
                )),
                state
                    .rows
                    .iter()
                    .map(|row| (row.id, &row.state, row.result_sha256.is_some()))
                    .collect::<Vec<_>>()
            );
        };
    let put = |key: String, payload: Vec<u8>| {
        call::<()>(
            &pilot.pic,
            pilot.sources.registry,
            pilot.controller,
            "set_direct_registry_record",
            encode_args((key, Some(payload))).unwrap(),
        );
    };
    put(
        "subnet_list".into(),
        pb::subnet::v1::SubnetListRecord {
            subnets: (0..126)
                .map(|subnet| id(22, subnet).as_slice().to_vec())
                .collect(),
        }
        .encode_to_vec(),
    );
    for (subnet, first, size) in [(0, 1, 7), (1, 51, 13)] {
        put(
            format!("subnet_record_{}", id(22, subnet)),
            pb::subnet::v1::SubnetRecord {
                membership: (first..first + size)
                    .map(|node| id(21, node).as_slice().to_vec())
                    .collect(),
                subnet_type: 1,
                replica_version_id: "release-a".into(),
                ..Default::default()
            }
            .encode_to_vec(),
        );
    }
    // The seven-node fixture has eight distinct operators and registered sites,
    // including the incoming node. The thirteen-node committee spans ten different operators and sites.
    for index in 0..20u16 {
        let operator = id(23, index + 2);
        let site = format!("readiness{index}");
        put(
            format!("node_operator_record_{operator}"),
            pb::node_operator::v1::NodeOperatorRecord {
                node_operator_principal_id: operator.as_slice().to_vec(),
                node_provider_principal_id: id(24, index + 2).as_slice().to_vec(),
                dc_id: site.clone(),
                ..Default::default()
            }
            .encode_to_vec(),
        );
        put(
            format!("data_center_record_{site}"),
            pb::dc::v1::DataCenterRecord {
                id: site,
                region: format!("EU,GB,Fixture{}", index),
                owner: format!("Owner {index}"),
                gps: Some(pb::dc::v1::Gps {
                    latitude: 42.0 + f32::from(index),
                    longitude: 1.0 + f32::from(index),
                }),
            }
            .encode_to_vec(),
        );
    }
    for (node, operator) in (1..=7)
        .zip(2..=8)
        .chain((51..=63).zip((12..=21).cycle()))
        .chain([(1201, 9), (1202, 21)])
    {
        put(
            format!("node_record_{}", id(21, node)),
            pb::node::v1::NodeRecord {
                node_operator_id: id(23, operator).as_slice().to_vec(),
                ..Default::default()
            }
            .encode_to_vec(),
        );
    }
    let small = PreparedPilot::membership_payload();
    let larger = encode_one(Change {
        subnet_id: id(22, 1),
        node_ids_add: vec![id(21, 1202)],
        node_ids_remove: vec![id(21, 51)],
    })
    .unwrap();
    pilot.proposal(1000, 31, small.clone(), 1, 1, proposal_end);
    pilot.proposal(1001, 31, larger, 1, 1, proposal_end);
    for proposal in 1010..1022 {
        let action = match proposal % 3 {
            0 => Action::Motion {
                motion_text: "Fixture motion".into(),
            },
            1 => Action::InstallCode(candid::Reserved),
            _ => Action::ExecuteNnsFunction(ExecuteNnsFunction {
                nns_function: 31,
                payload: small.clone(),
            }),
        };
        pilot.proposal_with_action(
            proposal,
            Some(action),
            if proposal % 3 == 2 { 4 } else { 1 },
            Some(1),
            Some(proposal_end),
        );
    }
    let paginate = |limit| {
        call::<()>(
            &pilot.pic,
            pilot.sources.governance,
            pilot.controller,
            "configure_demo_pagination",
            encode_args((limit, None::<u64>)).unwrap(),
        );
    };
    paginate(10u32);
    for source in [pilot.sources.governance, pilot.sources.registry] {
        call::<()>(
            &pilot.pic,
            source,
            pilot.controller,
            "configure_pipeline_delay",
            encode_args((
                delay,
                vec![4_250u64, 4_750, 3_900, 6_100, 4_400, 2_800, 2_900],
            ))
            .unwrap(),
        );
    }
    let counts = |source| -> Vec<u32> {
        decode_one(
            &pilot
                .pic
                .query_call(
                    source,
                    pilot.viewer,
                    "pipeline_calls",
                    encode_args(()).unwrap(),
                )
                .unwrap(),
        )
        .unwrap()
    };
    pilot
        .start_bounded(pilot.controller, 1_800, 500_000_000_000)
        .unwrap();
    let failed = wait(
        "the installed waits reproduce zero-result listing",
        60,
        &|state| {
            state.coverage.as_ref().is_some_and(|coverage| {
                coverage.proposals_observed == 0 && !coverage.source_issues.is_empty()
            })
        },
    );
    assert!(failed.rows.is_empty());
    assert!(!failed.complete_discovery);
    assert_eq!(
        failed
            .service
            .unwrap()
            .acquisition
            .unwrap()
            .call_deadlines_by_method
            .get("list_proposals"),
        Some(&2)
    );
    pilot.schedule(false);
    for _ in 0..48 {
        step();
    }
    pilot.upgrade_from_release(&candidate);
    let baseline_counts = counts(pilot.sources.governance);
    let start = pilot.now();
    let start_cycles = pilot.pic.cycle_balance(pilot.reviewer);
    pilot
        .start_bounded(pilot.controller, 3_600, 500_000_000_000)
        .unwrap();
    let discovered = wait("full mixed catalogue after delayed pages", 140, &|state| {
        state.complete_discovery
            && state
                .coverage
                .as_ref()
                .is_some_and(|coverage| coverage.proposals_observed == 14)
    });
    let discovery_counts: Vec<_> = counts(pilot.sources.governance)
        .into_iter()
        .zip(baseline_counts)
        .map(|(after, before)| after - before)
        .collect();
    println!(
        "PIPELINE_DISCOVERY {}",
        serde_json::json!({
            "seconds": (pilot.now()-start) as f64/1e9, "callsByStage":discovery_counts,
            "proposals":14, "supported":2,
        })
    );
    assert_eq!(
        discovered.rows.iter().map(|row| row.id).collect::<Vec<_>>(),
        [1001, 1000]
    );
    assert!(discovered.coverage.as_ref().unwrap().unsupported >= 4);
    assert_eq!(
        discovered.coverage.as_ref().unwrap().historical_unavailable,
        4
    );
    let ready = wait(
        "both committees must contain full certified topology",
        440,
        &|state| state.rows.len() == 2 && state.rows.iter().all(|row| row.result_sha256.is_some()),
    );
    let time_ready = pilot.now();
    let settled = wait("the next admitted reservation settles", 30, &|state| {
        state.service.as_ref().unwrap().state != "Checking proposal sources"
    });
    let stats = settled.service.as_ref().unwrap();
    let diagnostics = stats.acquisition.as_ref().unwrap();
    assert_eq!(diagnostics.job_deadlines, 0);
    assert_eq!(
        diagnostics.call_deadlines_by_method.get("list_proposals"),
        Some(&2)
    );
    assert_eq!(
        diagnostics.call_deadlines_by_method.values().sum::<u64>(),
        2
    );
    assert!(diagnostics.other_source_rejects > 0);
    assert!(stats.peak_batch_prepayment > 220_000_000_000);
    assert!(stats.peak_batch_prepayment < 250_000_000_000);
    assert!(
        stats.pilot.as_ref().unwrap().accounted_cycles < 250_000_000_000,
        "unexpected settled accounting: {:?}",
        stats.pilot.as_ref().unwrap().accounted_cycles
    );
    let source_counts = counts(pilot.sources.governance);
    let registry_counts = counts(pilot.sources.registry);
    #[derive(CandidType, serde::Deserialize)]
    struct Topology {
        nodes: std::collections::BTreeMap<
            Principal,
            nexus_review_engine::Record<nexus_review_engine::Node>,
        >,
        operators: std::collections::BTreeMap<
            Principal,
            nexus_review_engine::Record<nexus_review_engine::Operator>,
        >,
        data_centers: std::collections::BTreeMap<
            String,
            nexus_review_engine::Record<nexus_review_engine::DataCenter>,
        >,
    }
    type PipelineMembershipResult = (
        u16,
        Sources,
        LiveReview,
        Vec<LiveReceipt>,
        Option<Vec<PreparedSourceReply>>,
        Topology,
    );
    let mut bases = Vec::new();
    for (id, size) in [(1000, 7), (1001, 13)] {
        let (proof, state) = read(&pilot.pic, pilot.reviewer, pilot.viewer, id);
        assert_eq!(state.result_schema, Some(7), "{id}");
        let (_, _, response, receipts, wire, profiles): PipelineMembershipResult =
            candid::decode_args(state.result.as_ref().unwrap()).unwrap();
        assert!(response.report.scenarios[0].completed && wire.is_some());
        assert_eq!(response.listed_subnets, 1);
        assert_eq!(response.total_listed_subnets, Some(126));
        assert_eq!(profiles.nodes.len(), size + 1);
        assert!(
            profiles
                .nodes
                .values()
                .all(|row| matches!(row, nexus_review_engine::Record::Present { .. }))
        );
        assert!(
            profiles
                .operators
                .values()
                .all(|row| matches!(row, nexus_review_engine::Record::Present { .. }))
        );
        assert!(
            profiles
                .data_centers
                .values()
                .all(|row| matches!(row, nexus_review_engine::Record::Present { .. }))
        );
        assert!(receipts.iter().all(|r| r.reject.is_none()));
        let revision = state.result_sha256.unwrap();
        let second = read_result(
            &pilot.pic,
            pilot.reviewer,
            Principal::self_authenticating(b"readiness independent reader"),
            id,
            revision,
        )
        .unwrap();
        assert_eq!(proof.snapshot_bytes, second.snapshot_bytes);
        let basis = ready
            .rows
            .iter()
            .find(|row| row.id == id)
            .unwrap()
            .evidence_basis
            .as_ref()
            .unwrap();
        bases.push((
            id,
            revision,
            basis.registry_version.unwrap(),
            basis.refresh_after_ns,
        ));
        println!(
            "PIPELINE_RESULT {}",
            serde_json::json!({
                "proposal":id, "committee":size, "pin":basis.registry_version, "receiptCount":receipts.len(),
                "retainedReplyCount":wire.unwrap().len(), "preparedSeconds":(basis.prepared_at_ns-start) as f64/1e9,
                "receiptStageSeconds":(receipts.last().unwrap().observed_at - receipts[0].observed_at) as f64/1e9,
                "resultBytes":state.result.as_ref().unwrap().len(),
            })
        );
    }
    assert_eq!(counts(pilot.sources.governance), source_counts);
    assert_eq!(counts(pilot.sources.registry), registry_counts);
    println!(
        "PIPELINE_READY {}",
        serde_json::json!({
            "seconds":(time_ready-start) as f64/1e9,"governanceCallsByStage":source_counts,"registryCallsByStage":registry_counts,
            "charged":stats.pilot.as_ref().unwrap().accounted_cycles,"peakTemporaryCycles":stats.peak_batch_prepayment,
            "balanceDecrease":start_cycles - pilot.pic.cycle_balance(pilot.reviewer),
        })
    );
    pilot.schedule(false);
    let mut live = PocketIc::new_from_existing_instance(
        pilot.pic.get_server_url(),
        pilot.pic.instance_id(),
        Some(60_000),
    );
    let gateway = live.make_live(None);
    let proof = std::process::Command::new("node").current_dir(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../web"))
        .args(["--input-type=module", "-e", r#"
            import assert from 'node:assert/strict';
            import { connectPrepared, readPreparedCatalogue, readPreparedReply } from './prepared-spike-client.mjs';
            const [host, canisterId] = process.argv.slice(1);
            const connection = await connectPrepared({ host, canisterId, local: true });
            const { rows } = await readPreparedCatalogue(await connection.catalogue(), connection.trust);
            for (const id of [1000n, 1001n]) {
              const { result_sha256: [revision] } = rows.find(row => row.id === id);
              const result = await readPreparedReply(await connection.result(id, revision), connection.trust);
              assert.ok(result.review.report.scenarios[0].completed && result.membership);
            }
        "#, gateway.as_str(), &pilot.reviewer.to_text()]).output().unwrap();
    live.stop_live();
    assert!(
        proof.status.success(),
        "{}",
        String::from_utf8_lossy(&proof.stderr)
    );
    assert_eq!(counts(pilot.sources.governance), source_counts);
    assert_eq!(counts(pilot.sources.registry), registry_counts);

    paginate(4u32);
    let before_smaller_pages = counts(pilot.sources.governance);
    let small_page_start = pilot.now();
    pilot.schedule(true);
    let recent = pilot.catalogue().scanned_at_ns;
    let smaller = wait(
        "smaller first pages cover the same mixed catalogue",
        150,
        &|state| {
            state.scanned_at_ns > recent
                && state.complete_discovery
                && state
                    .coverage
                    .as_ref()
                    .is_some_and(|c| c.proposals_observed == 14)
        },
    );
    let small_page_counts: Vec<_> = counts(pilot.sources.governance)
        .into_iter()
        .zip(before_smaller_pages)
        .map(|(after, before)| after - before)
        .collect();
    println!(
        "PIPELINE_SMALL_PAGES {}",
        serde_json::json!({
            "seconds":(smaller.scanned_at_ns.unwrap()-small_page_start) as f64/1e9,
            "callsByStage":small_page_counts,
        })
    );
    assert!(
        small_page_counts[2] + small_page_counts[3] > discovery_counts[2] + discovery_counts[3]
    );
    // An ordinary request receives the busy response while a delayed scheduled
    // batch is outstanding. The next boundary yields and the same request runs.
    wait("scheduled work in progress", 100, &|s| {
        s.service.as_ref().unwrap().state == "Checking proposal sources"
    });
    let review_args = encode_one(vec![1000u64]).unwrap();
    let foreground: Result<LiveResponse<LiveReview>, String> = call(
        &pilot.pic,
        pilot.reviewer,
        pilot.viewer,
        "review_on_demand",
        review_args.clone(),
    );
    assert!(matches!(foreground, Err(reason) if reason == "another on-demand request is running"));
    wait("foreground yield", 22, &|state| {
        state
            .service
            .as_ref()
            .unwrap()
            .acquisition
            .as_ref()
            .unwrap()
            .foreground_yields
            > 0
    });
    let message = pilot
        .pic
        .submit_call(
            pilot.reviewer,
            pilot.viewer,
            "review_on_demand",
            review_args,
        )
        .unwrap();
    let result = (0..320)
        .find_map(|_| {
            step();
            pilot.pic.ingress_status(message.clone())
        })
        .expect("foreground within bound")
        .unwrap();
    let foreground: Result<LiveResponse<LiveReview>, String> = decode_one(&result).unwrap();
    let foreground = foreground.unwrap();
    assert!(foreground.outcome.unwrap().report.scenarios[0].completed);
    println!(
        "PIPELINE_FOREGROUND {}",
        serde_json::json!({
            "seconds":(foreground.usage.finished_at-foreground.usage.started_at) as f64/1e9,
            "calls":foreground.usage.calls,"temporaryCycles":foreground.usage.peak_batch_reservation,
        })
    );

    let [small, large] = bases.as_slice() else {
        unreachable!()
    };
    let prior = pilot.now();
    pilot
        .pic
        .advance_time(Duration::from_nanos(small.3.saturating_sub(prior)));
    wait(
        "unchanged Registry pin revalidates without discarding accepted bytes",
        180,
        &|c| {
            c.rows.iter().any(|row| {
                row.id == small.0
                    && row.result_sha256 == Some(small.1)
                    && row
                        .evidence_basis
                        .as_ref()
                        .is_some_and(|basis| basis.revalidation.is_some())
            })
        },
    );
    println!("PIPELINE_SAME_PIN pin={}", small.2);
    let before_new_head = wait(
        "settle existing acquisition before advancing the fixture clock",
        130,
        &|c| c.service.as_ref().unwrap().state != "Checking proposal sources",
    );
    let larger_due = before_new_head
        .rows
        .iter()
        .find(|row| row.id == large.0)
        .unwrap()
        .evidence_basis
        .as_ref()
        .unwrap()
        .refresh_after_ns;
    pilot.schedule(false);
    put("prepared_readiness_fixture_change".into(), vec![1]);
    pilot
        .pic
        .advance_time(Duration::from_nanos(larger_due.saturating_sub(pilot.now())));
    pilot.schedule(true);
    let refreshed = wait(
        "a newer Registry head produces a refreshed, complete result",
        320,
        &|c| {
            c.rows.iter().any(|row| {
                row.id == large.0
                    && row.result_sha256.is_some()
                    && row
                        .evidence_basis
                        .as_ref()
                        .and_then(|basis| basis.registry_version)
                        .is_some_and(|version| version > large.2)
            })
        },
    );
    let replacement = refreshed.rows.iter().find(|row| row.id == large.0).unwrap();
    assert_ne!(replacement.result_sha256, Some(large.1));
    let (_, refreshed_signed) = read(&pilot.pic, pilot.reviewer, pilot.viewer, large.0);
    assert_eq!(refreshed_signed.result_schema, Some(7));
    let (_, _, response, receipts, wire, profiles): PipelineMembershipResult =
        candid::decode_args(refreshed_signed.result.as_ref().unwrap()).unwrap();
    assert!(response.report.scenarios[0].completed && wire.is_some());
    assert!(receipts.iter().all(|receipt| receipt.reject.is_none()));
    assert_eq!(profiles.nodes.len(), 14);
    println!(
        "PIPELINE_REFRESH pin={:?}",
        replacement
            .evidence_basis
            .as_ref()
            .unwrap()
            .registry_version
    );
    pilot.schedule(false);
    let end = pilot.now() / 1_000_000_000;
    pilot.proposal(small.0, 31, PreparedPilot::membership_payload(), 2, 2, end);
    pilot.schedule(true);
    let closed = wait(
        "exact closure after delayed Governance recheck",
        130,
        &|c| {
            c.rows.iter().any(|row| {
                row.id == small.0 && row.result_sha256.is_none() && row.state == "Voting closed"
            })
        },
    );
    assert!(
        closed
            .rows
            .iter()
            .any(|row| row.id == large.0 && row.result_sha256.is_some())
    );
    let expiry = closed
        .service
        .as_ref()
        .unwrap()
        .pilot
        .as_ref()
        .unwrap()
        .deadline_ns;
    pilot
        .pic
        .advance_time(Duration::from_nanos(expiry.saturating_sub(pilot.now())));
    let expired = wait("certified pilot expiry", 45, &|c| {
        let service = c.service.as_ref().unwrap();
        !service.enabled && service.state == "Pilot deadline reached"
    });
    assert!(
        expired
            .rows
            .iter()
            .any(|row| row.id == large.0 && row.result_sha256.is_some())
    );
    assert!(expired.service.unwrap().pilot.unwrap().accounted_cycles <= 500_000_000_000);
    let (accepted_proof, accepted) = read(&pilot.pic, pilot.reviewer, pilot.viewer, large.0);
    pilot.upgrade_from_release(&predecessor);
    let (rolled_back, restored) = read(&pilot.pic, pilot.reviewer, pilot.viewer, large.0);
    assert_eq!(accepted.result, restored.result);
    assert_eq!(accepted_proof.snapshot_bytes, rolled_back.snapshot_bytes);
    assert!(!pilot.catalogue().service.unwrap().enabled);
    println!(
        "PIPELINE_SETTLED held accepted evidence through foreground contention, same-pin refresh, confirmed closure and pilot expiry"
    );
}

#[path = "support/node_details_qualification.rs"]
mod node_details_qualification;

#[test]
#[ignore = "requires disposable PocketIC and locally built prepared-spike Wasms"]
fn ordinary_review_completes_original_pin_and_observes_lifecycle_while_paused() {
    #[derive(CandidType, serde::Deserialize)]
    struct Coverage {
        listed: u32,
        checked: u32,
        assignments: Vec<(Principal, nexus_reviewer::IncomingAssignment)>,
    }
    #[derive(CandidType, serde::Deserialize)]
    struct Activity {
        proposals: Vec<Row>,
        retained_lifecycle: Option<Vec<Row>>,
    }
    #[derive(CandidType, serde::Deserialize)]
    struct Row {
        id: u64,
        decision: Option<i32>,
        reward_status: Option<i32>,
    }
    let dir = PathBuf::from(std::env::var_os("PREPARED_SPIKE_WASM_DIR").unwrap());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .build();
    let controller = id(194, 11);
    let viewer = id(194, 12);
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, pic.topology().get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, pic.topology().get_app_subnets()[0]);
    for canister in [fixture, reviewer] {
        pic.add_cycles(canister, 10_000_000_000_000);
    }
    pic.install_canister(
        fixture,
        std::fs::read(dir.join("nexus_source_fixture.wasm")).unwrap(),
        encode_args(()).unwrap(),
        Some(controller),
    );
    pic.install_canister(
        reviewer,
        std::fs::read(dir.join("nexus_reviewer.wasm")).unwrap(),
        encode_one(Some(Sources {
            governance: fixture,
            registry: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    call::<()>(
        &pic,
        fixture,
        controller,
        "prepare_large_membership_review",
        encode_args(()).unwrap(),
    );
    call::<()>(
        &pic,
        fixture,
        controller,
        "set_direct_registry_record",
        encode_args((
            format!("node_record_{}", id(21, 190)),
            Some(
                pb::node::v1::NodeRecord {
                    node_operator_id: id(23, 2).as_slice().to_vec(),
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        ))
        .unwrap(),
    );
    let proposal = 880_000_u64;
    let preview = call::<Result<LiveResponse<LiveReview>, String>>(
        &pic,
        reviewer,
        viewer,
        "begin_membership_review",
        encode_one(vec![proposal]).unwrap(),
    )
    .unwrap();
    let pin = preview.registry_version.unwrap();
    let live = preview.outcome.unwrap();
    assert_eq!(live.total_listed_subnets, Some(132));
    assert!(live.listed_subnets < 132);
    let token = live.review_context.unwrap();
    let target = live.execution_subnet.unwrap();
    let transition = |mode| {
        call::<()>(
            &pic,
            fixture,
            controller,
            "transition_capture_batch",
            encode_one(mode).unwrap(),
        )
    };
    transition(1_u8);
    let arguments = encode_args((token, target)).unwrap();
    let ingress = pic
        .submit_call(
            reviewer,
            viewer,
            "check_membership_incoming_assignments",
            arguments.clone(),
        )
        .unwrap();
    pic.tick();
    let concurrent = call::<Result<LiveResponse<Coverage>, String>>(
        &pic,
        reviewer,
        viewer,
        "check_membership_incoming_assignments",
        arguments,
    );
    assert!(matches!(concurrent, Err(ref reason) if reason.contains("another on-demand request")));
    let result: Result<LiveResponse<Coverage>, String> =
        decode_one(&pic.await_call(ingress).unwrap()).unwrap();
    let result = result.unwrap();
    assert_eq!(result.registry_version, Some(pin));
    let coverage = result.outcome.unwrap();
    assert_eq!((coverage.listed, coverage.checked), (132, 132));
    assert_eq!(coverage.assignments.len(), 1);
    assert_eq!(
        coverage.assignments[0].1,
        nexus_reviewer::IncomingAssignment::RegisteredUnassigned
    );
    let discover = || {
        call::<Result<LiveResponse<Activity>, String>>(
            &pic,
            reviewer,
            viewer,
            "subnet_activity_overview",
            encode_one(vec![proposal]).unwrap(),
        )
        .unwrap()
        .outcome
        .unwrap()
    };
    let browse = |retained: Vec<u64>| {
        call::<Result<LiveResponse<Activity>, String>>(
            &pic,
            reviewer,
            viewer,
            "subnet_activity_overview",
            encode_one(retained).unwrap(),
        )
    };
    assert!(browse(Vec::new()).unwrap().outcome.is_ok());
    let eight = browse((proposal..proposal + 8).collect())
        .unwrap()
        .outcome
        .unwrap();
    assert!(eight.proposals.iter().any(|row| row.id == proposal));
    assert!(browse((proposal..proposal + 9).collect()).is_err());
    let unobserved = 999_991_u64;
    for _ in 0..2 {
        let response = browse(vec![proposal, unobserved]).unwrap();
        assert!(response.receipts.iter().any(|receipt| {
            receipt.method == "get_proposal_info" && receipt.item == unobserved.to_string()
        }));
        let activity = response.outcome.unwrap();
        assert!(activity.proposals.iter().any(|row| row.id == proposal));
        assert!(
            activity
                .retained_lifecycle
                .unwrap()
                .iter()
                .all(|row| row.id != unobserved),
            "a failed directed observation does not establish a lifecycle fact"
        );
    }
    let during = discover();
    assert!(
        during.proposals.iter().any(|row| row.id == proposal
            && row.decision == Some(4)
            && row.reward_status == Some(1))
    );
    transition(3_u8);
    let after = discover();
    assert!(!after.proposals.iter().any(|row| row.id == proposal));
    assert!(
        after
            .retained_lifecycle
            .unwrap()
            .iter()
            .any(|row| row.id == proposal
                && row.decision == Some(4)
                && row.reward_status == Some(2))
    );
    assert!(
        catalogue(&pic, reviewer, viewer)
            .1
            .service
            .is_none_or(|service| !service.enabled)
    );
    println!(
        "Completed 132 original-pin memberships after Registry advancement and checked executed voting and closure while paused."
    );
}

#[path = "support/package_b_qualification.rs"]
mod package_b_qualification;
