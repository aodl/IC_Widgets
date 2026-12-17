use super::*;

#[test]
#[ignore = "requires exact Package A and B Wasms, incumbent bindings and disposable PocketIC"]
fn package_b_exact_upgrade_and_rollback() {
    let folder = |name| PathBuf::from(std::env::var_os(name).unwrap());
    let fixture = folder("PREPARED_SPIKE_WASM_DIR").join("nexus_source_fixture.wasm");
    let previous = folder("PACKAGE_B_PREDECESSOR");
    let candidate = folder("PACKAGE_B_CANDIDATE");
    let mut pilot = PreparedPilot::install(std::fs::read(fixture).unwrap(), &previous);
    let deadline = pilot.now() / 1_000_000_000 + 3_600;
    pilot.proposal(
        1000,
        31,
        PreparedPilot::membership_payload(),
        1,
        1,
        deadline,
    );
    pilot
        .start_bounded(pilot.controller, 600, 500_000_000_000)
        .unwrap();
    assert!((0..40).any(|_| {
        pilot.pic.advance_time(Duration::from_secs(5));
        pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.id == 1000 && row.result_sha256.is_some())
    }));
    pilot.schedule(false);
    let (_, accepted) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    let assert_retained = |pilot: &PreparedPilot| {
        assert!(!pilot.catalogue().service.unwrap().enabled);
        let (_, after) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
        assert_eq!(after.result_sha256, accepted.result_sha256);
        assert_eq!(after.result, accepted.result);
    };
    assert_retained(&pilot);

    let controller = pilot.controller;
    let inspector = pilot.pic.create_canister_on_subnet(
        Some(controller),
        None,
        pilot.pic.topology().get_app_subnets()[0],
    );
    let inspector_bytes = |path: &Path| std::fs::read(path.join("inspector.wasm.gz")).unwrap();
    let before = inspector_bytes(&previous);
    pilot.pic.install_canister(
        inspector,
        before.clone(),
        encode_args(()).unwrap(),
        Some(controller),
    );
    let status = |pic: &PocketIc| pic.canister_status(inspector, Some(controller)).unwrap();
    let settings = encode_one(status(&pilot.pic).settings).unwrap();
    assert_eq!(
        status(&pilot.pic).module_hash,
        Some(sha256(&before).to_vec())
    );

    for source in [pilot.sources.governance, pilot.sources.registry] {
        call::<()>(
            &pilot.pic,
            source,
            pilot.controller,
            "prepare_administration_catalogue",
            encode_one(deadline).unwrap(),
        );
    }
    #[derive(CandidType)]
    struct Removal {
        node_operators_to_remove: Vec<Vec<u8>>,
    }
    let operator =
        Principal::from_text("yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae")
            .unwrap();
    let mutation = encode_one(Removal {
        node_operators_to_remove: vec![operator.as_slice().to_vec()],
    })
    .unwrap();
    pilot.proposal(990_023, 23, mutation, 1, 1, deadline);
    #[derive(CandidType)]
    struct Selection {
        proposal: u64,
        predecessor: Option<Principal>,
        operators: Vec<Principal>,
        nodes: Vec<Principal>,
    }
    let observe = |pilot: &PreparedPilot, proposal| {
        pilot
            .pic
            .update_call(
                pilot.reviewer,
                pilot.viewer,
                "observe_administration",
                encode_one(Selection {
                    proposal,
                    predecessor: None,
                    operators: vec![],
                    nodes: vec![],
                })
                .unwrap(),
            )
            .unwrap()
    };
    let output = folder("PACKAGE_B_QUALIFICATION_OUT");
    std::fs::write(
        output.join("prior-on-prior.didbin"),
        observe(&pilot, 145280),
    )
    .unwrap();
    pilot.upgrade_from_release(&candidate);
    assert_retained(&pilot);
    std::fs::write(
        output.join("existing-on-candidate.didbin"),
        observe(&pilot, 145280),
    )
    .unwrap();
    let new = observe(&pilot, 990_023);
    std::fs::write(output.join("operator-on-candidate.didbin"), &new).unwrap();
    let validation: Result<[u8; 32], String> = decode_one(
        &pilot
            .pic
            .query_call(
                pilot.reviewer,
                pilot.viewer,
                "validate_administration_observation",
                encode_one(&new).unwrap(),
            )
            .unwrap(),
    )
    .unwrap();
    assert_eq!(validation, Ok(sha256(&new)));

    let verify_frontend = |pilot: &mut PreparedPilot, phase: &str| {
        let gateway = pilot.pic.make_live(None);
        let result = std::process::Command::new("node")
            .arg(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../web/verify-package-b.mjs"))
            .args([
                gateway.as_str(),
                &inspector.to_text(),
                &pilot.now().to_string(),
                phase,
            ])
            .status()
            .unwrap();
        pilot.pic.stop_live();
        assert!(
            result.success(),
            "certified Inspector and mixed-version decoding for {phase}"
        );
    };
    verify_frontend(&mut pilot, "old-inspector-new-reviewer");

    let replace = |pilot: &PreparedPilot, bytes: Vec<u8>| {
        let digest = sha256(&bytes).to_vec();
        pilot
            .pic
            .upgrade_canister(inspector, bytes, encode_args(()).unwrap(), Some(controller))
            .unwrap();
        let installed = status(&pilot.pic);
        assert_eq!(installed.module_hash, Some(digest));
        assert_eq!(encode_one(installed.settings).unwrap(), settings);
    };
    replace(&pilot, inspector_bytes(&candidate));
    verify_frontend(&mut pilot, "paired");
    replace(&pilot, before);
    pilot.upgrade_from_release(&previous);
    assert_retained(&pilot);
    std::fs::write(
        output.join("existing-after-rollback.didbin"),
        observe(&pilot, 145280),
    )
    .unwrap();
    verify_frontend(&mut pilot, "rollback");
    println!(
        "Package B exact gzip upgrade and rollback preserved the Membership result, Inspector settings and certified delivery."
    );
}

#[test]
#[ignore = "requires exact Package B and integrated Reviewer packages with disposable canonical sources"]
fn registered_topology_preserves_package_b_prepared_result_and_subnet_evidence() {
    use nexus_review_engine::Record;
    use nexus_reviewer::LiveSubnetSnapshot;
    use std::collections::{BTreeMap, BTreeSet};

    fn values<K: Ord, T>(records: &BTreeMap<K, Record<T>>) -> BTreeMap<&K, Option<&T>> {
        records
            .iter()
            .map(|(key, row)| (key, row.value()))
            .collect()
    }

    let folder = |name| PathBuf::from(std::env::var_os(name).unwrap());
    let fixture = folder("PREPARED_SPIKE_WASM_DIR").join("nexus_source_fixture.wasm");
    let previous = folder("TOPOLOGY_PACKAGE_B_PREDECESSOR");
    let candidate = folder("TOPOLOGY_PACKAGE_B_CANDIDATE");
    let pilot = PreparedPilot::install(std::fs::read(fixture).unwrap(), &previous);
    let deadline = pilot.now() / 1_000_000_000 + 3_600;
    pilot.proposal(
        1000,
        31,
        PreparedPilot::membership_payload(),
        1,
        1,
        deadline,
    );
    pilot
        .start_bounded(pilot.controller, 600, 500_000_000_000)
        .unwrap();
    assert!((0..40).any(|_| {
        pilot.pic.advance_time(Duration::from_secs(5));
        pilot
            .tick_to_settlement()
            .rows
            .iter()
            .any(|row| row.id == 1000 && row.result_sha256.is_some())
    }));
    pilot.schedule(false);
    let (_, accepted) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
    let preserved = || {
        assert!(!pilot.catalogue().service.unwrap().enabled);
        let (_, after) = read(&pilot.pic, pilot.reviewer, pilot.viewer, 1000);
        assert_eq!(after.result_sha256, accepted.result_sha256);
        assert_eq!(after.result, accepted.result);
    };

    let assert_same_records = |before: &LiveSubnetSnapshot, after: &LiveSubnetSnapshot| {
        assert_eq!(before.subnet, after.subnet);
        assert_eq!(before.membership.value(), after.membership.value());
        assert_eq!(values(&before.nodes), values(&after.nodes));
        assert_eq!(values(&before.operators), values(&after.operators));
        assert_eq!(values(&before.data_centers), values(&after.data_centers));
    };
    let snapshot = || {
        let reply = call::<Result<LiveResponse<LiveSubnetSnapshot>, String>>(
            &pilot.pic,
            pilot.reviewer,
            pilot.viewer,
            "subnet_snapshot_on_demand",
            encode_one(id(22, 0)).unwrap(),
        )
        .unwrap();
        let source_scope = reply
            .receipts
            .iter()
            .map(|receipt| {
                (
                    receipt.source,
                    receipt.method.clone(),
                    receipt.item.clone(),
                    receipt.reply_hash,
                )
            })
            .collect::<BTreeSet<_>>();
        (
            reply.registry_version.unwrap(),
            source_scope,
            reply.usage.calls,
            reply.outcome.unwrap(),
        )
    };

    let (_, _, initial_calls, _) = snapshot();
    let (pin, scope, warm_calls, before) = snapshot();
    assert!(before.registered_topology.is_none());
    pilot.upgrade_from_release(&candidate);
    preserved();
    // The Registry record cache is heap-local and starts cold after an upgrade.
    let (_, _, first_after_calls, _) = snapshot();
    let (after_pin, after_scope, after_warm_calls, after) = snapshot();
    let topology = after.registered_topology.as_ref().unwrap();
    assert_eq!(
        topology.member_count as usize,
        after.membership.value().unwrap().members.len()
    );
    assert!(!topology.distributions.is_empty());
    assert_eq!(after_pin, pin);
    assert_eq!(after_scope, scope);
    assert!(after_warm_calls <= warm_calls);
    assert_same_records(&before, &after);

    let directory = call::<Result<LiveResponse<Vec<Principal>>, String>>(
        &pilot.pic,
        pilot.reviewer,
        pilot.viewer,
        "listed_subnets_on_demand",
        encode_args(()).unwrap(),
    )
    .unwrap();
    assert_eq!(directory.registry_version, Some(pin));
    assert!(directory.outcome.unwrap().contains(&after.subnet));
    assert!(directory.usage.calls <= 2);
    assert_eq!(
        directory
            .receipts
            .iter()
            .map(|receipt| receipt.item.as_str())
            .collect::<Vec<_>>(),
        ["Registry head", "subnet_list"],
    );

    pilot.upgrade_from_release(&previous);
    preserved();
    let (restored_pin, restored_scope, _, restored) = snapshot();
    assert_eq!(restored_pin, pin);
    assert_eq!(restored_scope, scope);
    assert!(restored.registered_topology.is_none());
    assert_same_records(&before, &restored);
    eprintln!(
        "Prepared revision and {} Registry receipt identities survived at pin {pin}. The {}-member roster used {initial_calls} then {warm_calls} physical calls before upgrade and {first_after_calls} then {after_warm_calls} after upgrade.",
        scope.len(),
        topology.member_count
    );
}
