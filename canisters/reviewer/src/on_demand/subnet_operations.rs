//! One proposal and bounded original-pin context. Routing shard discovery is
//! finite and never claims that the Registry key family was enumerated.
use std::collections::BTreeSet;

use candid::{CandidType, Principal, encode_one};
use nexus_domain::{CanisterRange, Hash, sha256};
use nexus_ic_sources::{
    decode_candid,
    governance::{Action, ProposalInfo},
    projection::RecordKey,
    registry::{
        ValueContent, changes_request, decode_value_for_name, value_request_for_name,
        wire::registry as pb,
    },
    subnet_operations::{self, CREATE_SUBNET, CreateSubnetInstruction, SubnetOperation},
};
use nexus_review_engine::{
    MembershipState, RegisteredTopology, TopologyEvidence, compare_membership, describe_subnet,
};
use prost::Message;
use serde::Deserialize;

use super::{
    LiveError, LiveResponse, PARALLEL, Request, RequestGuard,
    assignment::{Survey, survey},
    capture,
    detail::RegistryGraph,
    registry::{Resolver, pinned_head},
    source_error,
};
use crate::{Sources, review_records};

const SHARD_LOOKBACK: u64 = 64;
const CHANGE_REPLY_LIMIT: usize = 1280 * 1024;
const ROSTER_LIMIT: usize = 64;

#[derive(CandidType, Deserialize)]
pub struct ProposalInspection {
    proposal: u64,
    title: Option<String>,
    lifecycle: i32,
    kind: ProposalReviewKind,
    function: Option<i32>,
    payload_hash: Option<Hash>,
    operation: Option<SubnetOperation>,
    creation: Option<ProposedSubnet>,
    initial: EvidenceReply,
    final_proposal: Option<EvidenceReply>,
    lifecycle_bracket: bool,
    records: Vec<RegistryRead>,
    change_discovery: Option<EvidenceReply>,
    subnets: Vec<ObservedSubnet>,
    source_ranges: Vec<CanisterRange>,
    migration_overlap: Option<Vec<subnet_operations::MigrationRange>>,
    issues: Vec<String>,
}

#[derive(CandidType, Deserialize)]
struct ProposedSubnet {
    instruction: CreateSubnetInstruction,
    evidence: Option<CreationEvidence>,
}

#[derive(CandidType, Deserialize)]
struct CreationEvidence {
    topology: RegisteredTopology,
    nodes: Vec<CreationNode>,
    points: Option<Vec<(Principal, f64, f64, String)>>,
    listed_subnets: Option<u32>,
    checked_subnets: u32,
}

#[derive(CandidType, Deserialize)]
struct CreationNode {
    node: Principal,
    registered: Option<bool>,
    api_boundary: Option<bool>,
    observed_subnets: Vec<Principal>,
}

#[cfg(feature = "prepared-results")]
impl ProposalInspection {
    pub(super) fn matches_preparation(&self, action: Option<(i32, Hash)>) -> bool {
        self.lifecycle == 1 && self.function.zip(self.payload_hash) == action
    }

    pub(super) fn has_pinned_context(&self) -> bool {
        self.lifecycle_bracket
            && self.operation.as_ref().is_some_and(|operation| {
                operation
                    .subnets()
                    .into_iter()
                    .all(|id| self.subnets.iter().any(|subnet| subnet.subnet == id))
            })
    }
}

#[derive(Clone, Debug, CandidType, Deserialize)]
pub enum ProposalReviewKind {
    Membership,
    Boundary,
    Split,
    Administration,
    Firewall,
    SubnetOperation,
    InstallCode,
    Unsupported,
}

#[derive(CandidType, Deserialize)]
struct EvidenceReply {
    receipt: u64,
    bytes: Vec<u8>,
}

#[derive(CandidType, Deserialize)]
struct RegistryRead {
    key: String,
    receipt: u64,
    raw: Option<Vec<u8>>,
    value: Option<Vec<u8>>,
    error: Option<String>,
}

#[derive(CandidType, Deserialize)]
struct ObservedSubnet {
    subnet: Principal,
    members: Vec<Principal>,
    kind: i32,
    is_halted: bool,
    cooling_down: bool,
    halt_at_cup_height: bool,
    topology: Option<MembershipState>,
    points: Vec<(Principal, f64, f64, String)>,
}

#[ic_cdk::update]
async fn inspect_proposal_operation(
    proposal: u64,
) -> Result<LiveResponse<ProposalInspection>, String> {
    if proposal == 0 {
        return Err("A positive proposal ID is required.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let outcome = inspect(&mut request, capture::sources(), proposal).await;
    Ok(request.finish(outcome))
}

async fn proposal(
    request: &mut Request,
    source: Principal,
    id: u64,
) -> Result<(ProposalInfo, EvidenceReply), LiveError> {
    let reply = request
        .one(
            source,
            "get_proposal_info",
            id.to_string(),
            encode_one(id).expect("proposal ID"),
        )
        .await?;
    let bytes = reply
        .body
        .map_err(|reason| source_error(reply.id, reason))?;
    let info = decode_candid::<Option<ProposalInfo>>(&bytes)
        .map_err(|err| source_error(reply.id, err))?
        .filter(|info| info.id.is_some_and(|proposal| proposal.id == id))
        .ok_or_else(|| {
            source_error(reply.id, "Governance did not return the selected proposal.")
        })?;
    Ok((
        info,
        EvidenceReply {
            receipt: reply.id,
            bytes,
        },
    ))
}

async fn read_records(
    request: &mut Request,
    source: Principal,
    pin: u64,
    keys: Vec<String>,
) -> Result<Vec<RegistryRead>, LiveError> {
    let replies = request
        .read(
            source,
            "get_value",
            keys.iter()
                .map(|key| (key.clone(), value_request_for_name(key, pin)))
                .collect(),
        )
        .await?;
    Ok(keys
        .into_iter()
        .zip(replies)
        .map(|(key, reply)| {
            let (raw, value, error) = match reply.body {
                Ok(raw) => {
                    let decoded = decode_value_for_name(&raw, &key, pin).and_then(|result| {
                        match result.map(|value| value.content) {
                            Some(ValueContent::Inline(bytes)) => Ok(Some(bytes)),
                            None => Ok(None),
                            _ => Err("Chunked value falls outside this bounded review.".into()),
                        }
                    });
                    match decoded {
                        Ok(value) => (Some(raw), value, None),
                        Err(err) => (Some(raw), None, Some(err)),
                    }
                }
                Err(err) => (None, None, Some(err)),
            };
            RegistryRead {
                key,
                receipt: reply.id,
                raw,
                value,
                error,
            }
        })
        .collect())
}

pub(super) fn classify(info: &ProposalInfo, function: Option<i32>) -> ProposalReviewKind {
    let action = info.proposal.as_ref().and_then(|row| row.action.as_ref());
    match (action, function) {
        (Some(Action::AddOrRemoveNodeProvider(_)), _) | (_, Some(16 | 23)) => {
            ProposalReviewKind::Administration
        }
        (Some(Action::InstallCode(_)), _) => ProposalReviewKind::InstallCode,
        (_, Some(2 | 13 | 31)) => ProposalReviewKind::Membership,
        (_, Some(43 | 44)) => ProposalReviewKind::Boundary,
        (_, Some(56)) => ProposalReviewKind::Split,
        (_, Some(25..=27)) => ProposalReviewKind::Firewall,
        (
            _,
            Some(
                CREATE_SUBNET | subnet_operations::UPDATE_SUBNET | subnet_operations::MERGE_SUBNETS,
            ),
        ) => ProposalReviewKind::SubnetOperation,
        _ => ProposalReviewKind::Unsupported,
    }
}

pub(super) async fn inspect(
    request: &mut Request,
    sources: Sources,
    id: u64,
) -> Result<ProposalInspection, LiveError> {
    let (info, initial) = proposal(request, sources.governance, id).await?;
    let executable = info.executable();
    let function = executable.map(|action| action.nns_function);
    let mut output = ProposalInspection {
        proposal: id,
        title: info.proposal.as_ref().and_then(|row| row.title.clone()),
        lifecycle: info.status,
        kind: classify(&info, function),
        function,
        payload_hash: executable.map(|action| sha256(&action.payload)),
        operation: None,
        creation: None,
        initial,
        final_proposal: None,
        lifecycle_bracket: false,
        records: vec![],
        change_discovery: None,
        subnets: vec![],
        source_ranges: vec![],
        migration_overlap: None,
        issues: vec![],
    };
    let Some(executable) = executable else {
        return Ok(output);
    };
    let decoded = if function == Some(CREATE_SUBNET) {
        subnet_operations::create_subnet(executable).map(|instruction| {
            output.creation = Some(ProposedSubnet {
                instruction,
                evidence: None,
            });
        })
    } else {
        subnet_operations::subnet_operation(executable)
            .map(|operation| output.operation = operation)
    };
    if let Err(error) = decoded {
        output.issues.push(format!(
            "Executable instruction could not be decoded: {error}"
        ));
        return Ok(output);
    }
    if output.operation.is_none() && output.creation.is_none() {
        return Ok(output);
    }
    if !matches!(info.status, 1 | 3) || info.executed_timestamp_seconds != 0 {
        output.issues.push("The proposal is terminal. The retained instruction cannot establish its historical before-state.".into());
        return Ok(output);
    }
    let gathered = if let Some(action) = output.operation.clone() {
        context(request, sources.registry, &mut output, &action).await
    } else if let Some(creation) = output.creation.as_mut() {
        if creation.instruction.members.len() > ROSTER_LIMIT {
            output
                .issues
                .push("The requested roster exceeds the bounded context limit of 64 nodes.".into());
            Ok(())
        } else {
            creation_context(request, sources.registry, &creation.instruction)
                .await
                .map(|evidence| creation.evidence = Some(evidence))
        }
    } else {
        unreachable!("a decoded operation or creation is required")
    };
    if let Err(error) = gathered {
        output
            .issues
            .push(format!("Registry context was incomplete: {error:?}"));
    }
    match proposal(request, sources.governance, id).await {
        Ok((after, reply)) => {
            output.lifecycle_bracket = info.status == after.status
                && info.executed_timestamp_seconds == after.executed_timestamp_seconds
                && info.proposal_timestamp_seconds == after.proposal_timestamp_seconds
                && after.executable().is_some_and(|after| {
                    Some(after.nns_function) == function
                        && Some(sha256(&after.payload)) == output.payload_hash
                });
            output.final_proposal = Some(reply);
        }
        Err(error) => output.issues.push(format!(
            "The final Governance observation failed: {error:?}"
        )),
    }
    if !output.lifecycle_bracket {
        output.issues.push("The original instruction and lifecycle could not be confirmed around the Registry reads.".into());
    }
    Ok(output)
}

async fn creation_context(
    request: &mut Request,
    source: Principal,
    instruction: &CreateSubnetInstruction,
) -> Result<CreationEvidence, LiveError> {
    let pin = pinned_head(request, source).await?;
    let mut resolver = Resolver {
        request,
        source,
        version: pin,
        pinned: true,
        chunks: Default::default(),
    };
    let candidates = instruction.members.iter().copied().collect::<BTreeSet<_>>();
    let role_keys = instruction
        .members
        .iter()
        .copied()
        .map(RecordKey::ApiBoundary)
        .collect::<Vec<_>>();
    let missing = candidates
        .iter()
        .copied()
        .map(RecordKey::Node)
        .chain(role_keys.iter().cloned())
        .filter(|key| !resolver.is_cached(key))
        .count();
    if missing > 0 {
        RequestGuard::charge_cold_work((missing.div_ceil(PARALLEL) as u64 * 3).min(48))?;
    }
    let mut graph = RegistryGraph::default();
    graph
        .resolve(&mut resolver, candidates.clone(), None)
        .await
        .map_err(|error| match error {
            super::detail::ExecutionError::Source(error) => error,
            super::detail::ExecutionError::Session(_) => unreachable!("no session was opened"),
        })?;
    let coverage = survey(&mut resolver, &candidates, Survey::Cached).await?;
    let roles = resolver.read(role_keys, review_records::boundary).await?;
    let evidence = TopologyEvidence {
        nodes: &graph.nodes,
        operators: &graph.operators,
        data_centers: &graph.data_centers,
    };
    Ok(CreationEvidence {
        topology: describe_subnet(&evidence, &instruction.members, instruction.subnet_type),
        points: Some(registered_points(&graph, &instruction.members)),
        listed_subnets: coverage.listed,
        checked_subnets: coverage.checked,
        nodes: instruction
            .members
            .iter()
            .copied()
            .zip(roles)
            .map(|(node, role)| CreationNode {
                node,
                registered: graph.nodes.get(&node).and_then(capture::registered),
                api_boundary: capture::registered(&role),
                observed_subnets: coverage.matches[&node].clone(),
            })
            .collect(),
    })
}

fn registered_points(
    graph: &RegistryGraph,
    members: &[Principal],
) -> Vec<(Principal, f64, f64, String)> {
    members
        .iter()
        .filter_map(|id| {
            let node = graph.nodes.get(id)?.value()?;
            let operator = graph.operators.get(&node.operator?)?.value()?;
            let key = nexus_review_engine::data_center_key(&operator.data_center)?;
            let center = graph.data_centers.get(&key)?.value()?;
            let point = center.coordinates.as_ref()?;
            Some((
                *id,
                f64::from(point.latitude_e7) / 10_000_000.0,
                f64::from(point.longitude_e7) / 10_000_000.0,
                operator.data_center.clone(),
            ))
        })
        .collect()
}

async fn context(
    request: &mut Request,
    source: Principal,
    output: &mut ProposalInspection,
    action: &SubnetOperation,
) -> Result<(), LiveError> {
    let subnets = action.subnets();
    if subnets.len() == 2 && subnets[0] == subnets[1] {
        output
            .issues
            .push("Merge requires two distinct subnets.".into());
        return Ok(());
    }
    let pin = pinned_head(request, source).await?;
    let mut keys = subnets
        .iter()
        .copied()
        .map(RecordKey::Subnet)
        .map(|key| key.name())
        .collect::<Vec<_>>();
    if matches!(action, SubnetOperation::Merge(_)) {
        keys.push("canister_migrations".into());
    }
    output.records = read_records(request, source, pin, keys).await?;
    for (id, read) in subnets.into_iter().zip(&output.records) {
        let Some(value) = &read.value else {
            output
                .issues
                .push(format!("Pinned subnet record unavailable for {id}."));
            continue;
        };
        let Some(record) = pb::subnet::v1::SubnetRecord::decode(value.as_slice()).ok() else {
            output
                .issues
                .push(format!("Pinned subnet record for {id} did not decode."));
            continue;
        };
        let members = record
            .membership
            .iter()
            .map(|bytes| Principal::try_from_slice(bytes))
            .collect::<Result<Vec<_>, _>>();
        let Ok(members) = members else {
            output
                .issues
                .push(format!("Invalid member principal in {id}."));
            continue;
        };
        if members.is_empty() || members.len() != members.iter().collect::<BTreeSet<_>>().len() {
            output.issues.push(format!(
                "The pinned roster for {id} was empty or contained duplicates."
            ));
            continue;
        }
        output.subnets.push(ObservedSubnet {
            subnet: id,
            members,
            kind: record.subnet_type,
            is_halted: record.is_halted,
            cooling_down: record.cooling_down,
            halt_at_cup_height: record.halt_at_cup_height,
            topology: None,
            points: vec![],
        });
    }
    if let SubnetOperation::Merge(merge) = action {
        routing_context(request, source, pin, output, merge.source_subnet).await?;
        let members = output
            .subnets
            .iter()
            .flat_map(|row| row.members.iter().copied())
            .collect::<BTreeSet<_>>();
        if !members.is_empty() && members.len() <= ROSTER_LIMIT {
            let mut graph = RegistryGraph::default();
            let mut resolver = Resolver {
                request,
                source,
                version: pin,
                pinned: true,
                chunks: Default::default(),
            };
            if graph.resolve(&mut resolver, members, None).await.is_ok() {
                let evidence = TopologyEvidence {
                    nodes: &graph.nodes,
                    operators: &graph.operators,
                    data_centers: &graph.data_centers,
                };
                for row in &mut output.subnets {
                    row.topology = Some(
                        compare_membership(&evidence, &row.members, &row.members, row.kind)
                            .baseline,
                    );
                    row.points = registered_points(&graph, &row.members);
                }
            } else {
                output
                    .issues
                    .push("Roster geography or diversity inputs could not all be resolved.".into());
            }
        } else {
            output
                .issues
                .push("Roster geography is outside the bounded resolver's available scope.".into());
        }
    }
    Ok(())
}

async fn routing_context(
    request: &mut Request,
    registry: Principal,
    pin: u64,
    output: &mut ProposalInspection,
    source: Principal,
) -> Result<(), LiveError> {
    let after = pin.saturating_sub(SHARD_LOOKBACK);
    let changes = request
        .one(
            registry,
            "get_changes_since",
            "Recent routing shard keys".into(),
            changes_request(after),
        )
        .await?;
    output.issues.push(
        "Routing coverage is limited to shards found in one recent Registry changes page.".into(),
    );
    let body = changes.body.map_err(|err| source_error(changes.id, err))?;
    if body.len() > CHANGE_REPLY_LIMIT {
        output
            .issues
            .push("The routing changes page exceeded the retained evidence limit.".into());
        return Ok(());
    }
    let keys = subnet_operations::routing_keys(&body, after, pin);
    // The prepared archive carries the discovery receipt and exact selected
    // shard replies. The ordinary expert capture retains the entire page.
    if !request.needs_wire_replies() {
        output.change_discovery = Some(EvidenceReply {
            receipt: changes.id,
            bytes: body,
        });
    }
    let keys = keys.map_err(|err| source_error(changes.id, err))?;
    if keys.is_empty() {
        output
            .issues
            .push("No routing shard was identified in the bounded changes page.".into());
        return Ok(());
    }
    let shards = read_records(request, registry, pin, keys).await?;
    output.records.extend(shards);
    let values = output
        .records
        .iter()
        .filter(|row| row.key.starts_with(subnet_operations::ROUTING_SHARD_PREFIX))
        .collect::<Vec<_>>();
    let present = values
        .iter()
        .filter_map(|row| Some((row.key.as_str(), row.value.as_deref()?)))
        .collect::<Vec<_>>();
    if present.len() != values.len() {
        output
            .issues
            .push("Some identified routing shards were unavailable at the Registry pin.".into());
    }
    let ranges =
        subnet_operations::routed_ranges(&present).map_err(|err| source_error(changes.id, err))?;
    output.source_ranges = ranges
        .into_iter()
        .filter(|row| row.subnet == source)
        .map(|row| row.range)
        .collect();
    let migration = output
        .records
        .iter()
        .find(|row| row.key == "canister_migrations")
        .expect("requested for merge");
    if let Some(value) = &migration.value {
        let entries = subnet_operations::migrations(value)
            .map_err(|err| source_error(migration.receipt, err))?;
        output.migration_overlap = Some(
            entries
                .into_iter()
                .filter(|entry| {
                    output
                        .source_ranges
                        .iter()
                        .any(|range| subnet_operations::ranges_overlap(*range, entry.range))
                })
                .collect(),
        );
    } else {
        output
            .issues
            .push("Migration record unavailable. Overlap coverage is unknown.".into());
    }
    Ok(())
}
