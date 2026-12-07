//! Bounded provider and operator evidence. Governance has its own observation bracket.
use std::collections::{BTreeMap, BTreeSet};

use candid::{CandidType, Principal, encode_args, encode_one};
use nexus_ic_sources::{
    administration::{
        self, AdministrationAction, AdministrationIdentity, NodeProvider, NodeProviders,
    },
    decode_candid,
    governance::ProposalInfo,
    projection::RecordKey,
    registry::{ValueContent, decode_value_for_name, value_request_for_name, wire::registry as pb},
};
use nexus_review_engine::administration::{
    INTERPRETATION, OperatorConfiguration, RewardDestination, RewardEncoding, effective_operator,
    reward_destination,
};
use prost::Message;
use serde::Deserialize;

use super::{
    LiveError, LiveResponse, Request, RequestGuard, activity,
    capture::{self, IncomingCoverage},
    registry::{Resolver, pinned_head},
    source_error,
};
use crate::{Sources, review_records};

#[derive(CandidType, Deserialize)]
pub struct AdministrationSelection {
    proposal: u64,
    predecessor: Option<Principal>,
    operators: Vec<Principal>,
    nodes: Vec<Principal>,
}

#[derive(CandidType, Deserialize)]
struct WireEvidence {
    receipt: u64,
    bytes: Vec<u8>,
}

#[derive(CandidType, Deserialize)]
struct AdministrationProposal {
    source: WireEvidence,
    status: i32,
    executed: u64,
    failed: u64,
    submitted: u64,
    identity: AdministrationIdentity,
    action: AdministrationAction,
    title: Option<String>,
    summary: String,
}

impl AdministrationProposal {
    fn pending(&self) -> bool {
        matches!(self.status, 1 | 3) && self.executed == 0 && self.failed == 0
    }

    fn same_baseline(&self, other: &Self) -> bool {
        self.identity == other.identity
            && self.status == other.status
            && self.executed == other.executed
            && self.failed == other.failed
            && self.submitted == other.submitted
    }
}

#[derive(Clone, PartialEq, Eq, CandidType, Deserialize)]
enum ProviderState {
    Registered(NodeProvider),
    Absent,
}

#[derive(CandidType, Deserialize)]
struct ProviderObservation {
    source: WireEvidence,
    providers: Option<BTreeMap<Principal, ProviderState>>,
}

#[derive(Clone, PartialEq, Eq, CandidType, Deserialize)]
enum OperatorState {
    Registered(OperatorConfiguration),
    Absent,
    Unavailable(String),
}

#[derive(CandidType, Deserialize)]
struct OperatorObservation {
    receipt: u64,
    source: Option<Vec<u8>>,
    state: OperatorState,
}

#[derive(CandidType, Deserialize)]
pub struct AdministrationObservation {
    selection: AdministrationSelection,
    interpretation: String,
    initial: AdministrationProposal,
    final_proposal: Option<AdministrationProposal>,
    initial_providers: Option<ProviderObservation>,
    final_providers: Option<ProviderObservation>,
    original_operators: BTreeMap<Principal, OperatorObservation>,
    final_operators: BTreeMap<Principal, OperatorObservation>,
    final_registry: Option<u64>,
    before_reward: Option<RewardDestination>,
    proposed_reward: Option<RewardDestination>,
    predecessor_reward: Option<RewardDestination>,
    effective_operator: Option<OperatorConfiguration>,
    accepted: bool,
    issues: Vec<String>,
}

#[ic_cdk::update]
async fn observe_administration(
    selection: AdministrationSelection,
) -> Result<LiveResponse<AdministrationObservation>, String> {
    validate_selection(&selection)?;
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let result = observe(&mut request, capture::sources(), selection).await;
    Ok(request.finish(result))
}

async fn proposal(
    request: &mut Request,
    governance: Principal,
    id: u64,
) -> Result<AdministrationProposal, LiveError> {
    let reply = request
        .one(
            governance,
            "get_proposal_info",
            id.to_string(),
            encode_one(id).expect("proposal ID"),
        )
        .await?;
    let bytes = reply.body.map_err(|error| source_error(reply.id, error))?;
    let info: ProposalInfo = decode_candid::<Option<ProposalInfo>>(&bytes)
        .map_err(|err| source_error(reply.id, err))?
        .filter(|info| info.id.is_some_and(|row| row.id == id))
        .ok_or_else(|| source_error(reply.id, "Governance did not return the selected proposal"))?;
    let (identity, action) = administration::instruction(&info)
        .map_err(|error| source_error(reply.id, error))?
        .ok_or_else(|| source_error(reply.id, "This proposal does not register or remove a provider or update an existing operator (function 16)"))?;
    let text = info.proposal.expect("decoded administration action");
    Ok(AdministrationProposal {
        source: WireEvidence {
            receipt: reply.id,
            bytes,
        },
        status: info.status,
        executed: info.executed_timestamp_seconds,
        failed: info.failed_timestamp_seconds.unwrap_or(0),
        submitted: info.proposal_timestamp_seconds,
        identity,
        action,
        title: text.title,
        summary: text.summary,
    })
}

fn project_providers(
    bytes: &[u8],
    scope: &BTreeSet<Principal>,
) -> Option<BTreeMap<Principal, ProviderState>> {
    let mut seen = BTreeSet::new();
    let mut providers = scope
        .iter()
        .map(|id| (*id, ProviderState::Absent))
        .collect::<BTreeMap<_, _>>();
    for record in decode_candid::<NodeProviders>(bytes).ok()?.node_providers {
        let id = record.id?;
        if !seen.insert(id) {
            return None;
        }
        if scope.contains(&id) {
            providers.insert(id, ProviderState::Registered(record));
        }
    }
    Some(providers)
}

async fn providers(
    request: &mut Request,
    governance: Principal,
    scope: &BTreeSet<Principal>,
) -> Result<ProviderObservation, LiveError> {
    let reply = request
        .one(
            governance,
            "list_node_providers",
            "Governance provider register".into(),
            encode_args(()).expect("empty Candid arguments"),
        )
        .await?;
    let bytes = reply.body.map_err(|error| source_error(reply.id, error))?;
    Ok(ProviderObservation {
        providers: project_providers(&bytes, scope),
        source: WireEvidence {
            receipt: reply.id,
            bytes,
        },
    })
}

fn operator_state(
    body: &[u8],
    key: &str,
    id: Principal,
    pin: u64,
) -> Result<OperatorState, String> {
    let Some(value) = decode_value_for_name(body, key, pin)? else {
        return Ok(OperatorState::Absent);
    };
    let ValueContent::Inline(bytes) = value.content else {
        return Err("Chunked operator records are outside this reviewer’s scope".into());
    };
    let record = pb::node_operator::v1::NodeOperatorRecord::decode(bytes.as_slice())
        .map_err(|err| err.to_string())?;
    if record.node_operator_principal_id != id.as_slice()
        || record.node_provider_principal_id.is_empty()
    {
        return Err("Operator key or embedded principal did not validate".into());
    }
    Ok(OperatorState::Registered(OperatorConfiguration {
        operator: id,
        provider: Principal::try_from_slice(&record.node_provider_principal_id)
            .map_err(|err| err.to_string())?,
        dc_id: record.dc_id,
        node_allowance: record.node_allowance,
        rewardable_nodes: record.rewardable_nodes.into_iter().collect(),
        max_rewardable_nodes: record.max_rewardable_nodes.into_iter().collect(),
        ipv6: record.ipv6,
    }))
}

async fn operators(
    request: &mut Request,
    registry: Principal,
    pin: u64,
    ids: &BTreeSet<Principal>,
) -> Result<BTreeMap<Principal, OperatorObservation>, LiveError> {
    let keys: Vec<_> = ids
        .iter()
        .map(|id| (*id, RecordKey::Operator(*id).name()))
        .collect();
    let replies = request
        .read(
            registry,
            "get_value",
            keys.iter()
                .map(|(_, key)| (key.clone(), value_request_for_name(key, pin)))
                .collect(),
        )
        .await?;
    Ok(keys
        .into_iter()
        .zip(replies)
        .map(|((id, key), reply)| {
            let state = reply
                .body
                .as_ref()
                .map_err(Clone::clone)
                .and_then(|bytes| operator_state(bytes, &key, id, pin))
                .unwrap_or_else(|reason| OperatorState::Unavailable(super::bounded_reason(reason)));
            (
                id,
                OperatorObservation {
                    receipt: reply.id,
                    source: reply.body.ok(),
                    state,
                },
            )
        })
        .collect())
}

fn remember<T>(outcome: Result<T, LiveError>, issues: &mut Vec<String>, reason: &str) -> Option<T> {
    match outcome {
        Ok(value) => Some(value),
        Err(_) => {
            issues.push(reason.into());
            None
        }
    }
}

async fn observe(
    request: &mut Request,
    sources: Sources,
    selection: AdministrationSelection,
) -> Result<AdministrationObservation, LiveError> {
    let initial = proposal(request, sources.governance, selection.proposal).await?;
    let mut row = AdministrationObservation {
        selection,
        interpretation: INTERPRETATION.into(),
        initial,
        final_proposal: None,
        initial_providers: None,
        final_providers: None,
        original_operators: BTreeMap::new(),
        final_operators: BTreeMap::new(),
        final_registry: None,
        before_reward: None,
        proposed_reward: None,
        predecessor_reward: None,
        effective_operator: None,
        accepted: false,
        issues: vec![],
    };
    if !row.initial.pending() {
        row.issues.push("The proposal is terminal. This observation cannot establish a historical before-state.".into());
        return Ok(row);
    }
    let mut scope: BTreeSet<_> = row.selection.predecessor.into_iter().collect();
    let mut operator_ids: BTreeSet<_> = row.selection.operators.iter().copied().collect();
    match &row.initial.action {
        AdministrationAction::AddProvider { provider, .. }
        | AdministrationAction::RemoveProvider { provider, .. } => {
            scope.insert(*provider);
        }
        AdministrationAction::UpdateOperator(update) => {
            operator_ids.extend(update.node_operator_id);
            scope.extend(update.node_provider_id);
        }
    }
    let Some(pin) = remember(
        pinned_head(request, sources.registry).await,
        &mut row.issues,
        "A Registry pin could not be established. Earlier proposal evidence was retained.",
    ) else {
        return Ok(row);
    };
    row.original_operators = remember(
        operators(request, sources.registry, pin, &operator_ids).await,
        &mut row.issues,
        "One or more selected operator records could not be read.",
    )
    .unwrap_or_default();
    for record in row.original_operators.values() {
        if let OperatorState::Registered(configuration) = &record.state {
            scope.insert(configuration.provider);
        }
    }
    row.initial_providers = remember(
        providers(request, sources.governance, &scope).await,
        &mut row.issues,
        "The Governance provider register was unavailable.",
    );
    let initial_issues = row.issues.len();
    assess_baseline(&mut row);
    let usable = initial_issues == 0 && row.issues.is_empty();
    row.final_registry = remember(
        pinned_head(request, sources.registry).await,
        &mut row.issues,
        "The Registry could not be rechecked.",
    );
    request.version = Some(pin);
    let mut same_operators = row.original_operators.len() == operator_ids.len()
        && row
            .original_operators
            .values()
            .all(|row| !matches!(row.state, OperatorState::Unavailable(_)));
    if let Some(final_pin) = row.final_registry.filter(|latest| *latest != pin) {
        row.final_operators = remember(
            operators(request, sources.registry, final_pin, &operator_ids).await,
            &mut row.issues,
            "The selected operator records could not be rechecked.",
        )
        .unwrap_or_default();
        same_operators &= final_pin >= pin
            && row.final_operators.len() == operator_ids.len()
            && row.original_operators.iter().all(|(id, first)| {
                row.final_operators.get(id).is_some_and(|last| {
                    // Field equality alone could mask a changed wire record.
                    let key = RecordKey::Operator(*id).name();
                    let original = first
                        .source
                        .as_deref()
                        .and_then(|bytes| decode_value_for_name(bytes, &key, pin).ok());
                    let latest = last
                        .source
                        .as_deref()
                        .and_then(|bytes| decode_value_for_name(bytes, &key, final_pin).ok());
                    first.state == last.state && original.is_some() && original == latest
                })
            });
    }
    if !same_operators {
        row.issues.push(
            "The selected operator evidence is unavailable or changed while capturing.".into(),
        );
    }
    row.final_providers = remember(
        providers(request, sources.governance, &scope).await,
        &mut row.issues,
        "The Governance provider register could not be rechecked.",
    );
    let same_providers = row
        .initial_providers
        .as_ref()
        .and_then(|row| row.providers.as_ref())
        .zip(
            row.final_providers
                .as_ref()
                .and_then(|row| row.providers.as_ref()),
        )
        .is_some_and(|(a, b)| a == b);
    if !same_providers {
        row.issues.push("The relevant provider entries changed or could not be compared across the Governance observations.".into());
    }
    row.final_proposal = remember(
        proposal(request, sources.governance, row.selection.proposal).await,
        &mut row.issues,
        "The proposal instruction and lifecycle could not be rechecked.",
    );
    let same_proposal = row
        .final_proposal
        .as_ref()
        .is_some_and(|after| row.initial.same_baseline(after) && after.pending());
    if !same_proposal {
        row.issues.push("The instruction or lifecycle could not be confirmed. The first observation was retained.".into());
    }
    row.accepted =
        usable && same_proposal && same_providers && same_operators && row.final_registry.is_some();
    Ok(row)
}

fn assess_baseline(row: &mut AdministrationObservation) {
    let Some(providers) = row
        .initial_providers
        .as_ref()
        .and_then(|row| row.providers.as_ref())
    else {
        row.issues.push("Provider registration is unknown because the Governance response was unavailable or malformed.".into());
        return;
    };
    let reward = |id| match providers.get(&id) {
        Some(ProviderState::Registered(provider)) => Some(reward_destination(
            id,
            provider
                .reward_account
                .as_ref()
                .map(|account| account.hash.as_slice()),
        )),
        _ => None,
    };
    row.predecessor_reward = row.selection.predecessor.and_then(reward);
    match &row.initial.action {
        AdministrationAction::AddProvider {
            provider,
            reward_account,
        } => {
            row.before_reward = reward(*provider);
            if row.before_reward.is_some() {
                row.issues
                    .push("The target provider is already registered.".into());
            }
            let destination = reward_destination(*provider, reward_account.as_deref());
            if matches!(
                destination.encoding,
                RewardEncoding::HistoricalHash | RewardEncoding::Invalid
            ) {
                row.issues.push("Registration requires a valid 32-byte checksummed account when the field is supplied.".into());
            }
            row.proposed_reward = Some(destination);
        }
        AdministrationAction::RemoveProvider { provider, .. } => {
            row.before_reward = reward(*provider);
            if row.before_reward.is_none() {
                row.issues
                    .push("The target provider is absent from the Governance register.".into());
            }
        }
        AdministrationAction::UpdateOperator(update) => {
            match update
                .node_operator_id
                .and_then(|id| row.original_operators.get(&id))
                .map(|record| &record.state)
            {
                Some(OperatorState::Registered(before)) => match effective_operator(before, update)
                {
                    Ok(after) => row.effective_operator = Some(after),
                    Err(reason) => row.issues.push(reason.into()),
                },
                Some(OperatorState::Absent) => row
                    .issues
                    .push("The target operator is absent at the Registry pin.".into()),
                _ => row
                    .issues
                    .push("The target operator record is unavailable at the Registry pin.".into()),
            }
        }
    }
}

fn validate_selection(selection: &AdministrationSelection) -> Result<(), String> {
    if selection.proposal == 0
        || selection.operators.len() > 8
        || selection.nodes.len() > 12
        || selection.operators.iter().collect::<BTreeSet<_>>().len() != selection.operators.len()
        || selection.nodes.iter().collect::<BTreeSet<_>>().len() != selection.nodes.len()
    {
        return Err(
            "Choose a proposal and at most eight distinct operators and twelve distinct nodes."
                .into(),
        );
    }
    Ok(())
}

#[derive(CandidType, Deserialize)]
pub struct AdministrationBinding {
    selection: AdministrationSelection,
    identity: AdministrationIdentity,
    registry: u64,
}

#[derive(CandidType, Deserialize)]
struct RelatedAdministrationProposal {
    proposal: u64,
    observed_at: u64,
    status: i32,
    title: Option<String>,
    textual: BTreeSet<Principal>,
    providers: BTreeSet<Principal>,
    operators: BTreeSet<Principal>,
    linked_nodes: BTreeSet<Principal>,
}

#[derive(CandidType, Deserialize)]
pub struct AdministrationRelationships {
    binding: AdministrationBinding,
    lifecycle: AdministrationProposal,
    observed_nodes: BTreeMap<Principal, Option<Principal>>,
    assignments: Option<IncomingCoverage>,
    proposals: Vec<RelatedAdministrationProposal>,
    scan_pages: u32,
    pagination_complete: bool,
    textual_checked: u32,
    text_incomplete: u32,
    executable_unchecked: u32,
    issues: Vec<String>,
}

#[ic_cdk::update]
async fn check_administration_relationships(
    binding: AdministrationBinding,
) -> Result<LiveResponse<AdministrationRelationships>, String> {
    validate_selection(&binding.selection)?;
    if binding.registry == 0 {
        return Err("A captured Registry pin is required.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let result = relationships(&mut request, capture::sources(), binding).await;
    Ok(request.finish(result))
}

async fn relationships(
    request: &mut Request,
    sources: Sources,
    binding: AdministrationBinding,
) -> Result<AdministrationRelationships, LiveError> {
    let latest = pinned_head(request, sources.registry).await?;
    if binding.registry > latest {
        return Err(source_error(
            1,
            "The requested Registry pin is beyond the observed head",
        ));
    }
    request.version = Some(binding.registry);
    let current = proposal(request, sources.governance, binding.selection.proposal).await?;
    if current.identity != binding.identity {
        return Err(source_error(
            current.source.receipt,
            "The instruction changed. Open a new review for the changed proposal",
        ));
    }
    let mut providers: BTreeSet<_> = binding.selection.predecessor.into_iter().collect();
    let mut operators: BTreeSet<_> = binding.selection.operators.iter().copied().collect();
    let (provider, operator) = action_targets(&current.action);
    providers.extend(provider);
    operators.extend(operator);
    let selected_nodes: BTreeSet<_> = binding.selection.nodes.iter().copied().collect();
    let mut observed_nodes = BTreeMap::new();
    let mut issues = vec![];
    let mut resolver = Resolver {
        request,
        source: sources.registry,
        version: binding.registry,
        pinned: true,
        chunks: BTreeMap::new(),
    };
    let mut assignments = None;
    if !selected_nodes.is_empty() {
        if let Some(nodes) = remember(
            resolver
                .read(
                    selected_nodes
                        .iter()
                        .copied()
                        .map(RecordKey::Node)
                        .collect(),
                    review_records::node,
                )
                .await,
            &mut issues,
            "The selected Registry node records could not be checked.",
        ) {
            for (id, row) in selected_nodes.iter().zip(nodes) {
                if matches!(row, nexus_review_engine::Record::Unavailable { .. }) {
                    issues.push(format!("The selected node {id} could not be decoded."));
                    continue;
                }
                observed_nodes.insert(*id, row.value().and_then(|node| node.operator));
            }
        }
        // No target subnet is implied by an administration proposal.
        assignments = remember(
            capture::verify_assignments(
                &mut resolver,
                selected_nodes.clone(),
                Principal::anonymous(),
            )
            .await,
            &mut issues,
            "Consensus and Boundary assignment checks did not complete.",
        );
    }
    let text_targets = providers
        .iter()
        .chain(&operators)
        .chain(&selected_nodes)
        .map(|id| (id.to_text(), *id))
        .collect::<BTreeMap<_, _>>();
    let (scan, _) = activity::discover(request, sources.governance, false).await;
    issues.extend(scan.issues);
    let mut matches = Vec::new();
    let mut textual_checked = 0;
    let mut text_incomplete = 0;
    let mut executable_unchecked = 0;
    // Full proposals restore function payloads omitted by the bounded list and any truncated context.
    let pending: Vec<_> = scan
        .rows
        .into_iter()
        .filter(|(id, (info, _))| {
            *id != binding.selection.proposal && activity::lifecycle(info).is_some()
        })
        .collect();
    let hydrate: Vec<_> = pending
        .iter()
        .take(activity::HYDRATION_LIMIT)
        .map(|(id, _)| (id.to_string(), encode_one(*id).expect("proposal ID")))
        .collect();
    let mut complete = BTreeMap::new();
    if let Some(replies) = remember(
        request
            .read(sources.governance, "get_proposal_info", hydrate)
            .await,
        &mut issues,
        "The bounded scan could not retrieve full proposal records.",
    ) {
        for ((id, _), reply) in pending.iter().zip(replies) {
            if let Ok(bytes) = reply.body
                && let Ok(Some(info)) = decode_candid::<Option<ProposalInfo>>(&bytes)
                && info.id.is_some_and(|row| row.id == *id)
            {
                complete.insert(*id, (info, reply.observed_at));
            }
        }
    }
    for (id, listed) in pending {
        let full = complete.remove(&id);
        let hydrated = full.is_some();
        let (info, observed_at) = full.unwrap_or(listed);
        if activity::lifecycle(&info).is_none() {
            continue;
        }
        if hydrated && info.proposal.is_some() {
            textual_checked += 1;
        } else {
            text_incomplete += 1;
        }
        let mut finding = RelatedAdministrationProposal {
            proposal: id,
            observed_at,
            status: info.status,
            title: None,
            textual: BTreeSet::new(),
            providers: BTreeSet::new(),
            operators: BTreeSet::new(),
            linked_nodes: BTreeSet::new(),
        };
        if let Some(text) = &info.proposal {
            for field in text.title.iter().chain(std::iter::once(&text.summary)) {
                finding.textual.extend(
                    field
                        .split(|c: char| !c.is_ascii_alphanumeric() && c != '-')
                        .filter_map(|token| text_targets.get(token))
                        .copied(),
                );
            }
            finding.title = text.title.clone();
        }
        match administration::instruction(&info) {
            Ok(Some((_, action))) => {
                let (provider, operator) = action_targets(&action);
                finding
                    .providers
                    .extend(provider.filter(|id| providers.contains(id)));
                finding
                    .operators
                    .extend(operator.filter(|id| operators.contains(id)));
                if let Some(operator) = operator {
                    finding.linked_nodes.extend(
                        observed_nodes.iter().filter_map(|(node, owner)| {
                            (*owner == Some(operator)).then_some(*node)
                        }),
                    );
                }
            }
            _ => executable_unchecked += 1,
        }
        if !finding.textual.is_empty()
            || !finding.providers.is_empty()
            || !finding.operators.is_empty()
            || !finding.linked_nodes.is_empty()
        {
            matches.push(finding);
        }
    }
    let lifecycle = proposal(request, sources.governance, binding.selection.proposal).await?;
    if lifecycle.identity != binding.identity {
        return Err(source_error(
            lifecycle.source.receipt,
            "The proposal instruction changed during the relationship scan",
        ));
    }
    Ok(AdministrationRelationships {
        binding,
        lifecycle,
        observed_nodes,
        assignments,
        proposals: matches,
        scan_pages: scan.pages,
        pagination_complete: scan.complete,
        textual_checked,
        text_incomplete,
        executable_unchecked,
        issues,
    })
}

fn action_targets(action: &AdministrationAction) -> (Option<Principal>, Option<Principal>) {
    match action {
        AdministrationAction::AddProvider { provider, .. }
        | AdministrationAction::RemoveProvider { provider, .. } => (Some(*provider), None),
        AdministrationAction::UpdateOperator(update) => {
            (update.node_provider_id, update.node_operator_id)
        }
    }
}
