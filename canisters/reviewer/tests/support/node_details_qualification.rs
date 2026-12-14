use super::*;

#[derive(CandidType, serde::Deserialize)]
struct Snapshot {
    listed_subnets: Option<u32>,
    checked_subnets: u32,
    rows: Vec<Row>,
}
#[derive(CandidType, serde::Deserialize)]
struct Row {
    id: Principal,
    consensus: Vec<Principal>,
    boundary: nexus_review_engine::Record<()>,
}

#[test]
#[ignore = "requires the disposable Node Details Wasm, delayed sources and the 34-node replica"]
fn node_assignment_cold_and_warm_on_fiduciary_subnet() {
    let release = PathBuf::from(std::env::var_os("NODE_DETAILS_FIXTURE_DIR").unwrap());
    let fixture = std::fs::read(std::env::var_os("PREPARED_SLOW_SOURCE_WASM").unwrap()).unwrap();
    let pilot = PreparedPilot::install_on_subnet(fixture.clone(), &release, true);
    let pic = &pilot.pic;
    let put = |key, bytes| {
        call::<()>(
            pic,
            pilot.sources.registry,
            pilot.controller,
            "set_direct_registry_record",
            encode_args((key, bytes)).unwrap(),
        );
    };
    let nodes = [id(91, 1), id(91, 2), id(91, 3), id(91, 4)];
    for node in &nodes[..3] {
        put(
            format!("node_record_{node}"),
            Some(pb::node::v1::NodeRecord::default().encode_to_vec()),
        );
    }
    let subnet = |index| id(90, index);
    let roster = |count| {
        put(
            "subnet_list".to_owned(),
            Some(
                pb::subnet::v1::SubnetListRecord {
                    subnets: (0..count)
                        .map(|index| subnet(index).as_slice().to_vec())
                        .collect(),
                }
                .encode_to_vec(),
            ),
        );
    };
    let set = |index, members: &[Principal]| {
        put(
            format!("subnet_record_{}", subnet(index)),
            Some(
                pb::subnet::v1::SubnetRecord {
                    membership: members
                        .iter()
                        .map(|node| node.as_slice().to_vec())
                        .collect(),
                    subnet_type: 1,
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        );
    };
    for index in 0..127 {
        let members = [
            id(92, index),
            id(93, index),
            id(94, index),
            id(95, index),
            id(96, index),
            id(97, index),
            id(98, index),
        ];
        set(index, &members);
    }
    set(126, &[nodes[0], nodes[2]]);
    roster(127);

    let delay = pic.create_canister_on_subnet(
        Some(pilot.controller),
        None,
        pic.topology().get_fiduciary().unwrap(),
    );
    pic.install_canister(
        delay,
        fixture,
        encode_args(()).unwrap(),
        Some(pilot.controller),
    );
    call::<()>(
        pic,
        pilot.sources.registry,
        pilot.controller,
        "configure_pipeline_delay",
        encode_args((
            delay,
            vec![4_250_u64, 4_750, 3_900, 6_100, 4_400, 2_800, 2_900],
        ))
        .unwrap(),
    );

    let run = |label: &str, caller, selection: &[Principal], pin: Option<u64>| {
        let before = pic.cycle_balance(pilot.reviewer);
        let mut minimum = before;
        let message = pic
            .submit_call(
                pilot.reviewer,
                caller,
                "node_details_on_demand",
                encode_args((selection, pin)).unwrap(),
            )
            .unwrap();
        if label == "127-cold-consensus" {
            // Real ingress uses the same single foreground guard. A review can
            // report contention while the bounded cold request is outstanding.
            pic.tick();
            let independent = Principal::self_authenticating(b"concurrent node consumer");
            let pin = pin.expect("the cold request uses an admitted head");
            for (scope, offered) in [
                (selection, Some(pin)),
                (&nodes[1..3], Some(pin)),
                (&nodes[1..3], Some(pin + 1)),
                (&nodes[1..2], None),
            ] {
                let reply = pic
                    .update_call(
                        pilot.reviewer,
                        independent,
                        "node_details_on_demand",
                        encode_args((scope, offered)).unwrap(),
                    )
                    .unwrap();
                let result: Result<LiveResponse<Snapshot>, String> = decode_one(&reply).unwrap();
                assert!(
                    matches!(result, Err(reason) if reason.contains("another on-demand request"))
                );
            }
            println!(
                "Concurrent node requests refused while the cold request owned the foreground guard."
            );
            let review = pic
                .update_call(
                    pilot.reviewer,
                    caller,
                    "review_on_demand",
                    encode_one(vec![1_000_u64]).unwrap(),
                )
                .unwrap();
            let response: Result<LiveResponse<LiveReview>, String> = decode_one(&review).unwrap();
            assert!(
                matches!(response, Err(reason) if reason.contains("another on-demand request"))
            );
        }
        let result = (0..520)
            .find_map(|_| {
                pic.advance_time(Duration::from_millis(250));
                pic.tick();
                minimum = minimum.min(pic.cycle_balance(pilot.reviewer));
                pic.ingress_status(message.clone())
            })
            .expect("node inspection settles within existing job deadline")
            .unwrap();
        let response: Result<LiveResponse<Snapshot>, String> = decode_one(&result).unwrap();
        let response = response.unwrap();
        let usage = &response.usage;
        let cache = usage.cache.as_ref().unwrap();
        let reported = response
            .outcome
            .as_ref()
            .ok()
            .map(|row| (row.listed_subnets, row.checked_subnets));
        println!(
            "NODE_SCOPE {}",
            serde_json::json!({
                "case":label, "candidates":selection.len(), "pin":response.registry_version,
                "coverage":reported, "physicalCalls":usage.calls, "replyBytes":usage.source_bytes,
                "logicalReceipts":response.receipts.len(),"cacheHits":cache.record_hits,
                "cacheMisses":cache.record_misses,"reusedBytes":cache.reused_reply_bytes,
                "cacheAllocation":cache.retained_record_bytes,"cacheEvictions":cache.evictions,
                "nanoseconds":usage.finished_at-usage.started_at,"resultBytes":result.len(),
                "peakSourcePrepayment":usage.peak_batch_reservation,"observedPeakDrawdown":before-minimum,
                "settledDecrease":before.saturating_sub(pic.cycle_balance(pilot.reviewer)),
            })
        );
        response
    };
    let basic = run("127-independent-lookup", pilot.viewer, &nodes[..1], None);
    assert_eq!(basic.outcome.as_ref().unwrap().checked_subnets, 0);
    let pin = basic.registry_version;
    let other = Principal::self_authenticating(b"independent node consumer");
    let cold = run("127-cold-consensus", other, &nodes[..1], pin);
    let full = cold.outcome.unwrap();
    assert_eq!(full.listed_subnets, Some(127));
    assert_eq!(full.checked_subnets, 127);
    assert_eq!(full.rows[0].consensus, [subnet(126)]);
    let warm = run("127-warm-independent-consumer", other, &nodes[..1], None);
    assert_eq!(warm.usage.calls, 1);
    assert_eq!(warm.outcome.unwrap().rows[0].consensus, [subnet(126)]);
    let warm_direct = run("127-warm-direct-full", pilot.viewer, &nodes[..1], pin);
    assert_eq!(warm_direct.usage.calls, 1);
    assert_eq!(warm_direct.outcome.unwrap().checked_subnets, 127);
    let negative = run("127-canonical-absence", other, &nodes[1..2], None)
        .outcome
        .unwrap();
    assert_eq!(negative.checked_subnets, 127);
    assert!(negative.rows[0].consensus.is_empty());
    assert!(matches!(
        negative.rows[0].boundary,
        nexus_review_engine::Record::Missing
    ));

    set(127, &[id(92, 127)]);
    set(128, &[nodes[2]]);
    roster(129);
    put(format!("subnet_record_{}", subnet(3)), Some(vec![255]));
    put(format!("api_boundary_node_{}", nodes[3]), Some(vec![255]));
    let changed = run("refuse-superseded-pin", other, &nodes[..1], pin);
    assert!(changed.outcome.is_err());
    assert_eq!(changed.usage.calls, 1);
    let latest = changed.registry_version;
    for (caller, selection) in [(other, &nodes[..1]), (pilot.viewer, &nodes[..])] {
        let denied = run("advanced-pin-direct-cold-denied", caller, selection, latest);
        assert!(matches!(
            denied.outcome,
            Err(nexus_reviewer::LiveError::PublicBudget)
        ));
        assert!(
            denied
                .receipts
                .iter()
                .all(|row| !row.item.starts_with("subnet_record_") && row.item != "subnet_list")
        );
    }
    let basic = run(
        "ordinary-lookup-after-cold-denial",
        other,
        &nodes[..1],
        None,
    );
    assert!(basic.outcome.is_ok());
    pic.advance_time(Duration::from_secs(24 * 60));

    let cold = run(
        "129-cold-batch-with-missing-evidence",
        pilot.viewer,
        &nodes,
        latest,
    );
    let checked = cold.outcome.unwrap();
    assert_eq!(checked.listed_subnets, Some(129));
    assert_eq!(checked.checked_subnets, 128);
    assert_eq!(
        checked
            .rows
            .iter()
            .find(|row| row.id == nodes[2])
            .unwrap()
            .consensus
            .len(),
        2
    );
    assert!(matches!(
        checked
            .rows
            .iter()
            .find(|row| row.id == nodes[3])
            .unwrap()
            .boundary,
        nexus_review_engine::Record::Unavailable { .. }
    ));
    let warm = run(
        "129-warm-projection-with-missing-evidence",
        other,
        &nodes,
        None,
    );
    assert!(warm.usage.calls < 4);
    assert_eq!(warm.outcome.unwrap().checked_subnets, 128);

    let adjust_delay = |record_delay| {
        call::<()>(
            pic,
            pilot.sources.registry,
            pilot.controller,
            "configure_pipeline_delay",
            encode_args((delay, vec![1_u64, 1, 1, 1, 1, 1, record_delay])).unwrap(),
        );
    };
    put("fixture_head_advance".into(), Some(vec![1]));
    adjust_delay(12_000);
    let failed = run("node-source-timeout", other, &nodes[..1], None);
    assert!(failed.receipts.iter().any(|row| row.reject.is_some()));
    assert!(failed.outcome.as_ref().is_err() || failed.outcome.unwrap().checked_subnets == 0);
    adjust_delay(2_900);
    let recovered = run("node-lookup-after-timeout", other, &nodes[..1], None);
    assert!(recovered.receipts.iter().all(|row| row.reject.is_none()));
    assert!(recovered.outcome.is_ok());
}
