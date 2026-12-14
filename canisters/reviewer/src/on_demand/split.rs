//! A single bounded pre-execution observation for a split and its explicit preparation.
use std::collections::{BTreeMap, BTreeSet};

use candid::{CandidType, Principal};
use nexus_domain::{Hash, SplitSubnet, sha256};
use nexus_ic_sources::{
    decode_candid, governance,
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
    CALL_LIMIT, LiveError, LiveResponse, NODE_LIMIT, RESULT_BYTES, Request, RequestGuard,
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
    listed_subnets: Option<Vec<Principal>>,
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

#[cfg(feature = "prepared-results")]
impl SplitObservation {
    pub(super) fn has_resulting_committees(&self) -> bool {
        self.comparison.remaining.is_some() && self.comparison.destination.is_some()
    }
}

#[derive(CandidType, Deserialize)]
struct SplitRegistryValue {
    observation: u64,
    record_version: u64,
    timestamp_nanos: Option<u64>,
    bytes: Vec<u8>,
    raw_reply: Option<Vec<u8>>,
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
            raw_reply: Some(body),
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

pub(super) async fn observe(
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
    let instructions = proposal_instructions(request, sources.governance, ids).await?;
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
    set_preparation_assignments(&mut preparation, pin, &coverage);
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
    let signing_keys = signing_key_count(&record);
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
        prerequisites(
            &record,
            roster.value().map(Vec::as_slice),
            migrations.as_deref(),
        ),
    );
    let executables = instructions
        .iter()
        .map(|(_, info)| {
            info.executable()
                .expect("observed executable")
                .payload
                .clone()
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
        listed_subnets: roster.value().cloned(),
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

fn signing_key_count(record: &pb::subnet::v1::SubnetRecord) -> u32 {
    record
        .chain_key_config
        .as_ref()
        .map_or(0, |config| config.key_configs.len() as u32)
}

fn prerequisites<'a>(
    record: &pb::subnet::v1::SubnetRecord,
    roster: Option<&'a [Principal]>,
    migrations: Option<&'a [Principal]>,
) -> SplitPrerequisites<'a> {
    SplitPrerequisites {
        subnet_type: record.subnet_type,
        halted: record.is_halted,
        signing: signing_key_count(record) > 0,
        rental: record.canister_cycles_cost_schedule == 2,
        enabled: None,
        listed_subnets: roster,
        source_ranges: None,
        migration_subnets: migrations,
    }
}

fn set_preparation_assignments(
    preparation: &mut [SplitPreparation],
    pin: u64,
    coverage: &IncomingCoverage,
) {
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
    for stage in preparation {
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
            .map(|id| {
                (
                    id,
                    assignments
                        .get(&id)
                        .cloned()
                        .unwrap_or(SplitIncomingAssignment::Unavailable),
                )
            })
            .collect();
    }
}

/// Recalculate the supplied observation without source reads. This verifies
/// internal agreement. The portable bytes and their receipts remain user-supplied.
#[ic_cdk::query]
fn validate_subnet_split_observation(wire: Vec<u8>) -> Result<Hash, String> {
    if wire.len() > RESULT_BYTES + 512 * 1024 {
        return Err("Portable split observation exceeds the validation limit.".into());
    }
    let response = decode_candid::<Result<LiveResponse<SplitObservation>, String>>(&wire)??;
    validate_portable(response)?;
    Ok(sha256(&wire))
}

fn validate_portable(response: LiveResponse<SplitObservation>) -> Result<(), String> {
    let pin = response
        .registry_version
        .filter(|pin| *pin > 0)
        .ok_or("Missing Registry pin.")?;
    let row = response
        .outcome
        .map_err(|_| "No accepted split observation.")?;
    let receipts = response.receipts;
    let sources = capture::sources();
    if receipts.len() > CALL_LIMIT
        || row.initial.is_empty()
        || row.initial.len() > 4
        || row.executables.len() != row.initial.len()
        || row.final_observations.len() != row.initial.len()
        || [row.nodes.len(), row.operators.len(), row.data_centers.len()]
            .into_iter()
            .any(|len| len > NODE_LIMIT)
        || row.preparation_coverage.assignments.len() > NODE_LIMIT
        || row.preparation_coverage.checked > row.preparation_coverage.listed
    {
        return Err(
            "Split evidence exceeds the permitted scope or has inconsistent coverage.".into(),
        );
    }
    let receipt = |id: u64| receipts.iter().find(|entry| entry.id == id);
    let mut ids = BTreeSet::new();
    for (index, before) in row.initial.iter().enumerate() {
        let after = &row.final_observations[index];
        if before.id == 0
            || !ids.insert(before.id)
            || before.id != after.id
            || !matches!(before.lifecycle_status, 1 | 3)
            || before.executed_at_seconds.is_some()
            || before.observed_at_nanos > after.observed_at_nanos
            || before.payload_hash != sha256(&row.executables[index])
            || check_proposal(before, after).is_err()
            || [before, after].iter().any(|evidence| {
                receipt(evidence.observation).is_none_or(|source| {
                    source.source != sources.governance
                        || source.method != "get_proposal_info"
                        || source.item != evidence.id.to_string()
                        || source.reply_hash != Some(evidence.raw_hash)
                        || source.observed_at != evidence.observed_at_nanos
                        || source.reject.is_some()
                })
            })
        {
            return Err("Governance instructions or capture receipts disagree.".into());
        }
    }

    let executable = |index: usize| governance::ExecuteNnsFunction {
        nns_function: row.initial[index].function,
        payload: row.executables[index].clone(),
    };
    if governance::split_subnet(&executable(0))?.as_ref() != Some(&row.payload) {
        return Err("The retained split payload does not match the observation.".into());
    }

    let registry_value = |entry: &SplitRegistryValue, key: &str| -> Result<(), String> {
        let raw = entry
            .raw_reply
            .as_deref()
            .ok_or("The portable case lacks the original Registry reply bytes.")?;
        let source = receipt(entry.observation).ok_or("The Registry value has no receipt.")?;
        if source.source != sources.registry
            || source.method != "get_value"
            || source.item != key
            || source.reject.is_some()
            || source.argument_hash != sha256(&value_request_for_name(key, pin))
            || source.reply_hash != Some(sha256(raw))
            || source.reply_bytes != raw.len() as u64
            || source.observed_at
                < row
                    .initial
                    .iter()
                    .map(|row| row.observed_at_nanos)
                    .max()
                    .unwrap()
            || source.observed_at
                > row
                    .final_observations
                    .iter()
                    .map(|row| row.observed_at_nanos)
                    .min()
                    .unwrap()
        {
            return Err("Registry reply identity, pin or receipt differs.".into());
        }
        let value =
            decode_value_for_name(raw, key, pin)?.ok_or("Missing pinned Registry value.")?;
        if entry.record_version != value.version
            || entry.timestamp_nanos != value.timestamp_nanos
            || !matches!(value.content, ValueContent::Inline(bytes) if bytes == entry.bytes)
        {
            return Err("Pinned Registry value or mutation version differs.".into());
        }
        Ok(())
    };
    registry_value(
        &row.parent_record,
        &RecordKey::Subnet(row.payload.source_subnet_id).name(),
    )?;
    if let Some(migration) = &row.migration_record {
        registry_value(migration, "canister_migrations")?;
    }
    let record = pb::subnet::v1::SubnetRecord::decode(row.parent_record.bytes.as_slice())
        .map_err(|error| error.to_string())?;
    let observed = record
        .membership
        .iter()
        .map(|id| Principal::try_from_slice(id))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;
    if observed.len() > NODE_LIMIT
        || row.subnet_type != record.subnet_type
        || row.halted != record.is_halted
        || row.replica_version != record.replica_version_id
        || row.signing_keys != signing_key_count(&record)
        || row.rental != (record.canister_cycles_cost_schedule == 2)
    {
        return Err("Displayed source configuration differs from the pinned subnet.".into());
    }
    let mut incoming = BTreeSet::new();
    let mut preparation = Vec::new();
    for i in 1..row.initial.len() {
        let action = governance::membership(&executable(i))?.ok_or("Unsupported preparation.")?;
        match &action {
            MembershipAction::Add { subnet, nodes }
            | MembershipAction::Change {
                subnet, add: nodes, ..
            } if *subnet == row.payload.source_subnet_id && nodes.len() <= NODE_LIMIT => {
                incoming.extend(nodes.iter().copied())
            }
            _ => return Err("Preparation is for a different operation or source subnet.".into()),
        }
        preparation.push(SplitPreparation {
            evidence: row.initial[i].clone(),
            pin,
            action,
            incoming_assignments: vec![],
        });
    }
    let covered: BTreeSet<_> = row
        .preparation_coverage
        .assignments
        .iter()
        .map(|(id, _)| *id)
        .collect();
    if covered != incoming
        || covered.len() != row.preparation_coverage.assignments.len()
        || observed
            .iter()
            .copied()
            .chain(incoming)
            .collect::<BTreeSet<_>>()
            .len()
            > NODE_LIMIT
    {
        return Err("Preparation assignment evidence does not cover the selected inputs.".into());
    }
    set_preparation_assignments(&mut preparation, pin, &row.preparation_coverage);
    let migrations = row.migration_record.as_ref().and_then(migration_paths);
    let expected = compare_split(
        &row.payload,
        &observed,
        pin,
        &preparation,
        &TopologyEvidence {
            nodes: &row.nodes,
            operators: &row.operators,
            data_centers: &row.data_centers,
        },
        prerequisites(
            &record,
            row.listed_subnets.as_deref(),
            migrations.as_deref(),
        ),
    );
    if expected != row.comparison
        || row.migration_path_subnet_references != migrations.map(|ids| ids.len() as u32)
    {
        return Err(
            "Retained rosters, metrics or material findings differ from the recalculation.".into(),
        );
    }
    Ok(())
}
