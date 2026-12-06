#[allow(dead_code)]
mod support;

use std::{
    collections::{BTreeMap, BTreeSet},
    time::{Duration, Instant},
};

use candid::{CandidType, Principal, decode_one, encode_args, encode_one};
use nexus_domain::sha256;
use nexus_ic_sources::{
    governance::{Action, ExecuteNnsFunction, Proposal, ProposalId, ProposalInfo},
    registry::wire::registry::subnet::v1::SubnetRecord,
};
use nexus_review_engine::{MembershipComparison, ProposalEvidence, data_center_key};
use nexus_reviewer::{
    DetailComparisonInput, DetailKeys, DetailRecords, LiveMembershipComparison, LiveReceipt,
    LiveResponse, LiveReview, LiveSubnetActivity, RegistryRole, RequestedReference, Sources,
    VerifiedMembershipExecution,
};
use pocket_ic::{PocketIc, PocketIcBuilder};
use prost::Message;
use serde::de::DeserializeOwned;

fn id(kind: u8, index: u16) -> Principal {
    let mut bytes = [kind; 29];
    bytes[..2].copy_from_slice(&index.to_be_bytes());
    bytes[28] = 2;
    Principal::from_slice(&bytes)
}

#[derive(CandidType)]
struct Instructions {
    subnet_id: Principal,
    node_ids_add: Vec<Principal>,
    node_ids_remove: Vec<Principal>,
}

struct Rig {
    pic: PocketIc,
    sources: Sources,
    reviewer: Principal,
    caller: Principal,
}

impl Rig {
    fn new(package: Vec<u8>) -> Self {
        let pic = PocketIcBuilder::new()
            .with_nns_subnet()
            .with_application_subnet()
            .build();
        let sources = Sources::canonical();
        let caller = id(90, 1);
        let fixture =
            support::wasm("target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm");
        for source in [sources.registry, sources.governance] {
            pic.create_canister_with_id(Some(caller), None, source)
                .unwrap();
            pic.install_canister(
                source,
                fixture.clone(),
                encode_args(()).unwrap(),
                Some(caller),
            );
        }
        let reviewer =
            pic.create_canister_on_subnet(Some(caller), None, pic.topology().get_app_subnets()[0]);
        pic.install_canister(
            reviewer,
            package,
            encode_one(None::<Sources>).unwrap(),
            Some(caller),
        );
        let rig = Self {
            pic,
            sources,
            reviewer,
            caller,
        };
        rig.fixture::<()>(
            rig.sources.registry,
            "set_registry_mode",
            encode_one(1u8).unwrap(),
        );
        rig.fixture::<()>(
            rig.sources.registry,
            "prepare_direct_registry",
            encode_args(()).unwrap(),
        );
        for index in 0..4 {
            let size = if index == 3 { 34 } else { 13 };
            rig.registry(
                format!("subnet_record_{}", id(22, index)),
                Some(
                    SubnetRecord {
                        membership: (1..=size)
                            .map(|n| id(21, index * 50 + n).as_slice().to_vec())
                            .collect(),
                        subnet_type: 1,
                        ..Default::default()
                    }
                    .encode_to_vec(),
                ),
            );
        }
        rig
    }

    fn fixture<T: CandidType + DeserializeOwned>(
        &self,
        source: Principal,
        method: &str,
        args: Vec<u8>,
    ) -> T {
        decode_one(
            &self
                .pic
                .update_call(source, self.caller, method, args)
                .unwrap(),
        )
        .unwrap()
    }

    fn registry(&self, name: String, value: Option<Vec<u8>>) {
        self.fixture::<()>(
            self.sources.registry,
            "set_direct_registry_record",
            encode_args((name, value)).unwrap(),
        );
    }

    fn proposal(&self, case: usize, status: i32) -> (u64, Principal) {
        let index = (case % 4) as u16;
        let proposal_id = 880_000 + case as u64;
        let subnet = id(22, index);
        let replacements = 1 + case % 3;
        let payload = Instructions {
            subnet_id: subnet,
            // These recorded synthetic registrations were removed from the
            // test subnets' membership above to form a finite candidate pool.
            node_ids_add: (0..replacements)
                .map(|n| id(21, 190 + ((case + n) % 10) as u16))
                .collect(),
            node_ids_remove: (0..replacements)
                .map(|n| id(21, index * 50 + 1 + ((case + n) % 12) as u16))
                .collect(),
        };
        let proposal = ProposalInfo {
            id: Some(ProposalId { id: proposal_id }),
            status,
            reward_status: Some(1),
            deadline_timestamp_seconds: None,
            topic: 8,
            proposal_timestamp_seconds: 1,
            executed_timestamp_seconds: 0,
            failed_timestamp_seconds: None,
            decided_timestamp_seconds: None,
            proposal: Some(Proposal {
                title: Some(format!("Synthetic batch proposal {proposal_id}")),
                summary: "Controlled benchmark input. No historical observation is claimed.".into(),
                action: Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                    nns_function: 31,
                    payload: encode_one(payload).unwrap(),
                })),
            }),
        };
        self.fixture::<()>(
            self.sources.governance,
            "set_demo_proposal",
            encode_args((proposal_id, encode_one(Some(proposal)).unwrap())).unwrap(),
        );
        (proposal_id, subnet)
    }

    fn update<T: CandidType + DeserializeOwned>(
        &self,
        method: &str,
        args: Vec<u8>,
        usage: &mut Work,
    ) -> Result<T, String> {
        usage.updates += 1;
        let reply = self
            .pic
            .update_call(self.reviewer, self.caller, method, args)
            .unwrap();
        usage.reply_bytes += reply.len();
        decode_one(&reply).unwrap()
    }

    fn live<T: CandidType + DeserializeOwned>(
        &self,
        method: &str,
        args: Vec<u8>,
        work: &mut Work,
    ) -> Result<LiveResponse<T>, String> {
        let response: LiveResponse<T> = self.update(method, args, work)?;
        let usage = &response.usage;
        work.calls += usage.calls;
        work.logical += response.receipts.len();
        work.fresh_bytes += usage.source_bytes;
        work.instructions += usage.instructions;
        let cache = usage.cache.as_ref().unwrap();
        work.hits += cache.record_hits;
        work.misses += cache.record_misses;
        work.reused_bytes += cache.reused_reply_bytes;
        work.cache_weight = work.cache_weight.max(cache.retained_record_bytes);
        assert_eq!(
            response.receipts.len(),
            usage.calls as usize + cache.reused_receipts as usize
        );
        Ok(response)
    }

    fn review(
        &self,
        case: usize,
        optimized: bool,
        work: &mut Work,
    ) -> Result<MembershipComparison, String> {
        let (id, subnet) = self.proposal(case, 1);
        let preview = self
            .live::<LiveReview>(
                "begin_membership_review",
                encode_one(vec![id]).unwrap(),
                work,
            )?
            .outcome
            .map_err(|error| format!("{error:?}"))?;
        let token = preview.review_context.unwrap();
        let view = &preview.report.scenarios[0].subnets[&subnet];
        let after = &view.after_steps[0].as_ref().unwrap().members;
        if optimized {
            assert_eq!(preview.execution_subnet, Some(subnet));
            let response = self.live::<VerifiedMembershipExecution>(
                "execute_membership_review",
                encode_args((token, subnet)).unwrap(),
                work,
            )?;
            let execution = response.outcome.map_err(|error| format!("{error:?}"))?;
            let start = execution.final_receipt_start as usize;
            let final_rows = execution
                .final_verification
                .map_err(|error| format!("{error:?}"))?;
            assert_eq!(final_rows[0].id, id);
            assert_eq!(response.receipts[start].method, "get_proposal_info");
            assert_ne!(response.receipts[start].reused, Some(true));
            assert_eq!(
                sha256(&execution.comparison_input),
                execution.comparison.input_hash
            );
            let input: DetailComparisonInput = decode_one(&execution.comparison_input).unwrap();
            assert_eq!(&input.after, after);
            assert_eq!(input.before, view.baseline.members);
            assert_stamps(&input, &response.receipts[..start]);
            work.calculation_instructions += execution.comparison.instructions;
            return Ok(execution.comparison.comparison);
        }
        let nodes: Vec<_> = view
            .baseline
            .members
            .iter()
            .chain(after)
            .copied()
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        let mut input = DetailComparisonInput {
            registry_version: preview.report.manifest.registry_version,
            subnet,
            preview_revision: preview.report.revision,
            before: view.baseline.members.clone(),
            after: after.clone(),
            kind: 1,
            nodes: BTreeMap::new(),
            operators: BTreeMap::new(),
            data_centers: BTreeMap::new(),
        };
        for page in nodes.chunks(24) {
            let DetailRecords::Nodes(rows) = self
                .live(
                    "membership_context_detail_page",
                    encode_args((token, DetailKeys::Nodes(page.to_vec()))).unwrap(),
                    work,
                )?
                .outcome
                .unwrap()
            else {
                unreachable!()
            };
            input.nodes.extend(page.iter().copied().zip(rows));
        }
        let operators: Vec<_> = input
            .nodes
            .values()
            .filter_map(|row| row.value()?.operator)
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        for page in operators.chunks(24) {
            let DetailRecords::Operators(rows) = self
                .live(
                    "membership_context_detail_page",
                    encode_args((token, DetailKeys::Operators(page.to_vec()))).unwrap(),
                    work,
                )?
                .outcome
                .unwrap()
            else {
                unreachable!()
            };
            input.operators.extend(page.iter().copied().zip(rows));
        }
        let centers: Vec<_> = input
            .operators
            .values()
            .filter_map(|row| data_center_key(&row.value()?.data_center))
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        for page in centers.chunks(24) {
            let DetailRecords::DataCenters(rows) = self
                .live(
                    "membership_context_detail_page",
                    encode_args((token, DetailKeys::DataCenters(page.to_vec()))).unwrap(),
                    work,
                )?
                .outcome
                .unwrap()
            else {
                unreachable!()
            };
            input.data_centers.extend(page.iter().cloned().zip(rows));
        }
        self.live::<RegistryRole>("membership_registry_role", encode_one(token).unwrap(), work)?
            .outcome
            .unwrap();
        let calculated: LiveMembershipComparison = self.update(
            "compare_membership_context",
            encode_args((input, token)).unwrap(),
            work,
        )?;
        work.calculation_instructions += calculated.instructions;
        let response = self.live::<Vec<ProposalEvidence>>(
            "finalize_membership_review",
            encode_one(token).unwrap(),
            work,
        )?;
        assert_eq!(response.outcome.unwrap()[0].id, id);
        Ok(calculated.comparison)
    }
}

fn assert_stamps(input: &DetailComparisonInput, receipts: &[LiveReceipt]) {
    for (item, stamp) in input.nodes.iter().filter_map(|(id, row)| {
        let stamp = match row {
            nexus_review_engine::Record::Present { stamp, .. }
            | nexus_review_engine::Record::Deleted(stamp) => Some(stamp),
            nexus_review_engine::Record::Unavailable { stamp, .. } => stamp.as_ref(),
            nexus_review_engine::Record::Missing => None,
        };
        stamp.map(|stamp| (format!("node_record_{id}"), stamp))
    }) {
        let row = &receipts[stamp.page_observation as usize - 1];
        assert_eq!(row.item, item);
        for id in &stamp.chunk_observations {
            assert_eq!(receipts[*id as usize - 1].method, "get_chunk");
        }
    }
}

#[derive(Debug, Default)]
struct Work {
    updates: u32,
    calls: u32,
    logical: usize,
    hits: u32,
    misses: u32,
    fresh_bytes: u64,
    reused_bytes: u64,
    cache_weight: u64,
    reply_bytes: usize,
    instructions: u64,
    calculation_instructions: u64,
}

fn burst(package: Vec<u8>, optimized: bool) -> Vec<Vec<u8>> {
    let rig = Rig::new(package);
    let start = Instant::now();
    let balance = rig.pic.cycle_balance(rig.reviewer);
    let mut totals = Work::default();
    let mut ready = vec![];
    // 23 different subjects over four synthetic subnet snapshots, then a
    // revisit and a fresh Registry pin. No allowance reset or clock advance.
    for (position, case) in (0..23).chain([0, 23]).enumerate() {
        if position == 24 {
            rig.registry("unrelated_test_key".into(), Some(vec![1]));
        }
        let before = Instant::now();
        let mut work = Work::default();
        let result = rig.review(case, optimized, &mut work);
        println!(
            "optimized={optimized} position={position} case={case} elapsed_ms={} {work:?}",
            before.elapsed().as_millis()
        );
        match result {
            Ok(comparison) => ready.push(encode_one(comparison).unwrap()),
            Err(error) => {
                println!("admission stopped at {position}: {error}");
                assert!(!optimized && error.contains("budget"));
                break;
            }
        }
        totals.updates += work.updates;
        totals.calls += work.calls;
        totals.logical += work.logical;
        totals.hits += work.hits;
        totals.misses += work.misses;
        totals.fresh_bytes += work.fresh_bytes;
        totals.reused_bytes += work.reused_bytes;
        totals.cache_weight = totals.cache_weight.max(work.cache_weight);
        totals.reply_bytes += work.reply_bytes;
        totals.instructions += work.instructions;
        totals.calculation_instructions += work.calculation_instructions;
    }
    println!(
        "optimized={optimized} verified={} wall_ms={} cycles={} wasm_bytes={} {totals:?}",
        ready.len(),
        start.elapsed().as_millis(),
        balance - rig.pic.cycle_balance(rig.reviewer),
        rig.pic
            .canister_status(rig.reviewer, Some(rig.caller))
            .unwrap()
            .memory_metrics
            .wasm_memory_size
    );
    ready
}

#[test]
#[ignore = "complete comparison against exact packages in disposable PocketIC"]
fn complete_verified_batch_using_production_limits() {
    let old = support::wasm("docs/release-candidates/reviewer-evidence-reuse/reviewer.wasm.gz");
    let new = std::fs::read(std::env::var_os("NEXUS_REHEARSAL_NEW").unwrap()).unwrap();
    let baseline = burst(old, false);
    let optimized = burst(new, true);
    assert!(baseline.len() >= 10);
    assert_eq!(optimized.len(), 25);
    assert_eq!(baseline, optimized[..baseline.len()]);
    assert_eq!(optimized[0], optimized[23]);
}

#[test]
#[ignore = "run against exact candidate in disposable PocketIC"]
fn execution_rejects_cross_caller_wrong_scope_and_stale_or_changed_proposal() {
    let rig = Rig::new(std::fs::read(std::env::var_os("NEXUS_REHEARSAL_NEW").unwrap()).unwrap());
    let (id, subnet) = rig.proposal(0, 1);
    let preview = || {
        rig.live::<LiveReview>(
            "begin_membership_review",
            encode_one(vec![id]).unwrap(),
            &mut Work::default(),
        )
        .unwrap()
        .outcome
        .unwrap()
    };
    let token = preview().review_context.unwrap();
    let execute =
        |caller, token, target| -> Result<LiveResponse<VerifiedMembershipExecution>, String> {
            decode_one(
                &rig.pic
                    .update_call(
                        rig.reviewer,
                        caller,
                        "execute_membership_review",
                        encode_args((token, target)).unwrap(),
                    )
                    .unwrap(),
            )
            .unwrap()
        };
    assert!(execute(id_for_other_caller(), token, subnet).is_err());
    assert!(execute(rig.caller, token, Principal::anonymous()).is_err());
    let new = preview().review_context.unwrap();
    assert!(execute(rig.caller, token, subnet).is_err());
    rig.proposal(0, 3);
    let blocked = execute(rig.caller, new, subnet).unwrap().outcome.unwrap();
    assert!(matches!(
        blocked.final_verification,
        Err(nexus_reviewer::LiveError::ProposalChanged { .. })
    ));
    rig.pic.advance_time(Duration::from_secs(30 * 60 + 1));
    assert!(execute(rig.caller, new, subnet).is_err());
}

fn id_for_other_caller() -> Principal {
    id(90, 2)
}

#[test]
#[ignore = "compare exact production and hotfix packages in disposable PocketIC"]
fn complete_batch_crosses_previous_physical_source_allowance() {
    let previous =
        support::wasm("docs/release-candidates/reviewer-batch-throughput/reviewer.wasm.gz");
    let candidate = std::fs::read(std::env::var_os("NEXUS_REHEARSAL_NEW").unwrap()).unwrap();

    let run = |package, hotfix| {
        let rig = Rig::new(package);
        let starting_balance = rig.pic.cycle_balance(rig.reviewer);
        let mut work = Work::default();
        let mut completed = Vec::new();
        let mut stopped = None;
        rig.live::<LiveSubnetActivity>(
            "subnet_activity_cached",
            encode_args((Vec::<u64>::new(), None::<Vec<RequestedReference>>)).unwrap(),
            &mut work,
        )
        .unwrap()
        .outcome
        .unwrap();
        for case in 0..23 {
            // Unrelated changes create different valid Registry pins while
            // leaving membership evidence unchanged. This exercises ordinary
            // exact-version cache misses without disabling cache or admission.
            rig.registry("unrelated_test_key".into(), Some(vec![case as u8]));
            match rig.review(case, true, &mut work) {
                Ok(comparison) => completed.push(encode_one(comparison).unwrap()),
                Err(error) => {
                    stopped = Some(error);
                    break;
                }
            }
            let id = 880_000 + case as u64;
            let activity = rig
                .live::<LiveSubnetActivity>(
                    "subnet_activity_cached",
                    encode_args((vec![id], None::<Vec<RequestedReference>>)).unwrap(),
                    &mut work,
                )
                .unwrap();
            if let Err(error) = activity.outcome {
                stopped = Some(format!("{error:?}"));
                break;
            }
        }
        println!(
            "hotfix={hotfix} complete={} stopped={stopped:?} cycles={} {work:?}",
            completed.len(),
            starting_balance - rig.pic.cycle_balance(rig.reviewer)
        );
        (completed, stopped, work)
    };

    let (old, stopped, old_work) = run(previous, false);
    let (new, new_error, new_work) = run(candidate, true);
    assert_eq!(stopped.as_deref(), Some("PublicBudget"));
    assert!(!old.is_empty() && old.len() < 23);
    assert!(old_work.calls <= 768);
    assert_eq!(new_error, None);
    assert_eq!(new.len(), 23);
    assert_eq!(old, new[..old.len()]);
    assert!(new_work.calls > 768);
    assert_eq!(new_work.updates, 70);
}

#[test]
#[ignore = "run against the built Reviewer in disposable PocketIC"]
fn split_live_capture_is_pinned_bounded_and_rejects_terminal_baselines() {
    use candid::{IDLArgs, IDLValue, TypeEnv, idl_hash};
    use nexus_domain::{CanisterRange, SplitSubnet};
    use nexus_ic_sources::registry::wire::registry::{
        dc::v1::{DataCenterRecord, Gps},
        node::v1::NodeRecord,
        node_operator::v1::NodeOperatorRecord,
        subnet::v1::SubnetListRecord,
    };
    use nexus_review_engine::{SplitComparison, SplitFinding};
    use nexus_reviewer::SplitObservation;

    #[derive(CandidType, serde::Deserialize)]
    struct ObservedSplit {
        initial: Vec<ProposalEvidence>,
        final_observations: Vec<ProposalEvidence>,
        comparison: SplitComparison,
    }

    let mut rig =
        Rig::new(std::fs::read(std::env::var_os("NEXUS_REHEARSAL_NEW").unwrap()).unwrap());
    rig.fixture::<()>(
        rig.sources.governance,
        "enable_demo_listing",
        encode_args(()).unwrap(),
    );
    let source = id(22, 0);
    let other = id(22, 1);
    let roster = (1..=13).map(|index| id(21, index)).collect::<Vec<_>>();
    let added = (187..=199).map(|index| id(21, index)).collect::<Vec<_>>();
    let ids = [990270u64, 990271, 990272, 990273];
    let set = |id, function, payload, status| {
        let info = ProposalInfo {
            id: Some(ProposalId { id }),
            status,
            reward_status: Some(1),
            deadline_timestamp_seconds: None,
            topic: 8,
            proposal_timestamp_seconds: 1,
            executed_timestamp_seconds: u64::from(status == 4),
            failed_timestamp_seconds: None,
            decided_timestamp_seconds: None,
            proposal: Some(Proposal {
                title: Some(format!("Synthetic split test {id}")),
                summary: "Disposable fixture".into(),
                action: Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                    nns_function: function,
                    payload,
                })),
            }),
        };
        rig.fixture::<()>(
            rig.sources.governance,
            "set_demo_proposal",
            encode_args((id, encode_one(Some(info)).unwrap())).unwrap(),
        );
    };
    let subnets = (0..110).map(|index| id(22, index)).collect::<Vec<_>>();
    rig.registry(
        "subnet_list".into(),
        Some(
            SubnetListRecord {
                subnets: subnets.iter().map(|id| id.as_slice().to_vec()).collect(),
            }
            .encode_to_vec(),
        ),
    );
    for (index, subnet) in subnets.iter().enumerate().skip(4) {
        rig.registry(
            format!("subnet_record_{subnet}"),
            Some(
                SubnetRecord {
                    membership: vec![id(25, index as u16).as_slice().to_vec()],
                    subnet_type: 1,
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        );
    }
    for (index, node) in roster.iter().chain(&added).enumerate() {
        let operator = id(23, index as u16);
        let center = format!("split-{index}");
        rig.registry(
            format!("node_record_{node}"),
            Some(
                NodeRecord {
                    node_operator_id: operator.as_slice().to_vec(),
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        );
        rig.registry(
            format!("node_operator_record_{operator}"),
            Some(
                NodeOperatorRecord {
                    node_operator_principal_id: operator.as_slice().to_vec(),
                    node_provider_principal_id: id(24, index as u16).as_slice().to_vec(),
                    dc_id: center.clone(),
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        );
        rig.registry(
            format!("data_center_record_{center}"),
            Some(
                DataCenterRecord {
                    id: center,
                    region: "North America,US,Synthetic".into(),
                    owner: format!("Fixture {index}"),
                    gps: Some(Gps {
                        latitude: 40.0 + index as f32 / 10.0,
                        longitude: -73.0,
                    }),
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        );
    }
    for (id, range) in ids[1..].iter().zip([0..3, 3..7, 7..13]) {
        set(
            *id,
            31,
            encode_one(Instructions {
                subnet_id: source,
                node_ids_add: added[range].to_vec(),
                node_ids_remove: vec![],
            })
            .unwrap(),
            1,
        );
    }
    let range = |index| Principal::from_slice(&[0, 0, 0, 0, 0, 0, 0, index, 1, 1]);
    let executable = encode_one(SplitSubnet {
        source_subnet_id: source,
        destination_node_ids: added.clone(),
        destination_canister_ranges: vec![CanisterRange {
            start: range(3),
            end: range(6),
        }],
        initial_dkg_subnet_id: None,
    })
    .unwrap();
    set(ids[0], 56, executable.clone(), 1);
    let run = |prep: Vec<u64>| {
        let raw = rig
            .pic
            .update_call(
                rig.reviewer,
                rig.caller,
                "observe_subnet_split",
                encode_args((ids[0], prep)).unwrap(),
            )
            .unwrap();
        let observation = decode_one::<Result<LiveResponse<ObservedSplit>, String>>(&raw)
            .unwrap()
            .unwrap();
        println!(
            "Split fixture: {} source calls, {} source bytes, {} Candid bytes",
            observation.usage.calls,
            observation.usage.source_bytes,
            raw.len()
        );
        assert!(observation.usage.calls <= 384);
        if let Err(error) = &observation.outcome {
            println!("Split fixture diagnosis: {error:?}");
        }
        assert!(observation.usage.source_bytes <= 4 * 1024 * 1024);
        (observation, raw)
    };
    let (projected, raw) = run(ids[1..].to_vec());
    assert!(projected.registry_version.is_some());
    let observation = projected.outcome.unwrap();
    assert_eq!(observation.initial.len(), 4);
    assert_eq!(
        observation.final_observations[0].payload_hash,
        sha256(&executable)
    );
    let split = observation.comparison;
    assert_eq!(split.observed_parent, roster);
    assert!(
        split
            .observed_partition_findings
            .contains(&SplitFinding::ParentDoesNotContainDestination)
    );
    assert_eq!(
        split
            .projected_stages
            .iter()
            .map(|(_, nodes)| nodes.len())
            .collect::<Vec<_>>(),
        [16, 20, 26]
    );
    assert!(
        split
            .prerequisite_findings
            .contains(&SplitFinding::RoutingEvidenceUnavailable)
    );
    let remaining = split.remaining.unwrap();
    let destination = split.destination.unwrap();
    assert_eq!(remaining.selected.members, roster);
    assert_eq!(destination.selected.members, added);
    assert_eq!(remaining.baseline, destination.baseline);
    let check = |raw: Vec<u8>| {
        decode_one::<Result<nexus_domain::Hash, String>>(
            &rig.pic
                .query_call(
                    rig.reviewer,
                    rig.caller,
                    "validate_subnet_split_observation",
                    encode_one(&raw).unwrap(),
                )
                .unwrap(),
        )
        .unwrap()
    };
    assert_eq!(check(raw.clone()), Ok(sha256(&raw)));
    fn field<'a>(value: &'a mut IDLValue, name: &str) -> &'a mut IDLValue {
        match value {
            IDLValue::Record(fields) => {
                &mut fields
                    .iter_mut()
                    .find(|f| f.id.get_id() == idl_hash(name))
                    .unwrap()
                    .val
            }
            IDLValue::Variant(variant) if variant.0.id.get_id() == idl_hash(name) => {
                &mut variant.0.val
            }
            _ => panic!("Missing Candid field {name}"),
        }
    }
    for mutation in ["parent", "preparation", "count", "finding", "pin"] {
        let mut args = IDLArgs::from_bytes(&raw).unwrap();
        let response = field(&mut args.args[0], "Ok");
        if mutation == "pin" {
            let IDLValue::Opt(pin) = field(response, "registry_version") else {
                panic!("missing pin");
            };
            *pin.as_mut() = IDLValue::Nat64(1);
        } else {
            let comparison = field(field(field(response, "outcome"), "Ok"), "comparison");
            match mutation {
                "parent" => *field(comparison, "observed_parent") = IDLValue::Vec(vec![]),
                "preparation" => *field(comparison, "projected_stages") = IDLValue::Vec(vec![]),
                "count" => {
                    let IDLValue::Opt(result) = field(comparison, "destination") else {
                        panic!("missing destination")
                    };
                    *field(field(result, "baseline"), "member_count") = IDLValue::Nat32(25);
                }
                "finding" => *field(comparison, "prerequisite_findings") = IDLValue::Vec(vec![]),
                _ => unreachable!(),
            }
        }
        let bytes = args
            .to_bytes_with_types(
                &TypeEnv::new(),
                &[Result::<LiveResponse<SplitObservation>, String>::ty()],
            )
            .unwrap();
        assert!(check(bytes).is_err(), "accepted modified {mutation}");
    }
    if let Some(output) = std::env::var_os("NEXUS_SPLIT_REPLAY_OUTPUT") {
        std::fs::write(output, raw).unwrap();
    }
    let (unmet, _) = run(vec![]);
    let unmet = unmet.outcome.unwrap().comparison;
    assert!(unmet.remaining.is_none() && unmet.destination.is_none());
    let instruction = |subnet, add, remove| {
        encode_one(Instructions {
            subnet_id: subnet,
            node_ids_add: add,
            node_ids_remove: remove,
        })
        .unwrap()
    };
    set(990274, 31, instruction(other, vec![added[0]], vec![]), 1);
    set(990275, 31, instruction(source, vec![], vec![added[0]]), 1);
    set(990276, 31, b"broken".to_vec(), 1);
    set(990277, 56, vec![], 1);
    let discovery = |id| {
        rig.live::<LiveSubnetActivity>(
            "subnet_activity",
            encode_args((vec![id], None::<Vec<RequestedReference>>)).unwrap(),
            &mut Work::default(),
        )
        .unwrap()
        .outcome
        .unwrap()
    };
    let membership = discovery(ids[1]);
    assert!(
        membership
            .matches
            .iter()
            .any(|row| row.other == ids[0] && row.node == added[0])
    );
    let split = discovery(ids[0]);
    for id in [ids[1], 990274, 990275] {
        assert!(
            split
                .matches
                .iter()
                .any(|row| row.other == id && row.node == added[0])
        );
    }
    assert!(
        split
            .proposals
            .iter()
            .any(|row| row.id == 990274 && row.target_subnet == Some(other))
    );
    assert!(
        split.coverage.missing_payloads > 0
            && split.coverage.malformed_payloads > 0
            && !split.complete
    );

    let install_roster = |members: &[Principal]| {
        rig.registry(
            format!("subnet_record_{source}"),
            Some(
                SubnetRecord {
                    membership: members.iter().map(|id| id.as_slice().to_vec()).collect(),
                    subnet_type: 1,
                    ..Default::default()
                }
                .encode_to_vec(),
            ),
        )
    };
    set(
        ids[1],
        31,
        instruction(source, added[..3].to_vec(), vec![]),
        4,
    );
    install_roster(&[roster.as_slice(), &added[..3]].concat());
    let (partial, _) = run(ids[2..].to_vec());
    let partial = partial.outcome.unwrap().comparison;
    assert_eq!(partial.observed_parent.len(), 16);
    assert_eq!(
        partial
            .projected_stages
            .iter()
            .map(|row| row.1.len())
            .collect::<Vec<_>>(),
        [20, 26]
    );
    assert!(partial.remaining.is_some());
    assert!(run(ids[1..].to_vec()).0.outcome.is_err());
    install_roster(&[roster.as_slice(), added.as_slice()].concat());
    let expanded = run(vec![]).0.outcome.unwrap().comparison;
    assert_eq!(expanded.observed_parent.len(), 26);
    assert!(expanded.projected_stages.is_empty());
    assert!(expanded.observed_partition_findings.is_empty());
    assert_eq!(expanded.remaining.unwrap().selected.members, roster);

    set(ids[0], 56, executable, 4);
    let (terminal, _) = run(vec![]);
    assert!(terminal.registry_version.is_none());
    assert_eq!(terminal.usage.calls, 1);
    assert!(terminal.outcome.is_err());
}

#[test]
#[ignore = "run the ordinary editor against a disposable Reviewer gateway"]
fn ordinary_live_editor_captures_reopens_and_exports() {
    let Some(path) = std::env::var_os("NEXUS_MEMBERSHIP_BROWSER_OUTPUT") else {
        return;
    };
    let mut rig =
        Rig::new(std::fs::read(std::env::var_os("NEXUS_REHEARSAL_NEW").unwrap()).unwrap());
    let (proposal, _) = rig.proposal(0, 1);
    let gateway = rig.pic.make_live(None);
    let status = std::process::Command::new("node")
        .arg(support::root().join("web/browser-live-membership-capture.mjs"))
        .arg(gateway.as_str())
        .arg(rig.reviewer.to_text())
        .arg(proposal.to_string())
        .arg(path)
        .status()
        .unwrap();
    assert!(status.success());
}
