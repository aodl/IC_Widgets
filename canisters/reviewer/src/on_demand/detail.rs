//! Paged reads at the preview's version and pure aggregation over the returned evidence.
use std::collections::{BTreeMap, BTreeSet};

use candid::{CandidType, Principal};
use ic_cdk::api::{canister_liquid_cycle_balance, msg_arg_data, performance_counter};
use nexus_domain::{Hash, sha256};
use nexus_ic_sources::projection::{Details, RecordKey};
use nexus_review_engine::{
    ANALYSIS_VERSION, DataCenter, MembershipComparison, Node, Operator, ProposalEvidence, Record,
    RegisteredTopology, RegistryKey, ReviewError, TargetRow, TopologyEvidence, assess_target,
    compare_membership, data_center_key, describe_subnet, listed_subnets,
};
use serde::Deserialize;

use super::{
    LiveError, LiveResponse, NODE_LIMIT, Request, RequestGuard,
    policy::{self, RegistryRole},
    registry::{Resolver, pinned_head},
};
use crate::{Sources, budget::FLOOR, review_records, store};

const PAGE_LIMIT: usize = 24;
pub(super) const COMPARISON_INPUT_BYTES: usize = 256 * 1024;

#[derive(CandidType, Deserialize)]
pub enum DetailKeys {
    Nodes(Vec<Principal>),
    Operators(Vec<Principal>),
    DataCenters(Vec<String>),
}

#[derive(CandidType, Deserialize)]
pub enum DetailRecords {
    Nodes(Vec<Record<Node>>),
    Operators(Vec<Record<Operator>>),
    DataCenters(Vec<Record<DataCenter>>),
}

#[derive(CandidType, Deserialize)]
pub struct DetailComparisonInput {
    pub registry_version: u64,
    pub subnet: Principal,
    pub preview_revision: Hash,
    pub before: Vec<Principal>,
    pub after: Vec<Principal>,
    pub kind: i32,
    pub nodes: BTreeMap<Principal, Record<Node>>,
    pub operators: BTreeMap<Principal, Record<Operator>>,
    pub data_centers: BTreeMap<String, Record<DataCenter>>,
}

#[derive(CandidType, Deserialize)]
pub struct LiveMembershipComparison {
    pub comparison: MembershipComparison,
    /// Hash of the exact Candid comparison input bytes.
    pub input_hash: Hash,
    pub analysis_version: u16,
    pub instructions: u64,
    pub target_rows: Option<Vec<TargetRow>>,
}

#[derive(CandidType, Deserialize)]
pub struct LiveSubnetSnapshot {
    pub subnet: Principal,
    pub membership: Record<nexus_review_engine::Subnet>,
    pub nodes: BTreeMap<Principal, Record<Node>>,
    pub operators: BTreeMap<Principal, Record<Operator>>,
    pub data_centers: BTreeMap<String, Record<DataCenter>>,
    pub registered_topology: Option<RegisteredTopology>,
}

fn registry_source() -> Principal {
    if cfg!(feature = "local-fixtures") {
        store::config().sources.registry
    } else {
        Sources::canonical().registry
    }
}

#[ic_cdk::update]
async fn listed_subnets_on_demand() -> Result<LiveResponse<Vec<Principal>>, String> {
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let outcome = read_listed_subnets(&mut request, registry_source()).await;
    Ok(request.finish(outcome))
}

async fn read_listed_subnets(
    request: &mut Request,
    source: Principal,
) -> Result<Vec<Principal>, LiveError> {
    let version = pinned_head(request, source).await?;
    let mut resolver = Resolver {
        request,
        source,
        version,
        chunks: BTreeMap::new(),
        pinned: true,
    };
    let roster = resolver
        .read(vec![RecordKey::SubnetList], review_records::roster)
        .await?
        .pop()
        .expect("one subnet list");
    let ids = listed_subnets(&roster).map_err(LiveError::InvalidEvidence)?;
    if ids.len() > 512 {
        return Err(LiveError::ResultLimit);
    }
    Ok(ids.into_iter().collect())
}

#[ic_cdk::update]
async fn subnet_snapshot_on_demand(
    subnet: Principal,
) -> Result<LiveResponse<LiveSubnetSnapshot>, String> {
    if subnet == Principal::anonymous() || subnet.as_slice().is_empty() {
        return Err("Select a subnet principal.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let outcome = read_subnet(&mut request, registry_source(), subnet).await;
    Ok(request.finish(outcome))
}

async fn read_subnet(
    request: &mut Request,
    source: Principal,
    subnet: Principal,
) -> Result<LiveSubnetSnapshot, LiveError> {
    let version = pinned_head(request, source).await?;
    let mut resolver = Resolver {
        request,
        source,
        version,
        chunks: BTreeMap::new(),
        pinned: true,
    };
    let membership = resolver
        .read(vec![RecordKey::Subnet(subnet)], review_records::subnet)
        .await?
        .pop()
        .expect("one subnet");
    let subnet_record =
        membership
            .value()
            .ok_or(LiveError::InvalidEvidence(ReviewError::UnavailableRecord(
                RegistryKey::Subnet(subnet),
            )))?;
    let members = &subnet_record.members;
    if members.len() > NODE_LIMIT {
        return Err(LiveError::CallLimit);
    }
    if members.iter().collect::<BTreeSet<_>>().len() != members.len() {
        return Err(LiveError::InvalidEvidence(ReviewError::InvalidTopology));
    }
    let mut graph = RegistryGraph::default();
    graph
        .resolve(&mut resolver, members.iter().copied().collect(), None)
        .await
        .map_err(|error| match error {
            ExecutionError::Source(error) => error,
            ExecutionError::Session(_) => {
                unreachable!("current-subnet graph has no review context")
            }
        })?;
    let topology = describe_subnet(
        &TopologyEvidence {
            nodes: &graph.nodes,
            operators: &graph.operators,
            data_centers: &graph.data_centers,
        },
        members,
        subnet_record.kind,
    );
    Ok(LiveSubnetSnapshot {
        subnet,
        membership,
        registered_topology: Some(topology),
        nodes: graph.nodes,
        operators: graph.operators,
        data_centers: graph.data_centers,
    })
}

#[derive(Default)]
pub(super) struct RegistryGraph {
    pub(super) nodes: BTreeMap<Principal, Record<Node>>,
    pub(super) operators: BTreeMap<Principal, Record<Operator>>,
    pub(super) data_centers: BTreeMap<String, Record<DataCenter>>,
}

pub(super) enum ExecutionError {
    Source(LiveError),
    Session(String),
}

impl From<LiveError> for ExecutionError {
    fn from(error: LiveError) -> Self {
        Self::Source(error)
    }
}

impl From<String> for ExecutionError {
    fn from(error: String) -> Self {
        Self::Session(error)
    }
}

async fn resolve_graph_rows<K: Ord + Clone, T: CandidType>(
    resolver: &mut Resolver<'_>,
    ids: BTreeSet<K>,
    make_key: impl Fn(K) -> RecordKey,
    decode: fn(Details) -> Option<T>,
    next: impl Fn(&T) -> Option<RecordKey>,
    token: Option<Hash>,
) -> Result<BTreeMap<K, Record<T>>, ExecutionError> {
    let keys: Vec<_> = ids.iter().cloned().map(make_key).collect();
    if let Some(token) = token {
        policy::reserve_details(token, &keys)?;
    }
    let rows = resolver.read(keys.clone(), decode).await?;
    if let Some(token) = token {
        policy::verify_context(token)?;
        policy::retain_details(
            token,
            keys.into_iter().zip(
                rows.iter()
                    .map(|row| policy::bind_record(row, row.value().and_then(&next))),
            ),
        );
    }
    Ok(ids.into_iter().zip(rows).collect())
}

impl RegistryGraph {
    pub(super) async fn resolve(
        &mut self,
        resolver: &mut Resolver<'_>,
        members: BTreeSet<Principal>,
        token: Option<Hash>,
    ) -> Result<(), ExecutionError> {
        self.nodes = resolve_graph_rows(
            resolver,
            members,
            RecordKey::Node,
            review_records::node,
            |node| node.operator.map(RecordKey::Operator),
            token,
        )
        .await?;
        self.resolve_locations(resolver, token).await
    }

    pub(super) async fn resolve_locations(
        &mut self,
        resolver: &mut Resolver<'_>,
        token: Option<Hash>,
    ) -> Result<(), ExecutionError> {
        let operators = self
            .nodes
            .values()
            .filter_map(|row| row.value()?.operator)
            .collect();
        self.operators = resolve_graph_rows(
            resolver,
            operators,
            RecordKey::Operator,
            review_records::operator,
            |operator| data_center_key(&operator.data_center).map(RecordKey::DataCenter),
            token,
        )
        .await?;
        let centers = self
            .operators
            .values()
            .filter_map(|row| data_center_key(&row.value()?.data_center))
            .collect();
        self.data_centers = resolve_graph_rows(
            resolver,
            centers,
            RecordKey::DataCenter,
            review_records::data_center,
            |_| None,
            token,
        )
        .await?;
        Ok(())
    }
}

#[derive(CandidType, Deserialize)]
pub struct VerifiedMembershipExecution {
    pub comparison: LiveMembershipComparison,
    pub comparison_input: Vec<u8>,
    pub role: RegistryRole,
    pub final_verification: Result<Vec<ProposalEvidence>, LiveError>,
    pub final_receipt_start: u32,
}

#[ic_cdk::update]
async fn execute_membership_review(
    token: Hash,
    subnet: Principal,
) -> Result<LiveResponse<VerifiedMembershipExecution>, String> {
    let input = policy::execution_input(token, subnet)?;
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    request.version = Some(input.registry_version);
    let outcome = execute_selection(&mut request, token, input).await;
    match outcome {
        Ok(execution) => Ok(request.finish(Ok(execution))),
        Err(ExecutionError::Source(error)) => Ok(request.finish(Err(error))),
        Err(ExecutionError::Session(error)) => Err(error),
    }
}

async fn execute_selection(
    request: &mut Request,
    token: Hash,
    mut input: DetailComparisonInput,
) -> Result<VerifiedMembershipExecution, ExecutionError> {
    let source = if cfg!(feature = "local-fixtures") {
        store::config().sources.registry
    } else {
        Sources::canonical().registry
    };
    let version = input.registry_version;
    let mut graph = RegistryGraph::default();
    graph
        .resolve(
            &mut Resolver {
                request,
                source,
                version,
                chunks: BTreeMap::new(),
                pinned: true,
            },
            input.before.iter().chain(&input.after).copied().collect(),
            Some(token),
        )
        .await?;
    input.nodes = graph.nodes;
    input.operators = graph.operators;
    input.data_centers = graph.data_centers;
    policy::verify_input(token, &input)?;
    // Export exactly the calculation input and hash the same bytes. The client
    // can resolve the source stamps from this response's own receipt namespace.
    let comparison_input = candid::encode_one(&input).expect("comparison input encoding");
    if comparison_input.len() > COMPARISON_INPUT_BYTES {
        return Err(LiveError::SourceBytes.into());
    }
    let digest = sha256(&comparison_input);
    let comparison = calculate_with_digest(input, digest)?;
    let role = policy::observe_role(request, source, version).await;
    let final_receipt_start = request.receipts.len() as u32;
    let final_verification = policy::verify_lifecycle(token, request).await?;
    Ok(VerifiedMembershipExecution {
        comparison,
        comparison_input,
        role,
        final_verification,
        final_receipt_start,
    })
}

fn valid_keys<T: Ord>(keys: &[T]) -> bool {
    (1..=PAGE_LIMIT).contains(&keys.len())
        && keys.iter().collect::<BTreeSet<_>>().len() == keys.len()
}

#[ic_cdk::update]
async fn membership_detail_page(
    version: u64,
    keys: DetailKeys,
) -> Result<LiveResponse<DetailRecords>, String> {
    validate(&keys)?;
    if version == 0 {
        return Err("Select one pinned Registry version.".into());
    }
    let guard = RequestGuard::acquire()?;
    Ok(page(&guard, version, keys, false).await)
}

#[ic_cdk::update]
async fn membership_context_detail_page(
    token: Hash,
    keys: DetailKeys,
) -> Result<LiveResponse<DetailRecords>, String> {
    validate(&keys)?;
    let record_keys: Vec<_> = match &keys {
        DetailKeys::Nodes(ids) => ids.iter().copied().map(RecordKey::Node).collect(),
        DetailKeys::Operators(ids) => ids.iter().copied().map(RecordKey::Operator).collect(),
        DetailKeys::DataCenters(ids) => ids.iter().cloned().map(RecordKey::DataCenter).collect(),
    };
    let (guard, version) = policy::admit_details(token, &record_keys)?;
    let response = page(&guard, version, keys, true).await;
    if let Ok(rows) = &response.outcome {
        let observations: Vec<_> = match rows {
            DetailRecords::Nodes(rows) => rows
                .iter()
                .map(|row| {
                    policy::bind_record(
                        row,
                        row.value()
                            .and_then(|node| node.operator)
                            .map(RecordKey::Operator),
                    )
                })
                .collect(),
            DetailRecords::Operators(rows) => rows
                .iter()
                .map(|row| {
                    policy::bind_record(
                        row,
                        row.value()
                            .and_then(|operator| data_center_key(&operator.data_center))
                            .map(RecordKey::DataCenter),
                    )
                })
                .collect(),
            DetailRecords::DataCenters(rows) => rows
                .iter()
                .map(|row| policy::bind_record(row, None))
                .collect(),
        };
        policy::retain_details(token, record_keys.into_iter().zip(observations));
    }
    Ok(response)
}

fn validate(keys: &DetailKeys) -> Result<(), String> {
    let valid = match &keys {
        DetailKeys::Nodes(ids) | DetailKeys::Operators(ids) => {
            valid_keys(ids) && ids.iter().all(|id| !id.as_slice().is_empty())
        }
        DetailKeys::DataCenters(ids) => {
            valid_keys(ids)
                && ids
                    .iter()
                    .all(|id| id.len() <= 128 && data_center_key(id).as_ref() == Some(id))
        }
    };
    if valid {
        Ok(())
    } else {
        Err("Select 1 to 24 distinct Registry record keys.".into())
    }
}

async fn page(
    guard: &RequestGuard,
    version: u64,
    keys: DetailKeys,
    pinned: bool,
) -> LiveResponse<DetailRecords> {
    let mut request = Request::new(guard.0);
    request.version = Some(version);
    let sources = if cfg!(feature = "local-fixtures") {
        store::config().sources
    } else {
        Sources::canonical()
    };
    let outcome = read(&mut request, sources.registry, version, keys, pinned).await;
    request.finish(outcome)
}

async fn read(
    request: &mut Request,
    source: Principal,
    version: u64,
    keys: DetailKeys,
    pinned: bool,
) -> Result<DetailRecords, LiveError> {
    let mut resolver = Resolver {
        request,
        source,
        version,
        chunks: BTreeMap::new(),
        pinned,
    };
    match keys {
        DetailKeys::Nodes(ids) => resolver
            .read(
                ids.into_iter().map(RecordKey::Node).collect(),
                review_records::node,
            )
            .await
            .map(DetailRecords::Nodes),
        DetailKeys::Operators(ids) => resolver
            .read(
                ids.into_iter().map(RecordKey::Operator).collect(),
                review_records::operator,
            )
            .await
            .map(DetailRecords::Operators),
        DetailKeys::DataCenters(ids) => resolver
            .read(
                ids.into_iter().map(RecordKey::DataCenter).collect(),
                review_records::data_center,
            )
            .await
            .map(DetailRecords::DataCenters),
    }
}

fn comparison_ingress() -> Result<(), String> {
    if msg_arg_data().len() > COMPARISON_INPUT_BYTES {
        return Err("comparison input exceeds 256 KiB".into());
    }
    Ok(())
}

fn version_matches<T>(record: &Record<T>, registry_version: u64) -> bool {
    let stamp = match record {
        Record::Present { stamp, .. } | Record::Deleted(stamp) => Some(stamp),
        Record::Unavailable { stamp, .. } => stamp.as_ref(),
        Record::Missing => None,
    };
    stamp.is_none_or(|stamp| (1..=registry_version).contains(&stamp.mutation_version))
}

/// Replicated calculation over caller-supplied evidence. The scoped preview
/// and source receipts provide the scenario and Registry observations.
#[ic_cdk::update(guard = "comparison_ingress")]
fn compare_membership_details(
    input: DetailComparisonInput,
) -> Result<LiveMembershipComparison, String> {
    let _guard = RequestGuard::acquire()?;
    calculate(input)
}

#[ic_cdk::update(guard = "comparison_ingress")]
fn compare_membership_context(
    input: DetailComparisonInput,
    token: Hash,
) -> Result<LiveMembershipComparison, String> {
    policy::verify_context(token)?;
    let _guard = RequestGuard::acquire()?;
    policy::verify_input(token, &input)?;
    calculate(input)
}

#[ic_cdk::update(guard = "comparison_ingress")]
fn compare_membership_with_policy(
    input: DetailComparisonInput,
    token: Hash,
    policy_digest: Hash,
) -> Result<LiveMembershipComparison, String> {
    policy::verify_context(token)?;
    let _guard = RequestGuard::acquire()?;
    let rule = policy::policy_for(token, policy_digest, &input)?
        .filter(|policy| policy.nns_subnet == Some(input.subnet))
        .and_then(|policy| policy.motion)
        .and_then(|motion| motion.rule);
    let mut result = calculate(input)?;
    if let Some(rule) = rule {
        result.target_rows = Some(assess_target(&rule, &result.comparison));
        result.instructions = performance_counter(0);
    }
    Ok(result)
}

fn calculate(input: DetailComparisonInput) -> Result<LiveMembershipComparison, String> {
    calculate_with_digest(input, sha256(&msg_arg_data()))
}

pub(super) fn calculate_with_digest(
    input: DetailComparisonInput,
    input_hash: Hash,
) -> Result<LiveMembershipComparison, String> {
    if canister_liquid_cycle_balance() < FLOOR {
        return Err("insufficient liquid cycles for comparison".into());
    }
    let DetailComparisonInput {
        registry_version,
        subnet,
        before,
        after,
        kind,
        nodes,
        operators,
        data_centers,
        ..
    } = input;
    if before.len() > NODE_LIMIT
        || after.len() > NODE_LIMIT
        || before.iter().collect::<BTreeSet<_>>().len() != before.len()
        || after.iter().collect::<BTreeSet<_>>().len() != after.len()
        || nodes.len() > 2 * NODE_LIMIT
        || operators.len() > 2 * NODE_LIMIT
        || data_centers.len() > 2 * NODE_LIMIT
    {
        return Err("comparison supports up to 128 distinct members per state".into());
    }
    if registry_version == 0
        || subnet.as_slice().is_empty()
        || nodes
            .values()
            .any(|row| !version_matches(row, registry_version))
        || operators
            .values()
            .any(|row| !version_matches(row, registry_version))
        || data_centers
            .values()
            .any(|row| !version_matches(row, registry_version))
    {
        return Err("comparison evidence is inconsistent with the pinned Registry version".into());
    }
    let evidence = TopologyEvidence {
        nodes: &nodes,
        operators: &operators,
        data_centers: &data_centers,
    };
    let comparison = compare_membership(&evidence, &before, &after, kind);
    Ok(LiveMembershipComparison {
        comparison,
        input_hash,
        analysis_version: ANALYSIS_VERSION,
        instructions: performance_counter(0),
        target_rows: None,
    })
}
