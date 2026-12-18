mod support;

use std::{
    collections::BTreeSet,
    time::{Duration, Instant},
};

use candid::{CandidType, Principal, decode_one, encode_args, encode_one};
use nexus_domain::{MembershipAction, sha256};
use nexus_ic_sources::{
    decode_candid,
    governance::{self, ProposalInfo},
    registry::{
        value_request_for_name,
        wire::registry::{
            api_boundary_node::v1::ApiBoundaryNodeRecord,
            node::v1::NodeRecord,
            subnet::v1::{SubnetListRecord, SubnetRecord},
        },
    },
};
use nexus_review_engine::{FindingCode, RegistryKey, ReviewError, ScenarioId, StepOutcome};
use nexus_reviewer::{CandidateAssignment, LiveError, LiveResponse, LiveReview, Sources};
use pocket_ic::{PocketIc, PocketIcBuilder};
use prost::Message;
use serde::de::DeserializeOwned;

use support::{advance, enabled, wasm};

type Reply = Result<LiveResponse<LiveReview>, String>;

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
    args: Vec<u8>,
) -> T {
    decode_one(&pic.update_call(canister, caller, method, args).unwrap()).unwrap()
}

fn assert_accounting<T>(response: &LiveResponse<T>) {
    let (reused, fresh): (Vec<_>, Vec<_>) = response
        .receipts
        .iter()
        .partition(|row| row.reused == Some(true));
    let usage = &response.usage;
    assert_eq!(usage.calls as usize, fresh.len());
    assert_eq!(
        usage.source_bytes,
        fresh.iter().map(|row| row.reply_bytes).sum::<u64>()
    );
    assert_eq!(
        usage.cache.as_ref().map_or(0, |row| row.reused_receipts) as usize,
        reused.len()
    );
    assert_eq!(
        usage.cache.as_ref().map_or(0, |row| row.reused_reply_bytes),
        reused.iter().map(|row| row.reply_bytes).sum::<u64>()
    );
    assert!(
        response
            .receipts
            .iter()
            .enumerate()
            .all(|(index, row)| row.id == index as u64 + 1)
    );
}

fn review(
    pic: &PocketIc,
    canister: Principal,
    caller: Principal,
    ids: &[u64],
) -> LiveResponse<LiveReview> {
    let wall = Instant::now();
    let balance = pic.cycle_balance(canister);
    let raw = pic
        .update_call(
            canister,
            caller,
            "review_on_demand",
            encode_one(ids).unwrap(),
        )
        .unwrap();
    let response = decode_one::<Reply>(&raw).unwrap().unwrap();
    let usage = &response.usage;
    println!(
        "on-demand {ids:?}: {} calls, {} source bytes, {} Candid bytes, {} ms wall, {} instructions, {} settled cycles, {} peak batch reservation",
        usage.calls,
        usage.source_bytes,
        raw.len(),
        wall.elapsed().as_millis(),
        usage.instructions,
        balance - pic.cycle_balance(canister),
        usage.peak_batch_reservation,
    );
    assert_accounting(&response);
    assert!(usage.finished_at >= usage.started_at);
    if usage.calls > 0 {
        assert!(usage.instructions > 0);
    }
    response
}

#[test]
#[ignore = "run through scripts/test-m0.sh to build Wasms and start PocketIC"]
fn creation_inspection_uses_the_selected_roster_and_no_cold_subnet_survey() {
    use nexus_ic_sources::governance::ExecuteNnsFunction;
    use nexus_ic_sources::subnet_operations::CreateSubnetInstruction;
    use nexus_review_engine::RegisteredTopology;
    use serde::Deserialize;

    #[derive(CandidType, Deserialize)]
    enum SubnetType {
        #[serde(rename = "application")]
        Application,
    }
    #[derive(CandidType)]
    struct Instruction {
        node_ids: Vec<Principal>,
        subnet_type: SubnetType,
    }
    #[derive(CandidType, Deserialize)]
    struct Evidence {
        topology: RegisteredTopology,
        checked_subnets: u32,
        points: Option<Vec<(Principal, f64, f64, String)>>,
    }
    #[derive(CandidType, Deserialize)]
    struct ProposedSubnet {
        instruction: CreateSubnetInstruction,
        evidence: Option<Evidence>,
    }
    // A narrow client projection proves it need not decode unrelated evidence.
    #[derive(CandidType, Deserialize)]
    struct Inspection {
        creation: Option<ProposedSubnet>,
        lifecycle_bracket: bool,
    }

    assert!(enabled());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .build();
    let controller = id(90, 1);
    let caller = id(90, 2);
    let topology = pic.topology();
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    pic.install_canister(
        fixture,
        wasm("target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm"),
        encode_args(()).unwrap(),
        Some(controller),
    );
    call::<()>(
        &pic,
        fixture,
        controller,
        "load_voting_reference",
        encode_args(()).unwrap(),
    );
    pic.install_canister(
        reviewer,
        wasm(".local/reviewer-fixture.wasm"),
        encode_one(Some(Sources {
            registry: fixture,
            governance: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    let original = include_bytes!("../../../tests/source-fixture/data/144954/governance.didbin");
    let mut proposal = decode_candid::<Option<ProposalInfo>>(original)
        .unwrap()
        .unwrap();
    let action = governance::membership(proposal.executable().unwrap())
        .unwrap()
        .unwrap();
    let MembershipAction::Change { add, remove, .. } = action else {
        panic!("the reference must contain a Membership change");
    };
    let requested = vec![add[0], remove[0]];
    proposal.status = 1;
    proposal.executed_timestamp_seconds = 0;
    let instruction = Instruction {
        node_ids: requested.clone(),
        subnet_type: SubnetType::Application,
    };
    proposal.proposal.as_mut().unwrap().action =
        Some(governance::Action::ExecuteNnsFunction(ExecuteNnsFunction {
            nns_function: 1,
            payload: encode_one(instruction).unwrap(),
        }));
    let capture = |proposal: &ProposalInfo| {
        call::<()>(
            &pic,
            fixture,
            controller,
            "set_demo_proposal",
            encode_args((144_954u64, encode_one(Some(proposal)).unwrap())).unwrap(),
        );
        call::<Result<LiveResponse<Inspection>, String>>(
            &pic,
            reviewer,
            caller,
            "inspect_proposal_operation",
            encode_one(144_954u64).unwrap(),
        )
        .unwrap()
    };
    let open = capture(&proposal);
    assert!(open.registry_version.is_some());
    assert!(
        open.receipts
            .iter()
            .any(|receipt| receipt.method == "get_value")
    );
    assert!(
        open.receipts
            .iter()
            .all(|receipt| !receipt.item.starts_with("subnet_record_"))
    );
    let open = open.outcome.unwrap();
    assert!(open.lifecycle_bracket);
    let proposed = open.creation.unwrap();
    assert_eq!(proposed.instruction.members, requested);
    assert_eq!(proposed.instruction.requested_subnet_id, None);
    let evidence = proposed.evidence.unwrap();
    assert_eq!(evidence.topology.member_count, 2);
    assert_eq!(evidence.checked_subnets, 0);
    let points = evidence.points.unwrap();
    assert_eq!(
        points.iter().map(|point| point.0).collect::<Vec<_>>(),
        requested
    );
    assert!(
        points
            .iter()
            .all(|(_, lat, lon, dc)| { lat.abs() <= 90.0 && lon.abs() <= 180.0 && !dc.is_empty() })
    );
    proposal.status = 4;
    proposal.executed_timestamp_seconds = proposal.proposal_timestamp_seconds + 60;
    let executed = capture(&proposal);
    assert_eq!(executed.usage.calls, 1);
    assert!(executed.registry_version.is_none());
    assert!(
        executed
            .outcome
            .unwrap()
            .creation
            .unwrap()
            .evidence
            .is_none()
    );
}

#[test]
#[ignore = "run through scripts/test-m0.sh to build Wasms and start PocketIC"]
fn public_sessions_are_isolated_and_share_a_finite_work_budget() {
    use nexus_review_engine::ProposalEvidence;
    use nexus_reviewer::{DetailKeys, DetailRecords};

    assert!(enabled());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .build();
    let controller = id(90, 1);
    let a = id(90, 2);
    let b = id(90, 3);
    let anonymous = Principal::anonymous();
    let topology = pic.topology();
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    pic.install_canister(
        fixture,
        wasm("target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm"),
        encode_args(()).unwrap(),
        Some(controller),
    );
    call::<()>(
        &pic,
        fixture,
        controller,
        "load_voting_reference",
        encode_args(()).unwrap(),
    );
    pic.install_canister(
        reviewer,
        wasm(".local/reviewer-fixture.wasm"),
        encode_one(Some(Sources {
            registry: fixture,
            governance: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    let checkpoint = |method| {
        pic.update_call(reviewer, controller, method, encode_args(()).unwrap())
            .unwrap()
    };
    let registry = checkpoint("registry_status");
    let collector = checkpoint("collection_status");
    assert!(matches!(
        call::<Result<nexus_reviewer::CollectionStatus, String>>(
            &pic,
            reviewer,
            a,
            "collection_status",
            encode_args(()).unwrap()
        ),
        Err(reason) if reason.contains("controller required")
    ));
    let begin = |caller| {
        call::<Reply>(
            &pic,
            reviewer,
            caller,
            "begin_membership_review",
            encode_one([144_954u64]).unwrap(),
        )
    };
    let finish = |caller, token: [u8; 32]| {
        call::<Result<LiveResponse<Vec<ProposalEvidence>>, String>>(
            &pic,
            reviewer,
            caller,
            "finalize_membership_review",
            encode_one(token).unwrap(),
        )
    };
    let context = |caller| {
        begin(caller)
            .unwrap()
            .outcome
            .unwrap()
            .review_context
            .unwrap()
    };
    assert!(begin(anonymous).is_err());
    let a0 = context(a);
    let b0 = context(b);
    assert_ne!(a0, b0);
    assert!(finish(a, b0).is_err());
    assert!(finish(b, a0).is_err());
    assert!(finish(anonymous, a0).is_err());
    let a1 = context(a);
    assert_ne!(a0, a1);
    assert!(finish(a, a0).is_err());
    for (caller, token) in [(a, a1), (b, b0)] {
        assert_eq!(
            finish(caller, token).unwrap().outcome.unwrap()[0].id,
            144_954
        );
    }
    for index in 4..34 {
        context(id(90, index));
    }
    assert!(
        begin(id(90, 34))
            .err()
            .unwrap()
            .contains("session limit is full")
    );
    assert!(finish(b, b0).unwrap().outcome.is_ok());
    pic.advance_time(Duration::from_secs(30 * 60));
    assert!(finish(b, b0).is_err());
    assert!(finish(a, a1).is_err());
    context(id(90, 34));
    pic.advance_time(Duration::from_secs(96 * 30));
    assert!(
        review(&pic, reviewer, anonymous, &[144_954])
            .outcome
            .is_ok()
    );

    let page = |caller, count| {
        call::<Result<LiveResponse<DetailRecords>, String>>(
            &pic,
            reviewer,
            caller,
            "membership_detail_page",
            encode_args((
                66_013u64,
                DetailKeys::DataCenters(
                    (0..count).map(|index| format!("budget-{index}")).collect(),
                ),
            ))
            .unwrap(),
        )
    };
    let mut charged = 0;
    for _ in 0..33 {
        let row = page(a, 24).unwrap();
        assert!(row.outcome.is_ok(), "{:?}", row.outcome.err());
        assert_eq!(row.usage.calls, 24);
        charged += row.usage.calls;
    }
    assert_eq!(charged, 792);
    let mut exhausted = false;
    for index in 0..96 {
        if let Err(reason) = page(id(92, index), 8) {
            assert!(reason.contains("public request budget"));
            exhausted = true;
            break;
        }
    }
    assert!(exhausted);
    pic.advance_time(Duration::from_secs(30));
    let refill = page(a, 1).unwrap();
    assert_eq!(refill.usage.calls, 1);
    assert!(refill.outcome.is_ok());
    assert_eq!(checkpoint("registry_status"), registry);
    assert_eq!(checkpoint("collection_status"), collector);
}

#[test]
#[ignore = "run through scripts/test-m0.sh to build Wasms and start PocketIC"]
fn on_demand_previews_resolve_pinned_membership_and_bound_evidence() {
    assert!(enabled());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .build();
    let topology = pic.topology();
    let controller = id(90, 1);
    let browser = id(90, 2);
    let fixture = pic.create_canister_on_subnet(None, None, topology.get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    pic.install_canister(
        fixture,
        wasm("target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm"),
        encode_args(()).unwrap(),
        None,
    );
    pic.install_canister(
        reviewer,
        wasm(".local/reviewer-fixture.wasm"),
        encode_one(Some(Sources {
            registry: fixture,
            governance: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    let fixture_call = |method, args| support::call::<()>(&pic, fixture, method, args);
    fixture_call("set_registry_mode", encode_one(1u8).unwrap());
    fixture_call("prepare_direct_registry", encode_args(()).unwrap());
    fixture_call("enable_proposal_fixture", encode_args(()).unwrap());
    let set = |key: String, value: Option<Vec<u8>>| {
        fixture_call(
            "set_direct_registry_record",
            encode_args((key, value)).unwrap(),
        )
    };

    let try_review = |caller, ids: Vec<u64>| {
        call::<Reply>(
            &pic,
            reviewer,
            caller,
            "review_on_demand",
            encode_one(ids).unwrap(),
        )
    };
    assert!(try_review(browser, vec![93, 93]).is_err());
    let storage = || {
        pic.canister_status(reviewer, Some(controller))
            .unwrap()
            .memory_metrics
            .stable_memory_size
    };
    let before = storage();

    let single = review(&pic, reviewer, browser, &[93]);
    assert_eq!(single.registry_version, Some(5));
    assert_eq!(single.usage.calls, 7);
    let first_receipts = single.receipts;
    let row = single.outcome.unwrap();
    assert_eq!(row.listed_subnets, 1);
    assert_eq!(row.total_listed_subnets, Some(24));
    assert_eq!(
        row.assignments,
        vec![(
            id(21, 1201),
            CandidateAssignment::UnknownOutsideListedSubnets
        )]
    );
    assert_eq!(row.scopes[0].nodes.len(), 51);
    assert!(row.report.scenarios[0].completed);
    assert!(
        !row.report.scenarios[0].steps[0]
            .findings
            .iter()
            .any(|row| row.code == FindingCode::PreviouslyUnassigned)
    );
    assert!(
        row.report.scenarios[0].subnets[&id(22, 0)]
            .baseline
            .distributions
            .is_empty()
    );
    assert!(
        !row.report
            .manifest
            .registry
            .keys()
            .any(|key| matches!(key, RegistryKey::Operator(_) | RegistryKey::DataCenter(_)))
    );
    assert!(
        !row.report
            .manifest
            .registry
            .contains_key(&RegistryKey::Node(id(21, 2)))
    );

    let pair = review(&pic, reviewer, browser, &[93, 92]);
    assert_eq!(pair.registry_version, Some(5));
    for method in ["get_value", "get_chunk"] {
        let keys: Vec<_> = pair
            .receipts
            .iter()
            .filter(|row| row.method == method)
            .map(|row| &row.item)
            .collect();
        assert_eq!(keys.len(), keys.iter().collect::<BTreeSet<_>>().len());
    }
    assert_eq!(
        pair.receipts
            .iter()
            .filter(|row| row.method == "get_latest_version")
            .count(),
        1
    );
    assert_eq!(
        pair.receipts
            .iter()
            .filter(|row| row.method == "get_proposal_info")
            .count(),
        4
    );
    assert_eq!(pair.usage.calls, 30);
    assert_eq!(pair.usage.cache.as_ref().unwrap().record_hits, 4);
    let pair = pair.outcome.unwrap();
    assert_eq!(
        (pair.listed_subnets, pair.total_listed_subnets),
        (24, Some(24))
    );
    assert_eq!(pair.report.scenarios.len(), 4);
    let counts = |scenario| {
        let row = pair
            .report
            .scenarios
            .iter()
            .find(|row| row.id == scenario)
            .unwrap();
        assert!(row.completed);
        row.subnets[&id(22, 0)]
            .after_steps
            .iter()
            .map(|state| state.as_ref().unwrap().member_count)
            .collect::<Vec<_>>()
    };
    assert_eq!(counts(ScenarioId::AThenB), vec![51, 50]);
    assert_eq!(counts(ScenarioId::BThenA), vec![49, 50]);

    let revisit = review(&pic, reviewer, id(89, 2), &[93]);
    assert_eq!(revisit.usage.calls, 3);
    let reused: Vec<_> = revisit
        .receipts
        .iter()
        .filter(|row| row.reused == Some(true))
        .collect();
    assert_eq!(reused.len(), 4);
    for row in reused {
        let original = first_receipts
            .iter()
            .find(|first| first.argument_hash == row.argument_hash)
            .unwrap();
        assert_eq!(row.observed_at, original.observed_at);
        assert_eq!(row.reply_hash, original.reply_hash);
        assert_eq!(row.source, original.source);
    }
    let node = id(21, 1201);
    let record =
        &revisit.outcome.as_ref().unwrap().report.manifest.registry[&RegistryKey::Node(node)];
    let nexus_review_engine::RecordReference::Present(stamp) = record else {
        panic!("expected the cached node registration");
    };
    let receipt = &revisit.receipts[stamp.page_observation as usize - 1];
    assert_eq!(receipt.item, format!("node_record_{node}"));
    assert_eq!(receipt.reused, Some(true));

    let removal = review(&pic, reviewer, browser, &[91]).outcome.unwrap();
    let scenario = &removal.report.scenarios[0];
    assert_eq!(scenario.subnets.len(), 2);
    let StepOutcome::Applied { writes } = &scenario.steps[0].outcome else {
        panic!("expected changes to both affected subnets");
    };
    assert!(writes.values().all(|members| members.len() == 49));

    set(
        format!("subnet_record_{}", id(22, 2)),
        Some(
            SubnetRecord {
                membership: vec![id(21, 1201).as_slice().to_vec()],
                subnet_type: 1,
                ..Default::default()
            }
            .encode_to_vec(),
        ),
    );
    let scoped = review(&pic, reviewer, browser, &[93]);
    assert_eq!(scoped.registry_version, Some(6));
    assert_eq!(scoped.usage.cache.as_ref().unwrap().record_hits, 0);
    let scoped = scoped.outcome.unwrap();
    assert!(scoped.report.scenarios[0].completed);
    assert_eq!(
        scoped.assignments[0].1,
        CandidateAssignment::UnknownOutsideListedSubnets
    );
    let broad = review(&pic, reviewer, browser, &[93, 92]).outcome.unwrap();
    assert!(
        broad
            .assignments
            .contains(&(id(21, 1201), CandidateAssignment::ListedSubnet(id(22, 2))))
    );
    assert!(!broad.report.scenarios[0].completed);
    assert!(
        broad.report.scenarios[0].steps[0]
            .findings
            .iter()
            .any(|finding| finding.code == FindingCode::AssignedElsewhere
                && finding.nodes == [id(21, 1201)])
    );

    assert!(matches!(
        review(&pic, reviewer, browser, &[999_999]).outcome,
        Err(LiveError::InvalidEvidence(ReviewError::MissingProposal(
            999_999
        )))
    ));
    set(format!("subnet_record_{}", id(22, 2)), None);
    assert!(
        review(&pic, reviewer, browser, &[93])
            .outcome
            .unwrap()
            .report
            .scenarios[0]
            .completed
    );
    assert!(matches!(review(&pic, reviewer, browser, &[91]).outcome,
        Err(LiveError::InvalidEvidence(ReviewError::UnavailableRecord(RegistryKey::Subnet(id)))) if id == self::id(22, 2)));
    set(format!("subnet_record_{}", id(22, 0)), None);
    assert!(matches!(review(&pic, reviewer, browser, &[93]).outcome,
        Err(LiveError::InvalidEvidence(ReviewError::UnavailableRecord(RegistryKey::Subnet(id)))) if id == self::id(22, 0)));
    fixture_call("prepare_direct_registry", encode_args(()).unwrap());
    set(
        format!("api_boundary_node_{}", id(21, 1)),
        Some(
            ApiBoundaryNodeRecord {
                version: "fixture".into(),
            }
            .encode_to_vec(),
        ),
    );
    assert!(matches!(
        review(&pic, reviewer, browser, &[92]).outcome,
        Err(LiveError::InvalidEvidence(ReviewError::InvalidTopology))
    ));
    fixture_call("prepare_direct_registry", encode_args(()).unwrap());
    set(format!("node_record_{}", id(21, 1201)), None);
    let absent = review(&pic, reviewer, browser, &[93]).outcome.unwrap();
    assert_eq!(
        absent.assignments,
        [(id(21, 1201), CandidateAssignment::NodeAbsent)]
    );
    assert_eq!(
        absent.report.scenarios[0].steps[0].outcome,
        StepOutcome::Rejected
    );
    assert!(
        absent.report.scenarios[0].steps[0]
            .findings
            .iter()
            .any(|finding| finding.code == FindingCode::MissingNode)
    );
    set(format!("node_record_{}", id(21, 1201)), Some(vec![0xff]));
    assert!(matches!(review(&pic, reviewer, browser, &[93]).outcome,
        Err(LiveError::InvalidEvidence(ReviewError::UnavailableRecord(RegistryKey::Node(id)))) if id == self::id(21, 1201)));
    fixture_call("prepare_direct_registry", encode_args(()).unwrap());
    set(
        format!("node_operator_record_{}", id(23, 1)),
        Some(vec![0xff]),
    );
    set("data_center_record_example".into(), None);
    let missing_metadata = review(&pic, reviewer, browser, &[90]);
    assert_eq!(missing_metadata.usage.calls, 9);
    let preview = missing_metadata.outcome.unwrap();
    let replacement = &preview.report.scenarios[0];
    assert!(replacement.completed);
    let subnet = &replacement.subnets[&id(22, 0)];
    let after = subnet.after_steps[0].as_ref().unwrap();
    assert_eq!((subnet.baseline.member_count, after.member_count), (50, 50));
    assert_eq!(after.added, [id(21, 1201)]);
    assert_eq!(after.removed, [id(21, 1)]);
    fixture_call("prepare_direct_registry", encode_args(()).unwrap());

    let in_progress = pic
        .submit_call(
            reviewer,
            browser,
            "review_on_demand",
            encode_one(vec![101u64]).unwrap(),
        )
        .unwrap();
    for _ in 0..8 {
        pic.tick();
    }
    assert!(try_review(browser, vec![93]).is_err());
    fixture_call("set_proposal_executed", encode_one(true).unwrap());
    let changed = decode_one::<Reply>(&pic.await_call(in_progress).unwrap())
        .unwrap()
        .unwrap();
    assert!(matches!(
        changed.outcome,
        Err(LiveError::ProposalChanged {
            id: 101,
            status: 4,
            ..
        })
    ));
    let terminal = review(&pic, reviewer, browser, &[101]).outcome.unwrap();
    assert!(
        terminal.report.scenarios[0].steps[0]
            .findings
            .iter()
            .any(|finding| finding.code == FindingCode::HistoricalBaselineUnavailable)
    );

    let late = pic
        .submit_call(
            reviewer,
            browser,
            "review_on_demand",
            encode_one(vec![93u64]).unwrap(),
        )
        .unwrap();
    pic.tick();
    pic.advance_time(Duration::from_secs(121));
    let late = decode_one::<Reply>(&pic.await_call(late).unwrap())
        .unwrap()
        .unwrap();
    assert!(matches!(late.outcome, Err(LiveError::Deadline)));
    advance(&pic);
    assert_eq!(before, storage());

    if let Some(path) = std::env::var_os("NEXUS_REAL_PROPOSAL_REPLY") {
        let raw = std::fs::read(path).unwrap();
        let info = decode_candid::<Option<ProposalInfo>>(&raw)
            .unwrap()
            .unwrap();
        let proposal_id = info.id.unwrap().id;
        let action = governance::membership(info.executable().unwrap())
            .unwrap()
            .unwrap();
        let MembershipAction::Change {
            subnet,
            ref add,
            ref remove,
        } = action
        else {
            panic!("expected a real membership replacement");
        };
        assert_eq!((add.len(), remove.len()), (1, 1));
        fixture_call(
            "set_demo_proposal",
            encode_args((proposal_id, &raw)).unwrap(),
        );
        // Replay the exact Governance reply against an explicitly synthetic Registry.
        let retained = id(21, 99);
        set(
            "subnet_list".into(),
            Some(
                SubnetListRecord {
                    subnets: vec![subnet.as_slice().to_vec()],
                }
                .encode_to_vec(),
            ),
        );
        set(
            format!("subnet_record_{subnet}"),
            Some(
                SubnetRecord {
                    subnet_type: 1,
                    membership: vec![remove[0].as_slice().to_vec(), retained.as_slice().to_vec()],
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        );
        for node in add.iter().chain(remove) {
            set(
                format!("node_record_{node}"),
                Some(
                    NodeRecord {
                        node_operator_id: id(23, 1).as_slice().to_vec(),
                        ..Default::default()
                    }
                    .encode_to_vec(),
                ),
            );
        }
        let live = review(&pic, reviewer, browser, &[proposal_id])
            .outcome
            .unwrap();
        assert_eq!(live.report.manifest.proposals[0].raw_hash, sha256(&raw));
        let scenario = &live.report.scenarios[0];
        assert!(scenario.completed);
        let state = scenario.subnets[&subnet].after_steps[0].as_ref().unwrap();
        assert_eq!(state.added, *add);
        assert_eq!(state.removed, *remove);
    }
}

#[test]
#[ignore = "run through scripts/test-m0.sh to build Wasms and start PocketIC"]
fn membership_preview_finishes_while_data_center_metadata_is_delayed() {
    use nexus_review_engine::Record;
    use nexus_reviewer::{DetailKeys, DetailRecords};

    assert!(enabled());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .build();
    let topology = pic.topology();
    let controller = id(90, 1);
    let fixture = pic.create_canister_on_subnet(None, None, topology.get_nns().unwrap());
    let round_trip = pic.create_canister_on_subnet(None, None, topology.get_app_subnets()[0]);
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, topology.get_app_subnets()[0]);
    let slow_fixture = wasm(".local/slow-source-fixture.wasm");
    pic.install_canister(
        fixture,
        slow_fixture.clone(),
        encode_args(()).unwrap(),
        None,
    );
    pic.install_canister(round_trip, slow_fixture, encode_args(()).unwrap(), None);
    pic.install_canister(
        reviewer,
        wasm(".local/reviewer-fixture.wasm"),
        encode_one(Some(Sources {
            registry: fixture,
            governance: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    for (method, args) in [
        ("set_delay_target", encode_one(round_trip).unwrap()),
        ("set_registry_mode", encode_one(1u8).unwrap()),
        ("prepare_direct_registry", encode_args(()).unwrap()),
        ("enable_proposal_fixture", encode_args(()).unwrap()),
    ] {
        support::call::<()>(&pic, fixture, method, args);
    }
    let delayed = pic
        .submit_call(
            fixture,
            Principal::anonymous(),
            "get_value",
            value_request_for_name("data_center_record_example", 5),
        )
        .unwrap();
    pic.tick();
    let response = review(&pic, reviewer, controller, &[90]);
    assert_eq!(response.usage.calls, 9);
    assert!(response.outcome.unwrap().report.scenarios[0].completed);
    let metadata_status = pic.ingress_status(delayed.clone());
    assert!(
        metadata_status.is_none(),
        "metadata request finished early: {metadata_status:?}"
    );
    assert!(!pic.await_call(delayed).unwrap().is_empty());

    let detail = pic
        .submit_call(
            reviewer,
            controller,
            "membership_detail_page",
            encode_args((
                5u64,
                DetailKeys::DataCenters(vec!["delayed-missing".into()]),
            ))
            .unwrap(),
        )
        .unwrap();
    for _ in 0..3 {
        pic.tick();
    }
    assert!(pic.ingress_status(detail.clone()).is_none());
    let raw = pic.await_call(detail).unwrap();
    let reply = decode_one::<Result<LiveResponse<DetailRecords>, String>>(&raw)
        .unwrap()
        .unwrap();
    assert_eq!(reply.registry_version, Some(5));
    assert_eq!(reply.usage.calls, 1);
    let DetailRecords::DataCenters(rows) = reply.outcome.unwrap() else {
        panic!()
    };
    assert!(matches!(
        rows[0],
        Record::Missing | Record::Unavailable { .. }
    ));
}

#[test]
#[ignore = "run through scripts/test-m0.sh to build Wasms and start PocketIC"]
fn voting_detail_replays_the_66013_registry() {
    use std::collections::BTreeMap;

    use nexus_review_engine::{ANALYSIS_VERSION, Dimension, Group, ProposalEvidence, Record};
    use nexus_reviewer::{
        DetailComparisonInput, DetailKeys, DetailRecords, LiveMembershipComparison, PolicySnapshot,
        RegistryRole,
    };

    assert!(enabled());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .build();
    let controller = id(90, 1);
    let reviewer_package = std::env::var_os("NEXUS_REHEARSAL_NEW");
    let (sources, init, reviewer_wasm) = if let Some(package) = reviewer_package {
        let canonical = Sources::canonical();
        for source in [canonical.registry, canonical.governance] {
            pic.create_canister_with_id(Some(controller), None, source)
                .unwrap();
        }
        (canonical, None, std::fs::read(package).unwrap())
    } else {
        let fixture = pic.create_canister_on_subnet(
            Some(controller),
            None,
            pic.topology().get_nns().unwrap(),
        );
        let sources = Sources {
            registry: fixture,
            governance: fixture,
        };
        (sources, Some(sources), wasm(".local/reviewer-fixture.wasm"))
    };
    for source in BTreeSet::from([sources.registry, sources.governance]) {
        pic.install_canister(
            source,
            wasm("target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm"),
            encode_args(()).unwrap(),
            Some(controller),
        );
        call::<()>(
            &pic,
            source,
            controller,
            "load_voting_reference",
            encode_args(()).unwrap(),
        );
    }
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, pic.topology().get_app_subnets()[0]);
    let artifact_hash = sha256(&reviewer_wasm);
    pic.install_canister(
        reviewer,
        reviewer_wasm,
        encode_one(init).unwrap(),
        Some(controller),
    );
    assert_eq!(
        pic.canister_status(reviewer, Some(controller))
            .unwrap()
            .module_hash,
        Some(artifact_hash.to_vec()),
    );
    let response = call::<Result<LiveResponse<LiveReview>, String>>(
        &pic,
        reviewer,
        controller,
        "begin_membership_review",
        encode_one(vec![144_954u64]).unwrap(),
    )
    .unwrap();
    assert_eq!(response.registry_version, Some(66_013));
    assert_eq!(response.usage.calls, 9);
    let preview = response.outcome.unwrap();
    let token = preview.review_context.unwrap();
    assert_eq!(
        (preview.listed_subnets, preview.total_listed_subnets),
        (1, Some(96))
    );
    assert!(preview.report.scenarios[0].completed);
    let (&subnet, states) = preview.report.scenarios[0]
        .subnets
        .first_key_value()
        .unwrap();
    let before = &states.baseline;
    let after = states.after_steps[0].as_ref().unwrap();
    assert_eq!(
        (
            before.member_count,
            after.member_count,
            after.retained.len()
        ),
        (40, 40, 39)
    );
    assert_eq!(
        after.added[0].to_text(),
        "kaoz3-4okcl-24amq-v5y4k-vim56-4njvo-fwvyk-v4grq-kuqum-7zm3p-4qe"
    );
    assert_eq!(
        after.removed[0].to_text(),
        "tg4ec-b2g4p-h42kd-k7zvb-6rls2-i2q7l-gtr4h-ymr6v-rrez4-w6fao-oqe"
    );
    assert!(preview.assignments.contains(&(
        after.added[0],
        CandidateAssignment::UnknownOutsideListedSubnets
    )));
    assert!(
        preview.proposal_text.unwrap()[0]
            .summary
            .contains("Decommissioning of DC zh2")
    );
    let subnet_rules = preview
        .subnet_rules
        .unwrap()
        .into_iter()
        .find(|row| row.subnet == subnet)
        .unwrap();
    let read = |keys, label| {
        let wall = Instant::now();
        let balance = pic.cycle_balance(reviewer);
        let raw = pic
            .update_call(
                reviewer,
                controller,
                "membership_context_detail_page",
                encode_args((token, keys)).unwrap(),
            )
            .unwrap();
        let response = decode_one::<Result<LiveResponse<DetailRecords>, String>>(&raw)
            .unwrap()
            .unwrap();
        println!(
            "detail {label}: {} calls, {} source bytes, {} Candid bytes, {} ms wall, {} instructions, {} settled cycles, {} peak batch reservation",
            response.usage.calls,
            response.usage.source_bytes,
            raw.len(),
            wall.elapsed().as_millis(),
            response.usage.instructions,
            balance - pic.cycle_balance(reviewer),
            response.usage.peak_batch_reservation,
        );
        assert_eq!(response.registry_version, Some(66_013));
        assert_accounting(&response);
        assert!(response.receipts.iter().all(|r| r.method == "get_value"));
        response.outcome.unwrap()
    };
    let node_ids: Vec<_> = before
        .members
        .iter()
        .chain(&after.members)
        .copied()
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let mut nodes = BTreeMap::new();
    for batch in node_ids.chunks(24) {
        let DetailRecords::Nodes(records) = read(DetailKeys::Nodes(batch.to_vec()), "nodes") else {
            panic!()
        };
        nodes.extend(batch.iter().copied().zip(records));
    }
    let operator_ids: Vec<_> = nodes
        .values()
        .filter_map(|row| row.value()?.operator)
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let mut operators = BTreeMap::new();
    for batch in operator_ids.chunks(24) {
        let DetailRecords::Operators(records) =
            read(DetailKeys::Operators(batch.to_vec()), "operators")
        else {
            panic!()
        };
        operators.extend(batch.iter().copied().zip(records));
    }
    let dc_ids: Vec<_> = operators
        .values()
        .filter_map(|row| nexus_review_engine::data_center_key(&row.value()?.data_center))
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let mut data_centers = BTreeMap::new();
    for batch in dc_ids.chunks(24) {
        let DetailRecords::DataCenters(records) =
            read(DetailKeys::DataCenters(batch.to_vec()), "data centers")
        else {
            panic!()
        };
        data_centers.extend(batch.iter().cloned().zip(records));
    }
    assert!(matches!(nodes[&after.removed[0]], Record::Present { .. }));
    let args_for = |registry_version, data_centers| {
        encode_one(DetailComparisonInput {
            registry_version,
            subnet,
            preview_revision: preview.report.revision,
            before: before.members.clone(),
            after: after.members.clone(),
            kind: subnet_rules.kind,
            nodes: nodes.clone(),
            operators: operators.clone(),
            data_centers,
        })
        .unwrap()
    };
    let caller = id(90, 2);
    let full_args = args_for(66_013, data_centers);
    assert!(
        pic.query_call(
            reviewer,
            controller,
            "compare_membership_details",
            full_args.clone()
        )
        .is_err()
    );
    let mut too_large = full_args.clone();
    too_large.resize(256 * 1024 + 1, 0);
    let rejected = pic
        .update_call(reviewer, caller, "compare_membership_details", too_large)
        .unwrap_err();
    assert!(format!("{rejected:?}").contains("exceeds 256 KiB"));
    let wrong_version: Result<LiveMembershipComparison, String> = call(
        &pic,
        reviewer,
        caller,
        "compare_membership_details",
        args_for(1, BTreeMap::new()),
    );
    assert!(
        wrong_version
            .err()
            .unwrap()
            .contains("pinned Registry version")
    );

    let role = call::<Result<LiveResponse<RegistryRole>, String>>(
        &pic,
        reviewer,
        controller,
        "membership_registry_role",
        encode_one(token).unwrap(),
    )
    .unwrap();
    assert_eq!(role.registry_version, Some(66_013));
    assert_eq!(role.usage.calls, 1);
    assert_eq!(role.receipts[0].item, "nns_subnet_id");
    assert_eq!(role.outcome.unwrap().nns_subnet, Some(subnet));
    let no_motion = call::<Result<LiveResponse<PolicySnapshot>, String>>(
        &pic,
        reviewer,
        controller,
        "membership_target_topology",
        encode_args((token, None::<u64>)).unwrap(),
    )
    .unwrap();
    assert!(
        no_motion
            .receipts
            .iter()
            .all(|row| row.method == "get_value")
    );
    let policy = no_motion.outcome.unwrap();
    assert!(policy.motion.is_none());
    let compare_context = |input, caller| {
        let args = encode_args((input, token)).unwrap();
        let expected = sha256(&args);
        let comparison = call::<Result<LiveMembershipComparison, String>>(
            &pic,
            reviewer,
            caller,
            "compare_membership_context",
            args,
        );
        if let Ok(result) = &comparison {
            assert_eq!(result.input_hash, expected);
        }
        comparison
    };
    let original = || decode_one::<DetailComparisonInput>(&full_args).unwrap();
    let legacy_args = encode_args((original(), token, policy.digest)).unwrap();
    let legacy_digest = sha256(&legacy_args);
    let legacy = call::<Result<LiveMembershipComparison, String>>(
        &pic,
        reviewer,
        controller,
        "compare_membership_with_policy",
        legacy_args,
    )
    .unwrap();
    assert_eq!(legacy.input_hash, legacy_digest);
    assert_eq!(legacy.comparison.baseline.distances.valid_pairs, 780);
    assert!(
        compare_context(original(), controller)
            .unwrap()
            .target_rows
            .is_none()
    );
    for alter in [
        |input: &mut DetailComparisonInput| input.kind += 1,
        |input: &mut DetailComparisonInput| input.after.reverse(),
        |input: &mut DetailComparisonInput| input.registry_version -= 1,
        |input: &mut DetailComparisonInput| input.preview_revision[0] ^= 1,
        |input: &mut DetailComparisonInput| {
            input.nodes.pop_last();
        },
        |input: &mut DetailComparisonInput| {
            let Record::Present { value, .. } = input.data_centers.get_mut("sh1").unwrap() else {
                panic!()
            };
            value.registered_owner.push_str(" forged");
        },
        |input: &mut DetailComparisonInput| {
            let Record::Present { stamp, .. } = input.data_centers.get_mut("sh1").unwrap() else {
                panic!()
            };
            stamp.mutation_version = 1;
        },
    ] {
        let mut modified = original();
        alter(&mut modified);
        assert!(compare_context(modified, controller).is_err());
    }
    assert!(compare_context(original(), caller).is_err());

    let compare = |args: Vec<u8>| {
        let wall = Instant::now();
        let balance = pic.cycle_balance(reviewer);
        let expected = sha256(&args);
        let raw = pic
            .update_call(reviewer, caller, "compare_membership_details", args)
            .unwrap();
        let summary = decode_one::<Result<LiveMembershipComparison, String>>(&raw)
            .unwrap()
            .unwrap();
        assert_eq!(summary.input_hash, expected);
        assert_eq!(summary.analysis_version, ANALYSIS_VERSION);
        println!(
            "comparison: 0 source calls, 0 source bytes, {} Candid bytes, {} ms wall, {} instructions, {} settled cycles",
            raw.len(),
            wall.elapsed().as_millis(),
            summary.instructions,
            balance - pic.cycle_balance(reviewer)
        );
        summary
    };
    let full = compare(full_args);
    let full_hash = full.input_hash;
    let full = full.comparison;
    for (dimension, counts, largest, coefficients) in [
        (Dimension::RegisteredContinent, [6, 6], [17, 17], [1, 1]),
        (Dimension::RegisteredCountry, [24, 24], [3, 3], [5, 5]),
        (Dimension::DataCenter, [39, 38], [2, 3], [13, 12]),
        (Dimension::RegisteredOwner, [39, 38], [2, 3], [13, 12]),
        (Dimension::Provider, [38, 38], [3, 3], [12, 12]),
        (Dimension::Operator, [39, 38], [2, 3], [13, 12]),
    ] {
        for (index, state) in [&full.baseline, &full.selected].into_iter().enumerate() {
            let row = &state.distributions[&dimension];
            assert_eq!(row.groups.len(), counts[index]);
            assert_eq!(row.largest, Some(largest[index]));
            assert_eq!(row.unknown, 0);
            let threshold = row.greater_than_one_third.as_ref().unwrap();
            assert_eq!(threshold.nodes_required, 14);
            assert_eq!(threshold.groups_to_reach, Some(coefficients[index]));
        }
    }
    for area in [&full.registered_area_before, &full.registered_area_after] {
        assert_eq!(area.groups.len(), 31);
        assert_eq!(
            area.greater_than_one_third
                .as_ref()
                .unwrap()
                .groups_to_reach,
            Some(6)
        );
    }
    let group = |dimension, label: &str| {
        let key = Group::RegisteredLabel(label.into());
        (
            full.baseline.distributions[&dimension]
                .groups
                .get(&key)
                .copied()
                .unwrap_or(0),
            full.selected.distributions[&dimension]
                .groups
                .get(&key)
                .copied()
                .unwrap_or(0),
        )
    };
    assert_eq!(group(Dimension::DataCenter, "zh2"), (1, 0));
    assert_eq!(group(Dimension::DataCenter, "sh1"), (2, 3));
    assert_eq!(group(Dimension::RegisteredOwner, "Everyware"), (1, 0));
    assert_eq!(group(Dimension::RegisteredOwner, "Digital Realty"), (2, 3));
    for dimension in [Dimension::DataCenter, Dimension::RegisteredOwner] {
        let scores = [&full.baseline, &full.selected].map(|state| {
            state.distributions[&dimension]
                .greater_than_one_third
                .as_ref()
                .unwrap()
                .groups_to_reach
        });
        assert_eq!(scores, [Some(13), Some(12)]);
    }
    for (dimension, after) in &full.selected.distributions {
        let before = &full.baseline.distributions[dimension];
        println!(
            "{dimension:?}: groups {} -> {}, largest {:?} -> {:?}, >1/3 {:?} -> {:?}, unknown {} -> {}",
            before.groups.len(),
            after.groups.len(),
            before.largest,
            after.largest,
            before.greater_than_one_third,
            after.greater_than_one_third,
            before.unknown,
            after.unknown
        );
    }
    println!(
        "distance: {:?} -> {:?}",
        full.baseline.distances, full.selected.distances
    );
    assert_eq!(full.baseline.distances.total_pairs, 780);
    assert_eq!(full.selected.distances.total_pairs, 780);
    for (row, mean) in [
        (&full.baseline.distances, 7_367_029),
        (&full.selected.distances, 7_361_847),
    ] {
        assert_eq!((row.valid_pairs, row.known_nodes), (780, 40));
        assert_eq!(row.minimum_metres, Some(0));
        assert_eq!(row.mean_metres, Some(mean));
        assert_eq!(row.maximum_metres, Some(19_461_421));
    }
    let partial = compare(args_for(66_013, BTreeMap::new()));
    assert_ne!(full_hash, partial.input_hash);
    let partial = partial.comparison;
    assert_eq!(partial.selected.distances.valid_pairs, 0);
    assert_eq!(
        partial.selected.distributions[&Dimension::RegisteredCountry].unknown,
        40
    );
    assert!(
        partial.selected.distributions[&Dimension::RegisteredOwner]
            .greater_than_one_third
            .as_ref()
            .unwrap()
            .groups_to_reach
            .is_none()
    );
    assert_eq!(
        partial.selected.distributions[&Dimension::DataCenter],
        full.selected.distributions[&Dimension::DataCenter]
    );
    assert_eq!(
        partial.selected.distributions[&Dimension::Provider],
        full.selected.distributions[&Dimension::Provider]
    );

    let malformed: Result<LiveResponse<DetailRecords>, String> = call(
        &pic,
        reviewer,
        controller,
        "membership_detail_page",
        encode_args((66_013u64, DetailKeys::Nodes(vec![after.added[0]; 25]))).unwrap(),
    );
    assert!(malformed.is_err());
    let public_page: Result<LiveResponse<DetailRecords>, String> = call(
        &pic,
        reviewer,
        Principal::anonymous(),
        "membership_detail_page",
        encode_args((66_013u64, DetailKeys::Nodes(after.added.clone()))).unwrap(),
    );
    assert!(public_page.unwrap().outcome.is_ok());
    let finalized = call::<Result<LiveResponse<Vec<ProposalEvidence>>, String>>(
        &pic,
        reviewer,
        controller,
        "finalize_membership_review",
        encode_one(token).unwrap(),
    )
    .unwrap();
    assert_eq!(finalized.outcome.unwrap()[0].id, 144_954);
}

#[test]
#[ignore = "run through scripts/test-m0.sh to build Wasms and start PocketIC"]
fn shared_discovery_retains_original_observations_and_expires() {
    use nexus_reviewer::{LiveSubnetActivity, ObservedPurpose, RequestedReference};

    assert!(enabled());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .build();
    let controller = id(88, 1);
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, pic.topology().get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, pic.topology().get_app_subnets()[0]);
    pic.install_canister(
        fixture,
        wasm("target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm"),
        encode_args(()).unwrap(),
        Some(controller),
    );
    pic.install_canister(
        reviewer,
        wasm(".local/reviewer-fixture.wasm"),
        encode_one(Some(Sources {
            registry: fixture,
            governance: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    let load = |name| {
        call::<()>(
            &pic,
            fixture,
            controller,
            "load_review_case",
            encode_one(name).unwrap(),
        )
    };
    let activity = |who, method, selection: Vec<u64>, filter: Vec<RequestedReference>| {
        let wall = Instant::now();
        let resp = call::<Result<LiveResponse<LiveSubnetActivity>, String>>(
            &pic,
            reviewer,
            who,
            method,
            encode_args((selection, (!filter.is_empty()).then_some(filter))).unwrap(),
        )
        .unwrap();
        assert_accounting(&resp);
        println!(
            "{method}: {} calls, {} bytes, {} reused receipts, {} ms wall",
            resp.usage.calls,
            resp.usage.source_bytes,
            resp.usage.cache.as_ref().unwrap().reused_receipts,
            wall.elapsed().as_millis()
        );
        resp
    };
    load("review-checks-three-replacements");
    let cold = activity(controller, "subnet_activity_cached", vec![], vec![]);
    assert!(cold.usage.calls > 0);
    let original = cold.outcome.as_ref().unwrap();
    assert!(original.coverage.pagination_complete);
    assert_eq!(original.voting_pagination_complete, Some(true));
    assert_eq!(original.observation_window, None);
    let warm = activity(id(88, 2), "subnet_activity_cached", vec![], vec![]);
    let window = (cold.usage.started_at, cold.usage.finished_at);
    assert_eq!(warm.usage.calls, 0);
    assert_eq!(
        warm.outcome.as_ref().unwrap().observation_window,
        Some(window)
    );
    assert_eq!(warm.registry_version, cold.registry_version);
    assert!(warm.receipts.iter().zip(&cold.receipts).all(|(a, b)| {
        a.reused == Some(true) && a.observed_at == b.observed_at && a.reply_hash == b.reply_hash
    }));
    let query = pic
        .query_call(
            reviewer,
            id(88, 2),
            "observed_proposal_purpose",
            encode_one(990_001u64).unwrap(),
        )
        .unwrap();
    let purpose = decode_one::<Option<ObservedPurpose>>(&query)
        .unwrap()
        .unwrap();
    assert_eq!(purpose.proposal.id, 990_001);
    assert!((window.0..=window.1).contains(&purpose.observed_at));

    let finding = original
        .matches
        .iter()
        .find(|row| row.proposal == 990_001)
        .unwrap();
    let request = vec![(u64::MAX, finding.node, finding.requested_role)];
    let scoped = activity(
        id(88, 2),
        "subnet_activity_cached",
        vec![u64::MAX],
        request.clone(),
    );
    assert_eq!(scoped.usage.calls, 0);
    assert!(scoped.registry_version.is_none());
    let projected = scoped.outcome.unwrap();
    assert!(projected.node_projection.is_some());
    let fresh = activity(id(88, 2), "subnet_activity", vec![u64::MAX], request);
    let fresh = fresh.outcome.unwrap();
    let encoded =
        |row: &LiveSubnetActivity| encode_one(row.node_projection.as_ref().unwrap()).unwrap();
    assert_eq!(encoded(&projected), encoded(&fresh));

    load("nns-145077-recorded-open");
    let failed = activity(controller, "subnet_activity", vec![], vec![]);
    assert!(
        failed.outcome.as_ref().is_err()
            || !failed
                .outcome
                .as_ref()
                .unwrap()
                .coverage
                .pagination_complete
    );
    let still_warm = activity(id(88, 2), "subnet_activity_cached", vec![], vec![]);
    assert_eq!(still_warm.outcome.unwrap().observation_window, Some(window));

    pic.advance_time(Duration::from_secs(121));
    let expired = activity(id(88, 2), "subnet_activity_cached", vec![], vec![]);
    assert!(expired.usage.calls > 0);
    let purpose = pic
        .query_call(
            reviewer,
            controller,
            "observed_proposal_purpose",
            encode_one(990_001u64).unwrap(),
        )
        .unwrap();
    assert!(
        decode_one::<Option<ObservedPurpose>>(&purpose)
            .unwrap()
            .is_none()
    );
}

#[test]
#[ignore = "run through scripts/test-m0.sh to build Wasms and start PocketIC"]
fn exact_production_package_batch_and_rollback_keep_collector_off() {
    use nexus_reviewer::{CollectionStatus, RegistryStatus};

    assert!(enabled());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .build();
    let canonical = Sources::canonical();
    let controller = id(87, 1);
    let second = id(87, 2);
    for source in [canonical.registry, canonical.governance] {
        pic.create_canister_with_id(Some(controller), None, source)
            .unwrap();
        pic.install_canister(
            source,
            wasm("target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm"),
            encode_args(()).unwrap(),
            Some(controller),
        );
    }
    call::<()>(
        &pic,
        canonical.registry,
        controller,
        "set_registry_mode",
        encode_one(1u8).unwrap(),
    );
    call::<()>(
        &pic,
        canonical.registry,
        controller,
        "prepare_direct_registry",
        encode_args(()).unwrap(),
    );
    call::<()>(
        &pic,
        canonical.governance,
        controller,
        "enable_proposal_fixture",
        encode_args(()).unwrap(),
    );
    let previous = wasm("docs/release-candidates/activity-86110949/reviewer.wasm.gz");
    assert_eq!(
        sha256(&previous),
        [
            0xa9, 0x33, 0x7f, 0x47, 0xcc, 0xe5, 0xe2, 0x94, 0x71, 0x85, 0x98, 0xd0, 0xad, 0xf1,
            0xd3, 0xaa, 0x33, 0xfd, 0x03, 0x4f, 0x9b, 0x1a, 0x78, 0x6b, 0x81, 0xd1, 0xb2, 0xf5,
            0x70, 0x93, 0x59, 0xd2,
        ]
    );
    let candidate = wasm(".local/reviewer-production.wasm.gz");
    let reviewer = pic.create_canister_on_subnet(
        Some(controller),
        Some(pocket_ic::CanisterSettings {
            controllers: Some(vec![controller, second]),
            ..Default::default()
        }),
        pic.topology().get_app_subnets()[0],
    );
    pic.install_canister(
        reviewer,
        previous.clone(),
        encode_one(None::<Sources>).unwrap(),
        Some(controller),
    );
    call::<Result<(), String>>(
        &pic,
        reviewer,
        controller,
        "configure_collection_storage",
        encode_one(Some(3_072u64)).unwrap(),
    )
    .unwrap();
    let stable = || {
        let registry = call::<Result<RegistryStatus, String>>(
            &pic,
            reviewer,
            second,
            "registry_status",
            encode_args(()).unwrap(),
        )
        .unwrap();
        let collector = call::<Result<CollectionStatus, String>>(
            &pic,
            reviewer,
            second,
            "collection_status",
            encode_args(()).unwrap(),
        )
        .unwrap();
        assert!(!collector.enabled && collector.in_flight.is_none());
        encode_args((registry, collector)).unwrap()
    };
    // Initialize the preceding module's lazy stable cells before taking the
    // baseline, like a canister that has previously been upgraded.
    pic.upgrade_canister(
        reviewer,
        previous.clone(),
        encode_args(()).unwrap(),
        Some(controller),
    )
    .unwrap();
    pic.advance_time(Duration::from_secs(120));
    let checkpoint = stable();
    let settings = pic.canister_status(reviewer, Some(second)).unwrap();
    let batch = |label| {
        let start = Instant::now();
        let mut calls = 0;
        let mut bytes = 0;
        let mut hits = 0;
        let balance = pic.cycle_balance(reviewer);
        for ids in [&[90u64][..], &[93][..], &[93, 92][..], &[91][..], &[90][..]] {
            let resp = review(&pic, reviewer, controller, ids);
            assert!(resp.outcome.as_ref().unwrap().report.scenarios[0].completed);
            calls += resp.usage.calls;
            bytes += resp.usage.source_bytes;
            hits += resp.usage.cache.as_ref().map_or(0, |row| row.record_hits);
        }
        println!(
            "{label}: {calls} physical calls, {bytes} newly acquired bytes, {hits} record hits, {} ms batch, {} PocketIC cycles, {} Wasm memory bytes",
            start.elapsed().as_millis(),
            balance - pic.cycle_balance(reviewer),
            pic.canister_status(reviewer, Some(controller))
                .unwrap()
                .memory_metrics
                .wasm_memory_size
        );
        calls
    };
    let old_calls = batch("previous package");
    pic.upgrade_canister(
        reviewer,
        candidate.clone(),
        encode_args(()).unwrap(),
        Some(controller),
    )
    .unwrap();
    assert_eq!(stable(), checkpoint);
    let new_calls = batch("candidate package");
    assert!(new_calls * 3 < old_calls * 2);
    let upgraded = pic.canister_status(reviewer, Some(second)).unwrap();
    assert_eq!(upgraded.module_hash, Some(sha256(&candidate).to_vec()));
    assert_eq!(
        encode_one(&upgraded.settings).unwrap(),
        encode_one(&settings.settings).unwrap()
    );
    assert_eq!(
        upgraded.memory_metrics.stable_memory_size,
        settings.memory_metrics.stable_memory_size
    );
    pic.advance_time(Duration::from_secs(120));
    pic.upgrade_canister(
        reviewer,
        previous.clone(),
        encode_args(()).unwrap(),
        Some(second),
    )
    .unwrap();
    assert_eq!(stable(), checkpoint);
    let rolled_back = pic.canister_status(reviewer, Some(second)).unwrap();
    assert_eq!(rolled_back.module_hash, Some(sha256(&previous).to_vec()));
    assert_eq!(
        encode_one(&rolled_back.settings).unwrap(),
        encode_one(&settings.settings).unwrap()
    );
    assert_eq!(
        rolled_back.memory_metrics.stable_memory_size,
        settings.memory_metrics.stable_memory_size
    );
}

#[test]
#[ignore = "run through scripts/test-m0.sh to build Wasms and start PocketIC"]
fn boundary_lifecycle_uses_only_governance_for_open_and_terminal_proposals() {
    use nexus_review_engine::ProposalEvidence;

    assert!(enabled());
    let pic = PocketIcBuilder::new()
        .with_nns_subnet()
        .with_application_subnet()
        .build();
    let controller = id(88, 1);
    let fixture =
        pic.create_canister_on_subnet(Some(controller), None, pic.topology().get_nns().unwrap());
    let reviewer =
        pic.create_canister_on_subnet(Some(controller), None, pic.topology().get_app_subnets()[0]);
    pic.install_canister(
        fixture,
        wasm("target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm"),
        encode_args(()).unwrap(),
        Some(controller),
    );
    pic.install_canister(
        reviewer,
        wasm(".local/reviewer-fixture.wasm"),
        encode_one(Some(Sources {
            registry: fixture,
            governance: fixture,
        }))
        .unwrap(),
        Some(controller),
    );
    call::<()>(
        &pic,
        fixture,
        controller,
        "load_boundary_fixture",
        encode_one(0u8).unwrap(),
    );
    let observe = |ids: Vec<u64>| {
        call::<Result<LiveResponse<Vec<ProposalEvidence>>, String>>(
            &pic,
            reviewer,
            Principal::anonymous(),
            "boundary_proposal_lifecycle",
            encode_one(ids).unwrap(),
        )
    };
    for invalid in [vec![], vec![0], vec![990_430, 990_430]] {
        assert!(observe(invalid).is_err());
    }
    let verify = |response: LiveResponse<Vec<ProposalEvidence>>, count: usize| {
        assert_accounting(&response);
        assert_eq!(response.registry_version, None);
        assert_eq!(response.receipts.len(), count);
        assert!(
            response
                .receipts
                .iter()
                .all(|row| { row.source == fixture && row.method == "get_proposal_info" })
        );
        response.outcome.unwrap()
    };
    let original = verify(observe(vec![990_430]).unwrap(), 1);
    assert_eq!(original[0].function, 43);
    assert_eq!(original[0].lifecycle_status, 1);
    call::<()>(
        &pic,
        fixture,
        controller,
        "load_boundary_fixture",
        encode_one(14u8).unwrap(),
    );
    let current = verify(observe(vec![990_430, 990_440]).unwrap(), 2);
    assert_eq!(
        current
            .iter()
            .map(|row| (row.id, row.function, row.lifecycle_status))
            .collect::<Vec<_>>(),
        [(990_430, 43, 2), (990_440, 44, 4)]
    );
    assert_eq!(current[0].payload_hash, original[0].payload_hash);
}
