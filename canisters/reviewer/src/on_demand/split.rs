//! A single bounded pre-execution observation for a split and its explicit preparation.
use std::collections::{BTreeMap, BTreeSet};

use candid::{CandidType, Principal};
use nexus_domain::SplitSubnet;
use nexus_ic_sources::{
    governance,
    projection::RecordKey,
    registry::{ValueContent, decode_value_for_name, value_request_for_name, wire::registry as pb},
};
use nexus_review_engine::{
    DataCenter, MembershipAction, Node, Operator, ProposalEvidence, Record, ReviewError,
    SplitComparison, SplitIncomingAssignment, SplitPreparation, SplitPrerequisites,
    TopologyEvidence, compare_split,
};
use prost::Message;
use serde::Deserialize;

use super::{
    LiveError, LiveResponse, NODE_LIMIT, Request, RequestGuard,
    capture::{self, IncomingAssignment, IncomingCoverage},
    check_proposal,
    detail::{ExecutionError, RegistryGraph},
    proposal_instructions,
    registry::{Resolver, pinned_head},
    source_error,
};
use crate::{Sources, review_records};

#[derive(CandidType, Deserialize)]
pub struct SplitObservation {
    payload: SplitSubnet,
    executables: Vec<Vec<u8>>,
    initial: Vec<ProposalEvidence>,
    final_observations: Vec<ProposalEvidence>,
    comparison: SplitComparison,
    preparation_coverage: IncomingCoverage,
    parent_record: SplitRegistryValue,
    migration_record: Option<SplitRegistryValue>,
    subnet_type: i32,
    halted: bool,
    replica_version: String,
    signing_keys: u32,
    rental: bool,
    migration_path_subnet_references: Option<u32>,
    nodes: BTreeMap<Principal, Record<Node>>,
    operators: BTreeMap<Principal, Record<Operator>>,
    data_centers: BTreeMap<String, Record<DataCenter>>,
}

#[derive(CandidType, Deserialize)]
struct SplitRegistryValue {
    observation: u64,
    record_version: u64,
    timestamp_nanos: Option<u64>,
    bytes: Vec<u8>,
}

#[ic_cdk::update]
async fn observe_subnet_split(
    split: u64,
    preparation: Vec<u64>,
) -> Result<LiveResponse<SplitObservation>, String> {
    let mut ids = vec![split];
    ids.extend(preparation);
    if ids.len() > 4
        || ids.contains(&0)
        || ids.iter().copied().collect::<BTreeSet<_>>().len() != ids.len()
    {
        return Err("Select a split and up to three distinct preparatory proposal IDs.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let outcome = observe(&mut request, capture::sources(), &ids).await;
    Ok(request.finish(outcome))
}

async fn read_inline(
    request: &mut Request,
    source: Principal,
    pin: u64,
    key: String,
) -> Result<Result<SplitRegistryValue, LiveError>, LiveError> {
    let args = value_request_for_name(&key, pin);
    let reply = request.one(source, "get_value", key.clone(), args).await?;
    Ok((|| {
        let body = reply
            .body
            .map_err(|reason| source_error(reply.id, reason))?;
        let value = decode_value_for_name(&body, &key, pin)
            .map_err(|reason| source_error(reply.id, reason))?
            .ok_or_else(|| {
                source_error(reply.id, "Registry value is absent at the requested pin")
            })?;
        let ValueContent::Inline(bytes) = value.content else {
            return Err(source_error(
                reply.id,
                "Chunked split-specific evidence is unavailable",
            ));
        };
        Ok(SplitRegistryValue {
            observation: reply.id,
            record_version: value.version,
            timestamp_nanos: value.timestamp_nanos,
            bytes,
        })
    })())
}

fn migration_paths(row: &SplitRegistryValue) -> Option<Vec<Principal>> {
    let record = pb::routing_table::v1::CanisterMigrations::decode(row.bytes.as_slice()).ok()?;
    let mut subnets = vec![];
    for entry in record.entries {
        if entry.range.is_none() || entry.subnet_ids.len() < 2 {
            return None;
        }
        for subnet in entry.subnet_ids {
            subnets.push(Principal::try_from_slice(&subnet.principal_id?.raw).ok()?);
        }
    }
    Some(subnets)
}

async fn observe(
    request: &mut Request,
    sources: Sources,
    ids: &[u64],
) -> Result<SplitObservation, LiveError> {
    let invalid = |evidence: &ProposalEvidence| {
        LiveError::InvalidEvidence(ReviewError::MalformedPayload {
            id: evidence.id,
            observation: evidence.observation,
        })
    };
    let unsupported = |evidence: &ProposalEvidence| {
        LiveError::InvalidEvidence(ReviewError::UnsupportedAction {
            id: evidence.id,
            observation: evidence.observation,
            function: Some(evidence.function),
        })
    };
    let mut instructions = proposal_instructions(request, sources.governance, ids).await?;
    for (evidence, _) in &instructions {
        if !matches!(evidence.lifecycle_status, 1 | 3) || evidence.executed_at_seconds.is_some() {
            return Err(source_error(
                evidence.observation,
                "A terminal proposal cannot establish a historical split baseline. Open retained evidence.",
            ));
        }
    }
    let (split, info) = &instructions[0];
    let payload = governance::split_subnet(info.executable().expect("observed executable"))
        .map_err(|_| invalid(split))?
        .ok_or_else(|| unsupported(split))?;
    let mut preparation = vec![];
    let mut incoming = BTreeSet::new();
    for (evidence, info) in &instructions[1..] {
        let action = governance::membership(info.executable().expect("observed executable"))
            .map_err(|_| invalid(evidence))?
            .ok_or_else(|| unsupported(evidence))?;
        let (subnet, additions) = match &action {
            MembershipAction::Add { subnet, nodes } => (subnet, nodes),
            MembershipAction::Change { subnet, add, .. } => (subnet, add),
            MembershipAction::Remove { .. } => return Err(unsupported(evidence)),
        };
        if *subnet != payload.source_subnet_id || additions.len() > NODE_LIMIT {
            return Err(invalid(evidence));
        }
        incoming.extend(additions.iter().copied());
        preparation.push(SplitPreparation {
            evidence: evidence.clone(),
            pin: 0,
            action,
            incoming_assignments: vec![],
        });
    }

    let pin = pinned_head(request, sources.registry).await?;
    let parent_record = read_inline(
        request,
        sources.registry,
        pin,
        RecordKey::Subnet(payload.source_subnet_id).name(),
    )
    .await??;
    let record = pb::subnet::v1::SubnetRecord::decode(parent_record.bytes.as_slice())
        .map_err(|error| source_error(parent_record.observation, error.to_string()))?;
    let observed = record
        .membership
        .iter()
        .map(|bytes| Principal::try_from_slice(bytes))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| source_error(parent_record.observation, error.to_string()))?;
    let members = observed
        .iter()
        .copied()
        .chain(incoming.iter().copied())
        .collect::<BTreeSet<_>>();
    if members.len() > NODE_LIMIT || observed.len() > NODE_LIMIT {
        return Err(source_error(
            parent_record.observation,
            "Split roster exceeds the review node limit",
        ));
    }
    let migration_record =
        read_inline(request, sources.registry, pin, "canister_migrations".into())
            .await?
            .ok();
    let migrations = migration_record.as_ref().and_then(migration_paths);

    let mut registry = Resolver {
        request,
        source: sources.registry,
        version: pin,
        pinned: true,
        chunks: BTreeMap::new(),
    };
    let roster = registry
        .read(vec![RecordKey::SubnetList], review_records::roster)
        .await?
        .pop()
        .expect("one subnet list");
    let coverage =
        capture::verify_assignments(&mut registry, incoming, payload.source_subnet_id).await?;
    let assignments: BTreeMap<_, _> = coverage
        .assignments
        .iter()
        .map(|(node, assignment)| {
            let result = match assignment {
                IncomingAssignment::RegisteredUnassigned if coverage.checked == coverage.listed => {
                    SplitIncomingAssignment::RegisteredUnassigned
                }
                IncomingAssignment::Incomplete | IncomingAssignment::RegisteredUnassigned => {
                    SplitIncomingAssignment::Unavailable
                }
                _ => SplitIncomingAssignment::Conflicting,
            };
            (*node, result)
        })
        .collect();
    for stage in &mut preparation {
        stage.pin = pin;
        let additions = match &stage.action {
            MembershipAction::Add { nodes, .. } => nodes,
            MembershipAction::Change { add, .. } => add,
            MembershipAction::Remove { .. } => unreachable!("unsupported preparation"),
        };
        stage.incoming_assignments = additions
            .iter()
            .copied()
            .collect::<BTreeSet<_>>()
            .into_iter()
            .map(|id| (id, assignments[&id].clone()))
            .collect();
    }
    let mut graph = RegistryGraph::default();
    graph
        .resolve(&mut registry, members, None)
        .await
        .map_err(|error| match error {
            ExecutionError::Source(error) => error,
            ExecutionError::Session(reason) => source_error(parent_record.observation, reason),
        })?;

    let final_observations = proposal_instructions(request, sources.governance, ids).await?;
    for ((initial, _), (final_evidence, _)) in instructions.iter().zip(&final_observations) {
        check_proposal(initial, final_evidence)?;
    }
    let signing_keys = record
        .chain_key_config
        .as_ref()
        .map_or(0, |config| config.key_configs.len() as u32);
    let rental = record.canister_cycles_cost_schedule == 2;
    let comparison = compare_split(
        &payload,
        &observed,
        pin,
        &preparation,
        &TopologyEvidence {
            nodes: &graph.nodes,
            operators: &graph.operators,
            data_centers: &graph.data_centers,
        },
        SplitPrerequisites {
            subnet_type: record.subnet_type,
            halted: record.is_halted,
            signing: signing_keys > 0,
            rental,
            enabled: None,
            listed_subnets: roster.value().map(Vec::as_slice),
            source_ranges: None,
            migration_subnets: migrations.as_deref(),
        },
    );
    let executables = instructions
        .iter_mut()
        .map(|(_, info)| {
            info.proposal
                .as_mut()
                .and_then(|proposal| proposal.action.as_mut())
                .map(|action| match action {
                    governance::Action::ExecuteNnsFunction(action) => {
                        std::mem::take(&mut action.payload)
                    }
                    _ => unreachable!("observed executable"),
                })
                .expect("observed executable")
        })
        .collect();
    Ok(SplitObservation {
        payload,
        executables,
        initial: instructions.into_iter().map(|(row, _)| row).collect(),
        final_observations: final_observations.into_iter().map(|(row, _)| row).collect(),
        preparation_coverage: coverage,
        comparison,
        parent_record,
        migration_record,
        subnet_type: record.subnet_type,
        halted: record.is_halted,
        replica_version: record.replica_version_id,
        signing_keys,
        rental,
        migration_path_subnet_references: migrations.map(|ids| ids.len() as u32),
        nodes: graph.nodes,
        operators: graph.operators,
        data_centers: graph.data_centers,
    })
}
