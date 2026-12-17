//! Bounded provider and operator evidence. Governance has its own observation bracket.
use std::collections::{BTreeMap, BTreeSet};

use candid::{CandidType, Principal, encode_args, encode_one};
use futures_util::FutureExt;
use nexus_domain::{Hash, sha256};
use nexus_ic_sources::{
    administration::{
        self, AdministrationAction, AdministrationIdentity, NodeProvider, NodeProviders,
    },
    decode_candid,
    governance::ProposalInfo,
    projection::{RecordKey, decode_record},
    registry::{
        ValueContent, decode_value_for_name, head, transport::RegistryGetLatestVersionResponse,
        value_request_for_name,
    },
};
use nexus_review_engine::administration::{
    INTERPRETATION, OperatorConfiguration, RewardDestination, RewardEncoding, effective_operator,
    reward_destination,
};
use prost::Message;
use serde::Deserialize;

use super::{
    CALL_LIMIT, LiveError, LiveReceipt, LiveResponse, RESULT_BYTES, Reply, Request, RequestGuard,
    activity,
    capture::{self, IncomingCoverage},
    operator_evidence::{NodeObservation, OperatorState, node_state, operator_state},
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

#[derive(Clone, CandidType, Deserialize)]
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

#[derive(CandidType, Deserialize)]
struct OperatorObservation {
    receipt: u64,
    source: Option<Vec<u8>>,
    state: OperatorState,
}

#[derive(CandidType, Deserialize)]
struct OperatorNodeEvidence {
    node: Principal,
    receipt: u64,
    source: Option<Vec<u8>>,
    state: NodeObservation,
}

async fn operator_node_evidence(
    reads: &mut AdministrationReads<'_>,
    registry: Principal,
    pin: u64,
    selected: &[Principal],
) -> Result<Vec<OperatorNodeEvidence>, LiveError> {
    let keys: Vec<_> = selected.iter().map(|id| RecordKey::Node(*id)).collect();
    let replies = reads
        .read(
            registry,
            "get_value",
            keys.iter()
                .map(|key| {
                    let name = key.name();
                    let argument = value_request_for_name(&name, pin);
                    (name, argument)
                })
                .collect(),
        )
        .await?;
    Ok(selected
        .iter()
        .zip(keys)
        .zip(replies)
        .map(|((&node, key), reply)| {
            let state = reply
                .body
                .as_ref()
                .ok()
                .and_then(|body| node_state(body, &key, pin))
                .unwrap_or(NodeObservation::Unavailable);
            OperatorNodeEvidence {
                node,
                receipt: reply.id,
                source: reply.body.ok(),
                state,
            }
        })
        .collect())
}

#[derive(CandidType, Deserialize)]
struct DataCenterObservation {
    receipt: u64,
    source: Option<Vec<u8>>,
    state: DataCenterState,
}

#[derive(CandidType, Deserialize)]
enum DataCenterState {
    Present,
    Absent,
    Unavailable,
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
    registry_heads: Option<Vec<WireEvidence>>,
    proposed_data_center: Option<DataCenterObservation>,
    before_reward: Option<RewardDestination>,
    proposed_reward: Option<RewardDestination>,
    predecessor_reward: Option<RewardDestination>,
    effective_operator: Option<OperatorConfiguration>,
    operator_nodes: Option<Vec<OperatorNodeEvidence>>,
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
    let result = observe(
        &mut AdministrationReads::Live(&mut request, 0),
        capture::sources(),
        selection,
    )
    .await;
    Ok(request.finish(result))
}

#[cfg(feature = "prepared-results")]
pub(super) async fn prepare(
    request: &mut Request,
    sources: Sources,
    proposal: u64,
    identity: AdministrationIdentity,
) -> Result<AdministrationObservation, LiveError> {
    let preceding = request.receipts.len() as u64;
    if request.prepared_pin.is_some() {
        return Err(source_error(
            preceding,
            "The unversioned Governance provider register cannot complete an earlier Administration capture.",
        ));
    }
    let row = observe(
        &mut AdministrationReads::Live(request, preceding),
        sources,
        AdministrationSelection {
            proposal,
            predecessor: None,
            operators: vec![],
            nodes: vec![],
        },
    )
    .await?;
    if row.initial.status != 1 || row.initial.identity != identity {
        return Err(LiveError::InvalidEvidence(
            super::ReviewError::InvalidCapture(proposal),
        ));
    }
    Ok(row)
}

#[cfg(feature = "prepared-results")]
impl AdministrationObservation {
    pub(super) fn accepted(&self) -> bool {
        self.accepted
    }
}

// Only this capture can replay its own bounded source calls. The ordinary
// observation and portable validation use the same projection and adjudication.
enum AdministrationReads<'a> {
    Live(&'a mut Request, u64),
    Portable {
        receipts: &'a [LiveReceipt],
        offset: usize,
        bodies: BTreeMap<u64, Vec<u8>>,
        inconsistent: bool,
        pin: Option<u64>,
    },
}

impl AdministrationReads<'_> {
    fn set_pin(&mut self, version: u64) {
        match self {
            Self::Live(request, _) => request.version = Some(version),
            Self::Portable { pin, .. } => *pin = Some(version),
        }
    }

    async fn one(
        &mut self,
        source: Principal,
        method: &'static str,
        item: String,
        args: Vec<u8>,
    ) -> Result<Reply, LiveError> {
        self.read(source, method, vec![(item, args)])
            .await?
            .pop()
            .ok_or(LiveError::CallLimit)
    }

    async fn read(
        &mut self,
        source: Principal,
        method: &'static str,
        calls: Vec<(String, Vec<u8>)>,
    ) -> Result<Vec<Reply>, LiveError> {
        let Self::Portable {
            receipts,
            offset,
            bodies,
            inconsistent,
            ..
        } = self
        else {
            let Self::Live(request, preceding) = self else {
                unreachable!()
            };
            let mut replies = request.read(source, method, calls).await?;
            for reply in &mut replies {
                reply.id -= *preceding;
            }
            return Ok(replies);
        };
        let mut replies = Vec::with_capacity(calls.len());
        for (item, arguments) in calls {
            let Some(receipt) = receipts.get(*offset).filter(|row| row.method == method) else {
                // An interrupted capture may have no receipt for an attempted stage.
                return Err(LiveError::CallLimit);
            };
            *offset += 1;
            let body = bodies.remove(&receipt.id);
            let matches = receipt.source == source
                && receipt.item == item
                && receipt.argument_hash == sha256(&arguments)
                && match (&body, &receipt.reject) {
                    (Some(bytes), None) => {
                        receipt.reply_bytes == bytes.len() as u64
                            && receipt.reply_hash == Some(sha256(bytes))
                    }
                    (None, Some(_)) => receipt.reply_bytes == 0 && receipt.reply_hash.is_none(),
                    _ => false,
                };
            if !matches {
                *inconsistent = true;
                return Err(source_error(
                    receipt.id,
                    "Portable source receipt does not match the selected record",
                ));
            }
            replies.push(Reply {
                id: receipt.id,
                body: body.ok_or_else(|| receipt.reject.clone().expect("checked reject")),
                observed_at: receipt.observed_at,
                hash: receipt.reply_hash,
            });
        }
        Ok(replies)
    }
}

async fn administration_head(
    reads: &mut AdministrationReads<'_>,
    registry: Principal,
) -> Result<(u64, WireEvidence), LiveError> {
    let reply = reads
        .one(
            registry,
            "get_latest_version",
            "Registry head".into(),
            vec![],
        )
        .await?;
    let bytes = reply
        .body
        .map_err(|reason| source_error(reply.id, reason))?;
    let version = head(&bytes).map_err(|reason| source_error(reply.id, reason))?;
    if version == 0 {
        return Err(source_error(reply.id, "invalid Registry head"));
    }
    Ok((
        version,
        WireEvidence {
            receipt: reply.id,
            bytes,
        },
    ))
}

/// Checks internal consistency against the supplied source bytes. No source is called.
#[ic_cdk::query]
fn validate_administration_observation(wire: Vec<u8>) -> Result<Hash, String> {
    if wire.len() > RESULT_BYTES + 512 * 1024 {
        return Err("Portable administration evidence exceeds the validation limit.".into());
    }
    let response =
        decode_candid::<Result<LiveResponse<AdministrationObservation>, String>>(&wire)??;
    validate_portable(response, capture::sources())?;
    Ok(sha256(&wire))
}

fn validate_portable(
    response: LiveResponse<AdministrationObservation>,
    sources: Sources,
) -> Result<(), String> {
    let row = response
        .outcome
        .map_err(|_| "No retained administration observation")?;
    validate_selection(&row.selection)?;
    if response.receipts.len() > CALL_LIMIT
        || response.receipts.iter().enumerate().any(|(index, row)| {
            row.id != index as u64 + 1
                || row.reused == Some(true)
                || !(response.usage.started_at..=response.usage.finished_at)
                    .contains(&row.observed_at)
        })
    {
        return Err("Invalid administration receipt sequence or capture window.".into());
    }
    let mut bodies = BTreeMap::new();
    let mut insert = |id, bytes: &[u8]| {
        if bodies.insert(id, bytes.to_vec()).is_some() {
            Err("A source reply was reused for different evidence.")
        } else {
            Ok(())
        }
    };
    for wire in std::iter::once(&row.initial.source)
        .chain(row.final_proposal.iter().map(|p| &p.source))
        .chain(
            row.initial_providers
                .iter()
                .chain(&row.final_providers)
                .map(|p| &p.source),
        )
        .chain(row.registry_heads.iter().flatten())
    {
        insert(wire.receipt, &wire.bytes)?;
    }
    for item in row
        .original_operators
        .values()
        .chain(row.final_operators.values())
    {
        if let Some(bytes) = &item.source {
            insert(item.receipt, bytes)?;
        }
    }
    if let Some(center) = &row.proposed_data_center
        && let Some(bytes) = &center.source
    {
        insert(center.receipt, bytes)?;
    }
    for item in row.operator_nodes.iter().flatten() {
        if let Some(bytes) = &item.source {
            insert(item.receipt, bytes)?;
        }
    }
    // Early cases retained the hash of the Registry head response. Recover the
    // canonical protobuf representation only when it agrees with that receipt.
    if row.registry_heads.is_none() {
        let versions = [response.registry_version, row.final_registry];
        for (receipt, version) in response
            .receipts
            .iter()
            .filter(|r| r.method == "get_latest_version")
            .zip(versions)
        {
            if let Some(version) = version.filter(|_| receipt.reject.is_none()) {
                insert(
                    receipt.id,
                    &RegistryGetLatestVersionResponse { version }.encode_to_vec(),
                )?;
            }
        }
    }
    let selection = AdministrationSelection {
        proposal: row.selection.proposal,
        predecessor: row.selection.predecessor,
        operators: row.selection.operators.clone(),
        nodes: row.selection.nodes.clone(),
    };
    let mut reader = AdministrationReads::Portable {
        receipts: &response.receipts,
        offset: 0,
        bodies,
        inconsistent: false,
        pin: None,
    };
    let mut expected = observe(&mut reader, sources, selection)
        .now_or_never()
        .ok_or("Portable validation attempted a source call")?
        .map_err(|_| "The retained proposal could not be decoded")?;
    if !matches!(reader, AdministrationReads::Portable { offset, ref bodies, inconsistent: false, pin, .. }
        if offset == response.receipts.len() && bodies.is_empty() && pin == response.registry_version)
    {
        return Err(
            "Portable source evidence does not match the receipt sequence or Registry pin.".into(),
        );
    }
    if row.registry_heads.is_none() {
        expected.registry_heads = None;
    }
    if encode_one(&expected).map_err(|e| e.to_string())?
        != encode_one(&row).map_err(|e| e.to_string())?
    {
        return Err("The interpreted administration observation does not agree with the retained source replies.".into());
    }
    Ok(())
}

async fn proposal(
    request: &mut AdministrationReads<'_>,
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
        .ok_or_else(|| source_error(reply.id, "This proposal does not register or remove a provider or change Registry operators (functions 16 and 23)"))?;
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
    request: &mut AdministrationReads<'_>,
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

async fn operators(
    request: &mut AdministrationReads<'_>,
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
    request: &mut AdministrationReads<'_>,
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
        registry_heads: Some(Vec::new()),
        proposed_data_center: None,
        before_reward: None,
        proposed_reward: None,
        predecessor_reward: None,
        effective_operator: None,
        operator_nodes: None,
        accepted: false,
        issues: vec![],
    };
    if !row.initial.pending() {
        row.issues.push("The proposal is terminal. This observation cannot establish a historical before-state.".into());
        return Ok(row);
    }
    let operator_removal = matches!(
        row.initial.action,
        AdministrationAction::RemoveNodeOperators { .. }
    );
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
        AdministrationAction::RemoveNodeOperators { operators, .. } => {
            operator_ids.extend(operators.iter().copied());
        }
    }
    let Some((pin, original_head)) = remember(
        administration_head(request, sources.registry).await,
        &mut row.issues,
        "A Registry pin could not be established. Earlier proposal evidence was retained.",
    ) else {
        return Ok(row);
    };
    request.set_pin(pin);
    row.registry_heads
        .as_mut()
        .expect("capture records the heads")
        .push(original_head);
    row.original_operators = remember(
        operators(request, sources.registry, pin, &operator_ids).await,
        &mut row.issues,
        "One or more selected operator records could not be read.",
    )
    .unwrap_or_default();
    if operator_removal {
        row.operator_nodes = remember(
            operator_node_evidence(request, sources.registry, pin, &row.selection.nodes).await,
            &mut row.issues,
            "Selected NodeRecord evidence could not be checked at the Registry pin.",
        );
    } else {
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
        assess_baseline(&mut row);
    }
    let initial_issues = row.issues.len();
    let usable = initial_issues == 0 && row.issues.is_empty();
    if let Some((version, final_head)) = remember(
        administration_head(request, sources.registry).await,
        &mut row.issues,
        "The Registry could not be rechecked.",
    ) {
        row.final_registry = Some(version);
        row.registry_heads
            .as_mut()
            .expect("capture records the heads")
            .push(final_head);
    }
    let mut same_operators = row.original_operators.len() == operator_ids.len()
        && (operator_removal
            || row
                .original_operators
                .values()
                .all(|row| !matches!(row.state, OperatorState::Unavailable(_))));
    if let Some(final_pin) = row
        .final_registry
        .filter(|latest| !operator_removal && *latest != pin)
    {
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
    let same_providers = if operator_removal {
        true
    } else {
        row.final_providers = remember(
            providers(request, sources.governance, &scope).await,
            &mut row.issues,
            "The Governance provider register could not be rechecked.",
        );
        let same = row
            .initial_providers
            .as_ref()
            .and_then(|row| row.providers.as_ref())
            .zip(
                row.final_providers
                    .as_ref()
                    .and_then(|row| row.providers.as_ref()),
            )
            .is_some_and(|(a, b)| a == b);
        if !same {
            row.issues.push("The relevant provider entries changed or could not be compared across the Governance observations.".into());
        }
        same
    };
    row.final_proposal = remember(
        proposal(request, sources.governance, row.selection.proposal).await,
        &mut row.issues,
        "The proposal instruction and lifecycle could not be rechecked.",
    );
    let same_proposal = row
        .final_proposal
        .as_ref()
        .is_some_and(|after| row.initial.same_baseline(after) && after.pending());
    if let AdministrationAction::UpdateOperator(update) = &row.initial.action
        && let Some(id) = update.dc_id.as_ref().filter(|id| id.len() <= 128)
        && let Some(OperatorState::Registered(before)) = update
            .node_operator_id
            .and_then(|key| row.original_operators.get(&key))
            .map(|item| &item.state)
        && before.dc_id != *id
    {
        row.proposed_data_center = data_center(request, sources.registry, pin, id).await.ok();
    }
    if !same_proposal {
        row.issues.push("The instruction or lifecycle could not be confirmed. The first observation was retained.".into());
    }
    row.accepted = usable
        && same_proposal
        && same_providers
        && same_operators
        && row.final_registry.is_some_and(|latest| latest >= pin);
    Ok(row)
}

async fn data_center(
    reads: &mut AdministrationReads<'_>,
    registry: Principal,
    pin: u64,
    id: &str,
) -> Result<DataCenterObservation, LiveError> {
    let key = RecordKey::DataCenter(id.to_owned());
    let name = key.name();
    let reply = reads
        .one(
            registry,
            "get_value",
            name.clone(),
            value_request_for_name(&name, pin),
        )
        .await?;
    let state = match reply
        .body
        .as_ref()
        .ok()
        .map(|bytes| decode_value_for_name(bytes, &name, pin))
    {
        Some(Ok(None)) => DataCenterState::Absent,
        Some(Ok(Some(record))) => match record.content {
            ValueContent::Inline(bytes) if decode_record(&key, &bytes).is_ok() => {
                DataCenterState::Present
            }
            _ => DataCenterState::Unavailable,
        },
        _ => DataCenterState::Unavailable,
    };
    Ok(DataCenterObservation {
        receipt: reply.id,
        source: reply.body.ok(),
        state,
    })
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
        AdministrationAction::RemoveNodeOperators { .. } => {}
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
    node_states: Option<BTreeMap<Principal, NodeObservation>>,
    related_replies: Option<BTreeMap<u64, WireEvidence>>,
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
    let current = proposal(
        &mut AdministrationReads::Live(request, 0),
        sources.governance,
        binding.selection.proposal,
    )
    .await?;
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
    let mut node_states = BTreeMap::new();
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
                let state = match row {
                    nexus_review_engine::Record::Unavailable { .. } => {
                        issues.push(format!("The selected node {id} could not be decoded."));
                        NodeObservation::Unavailable
                    }
                    _ => match row.value() {
                        Some(node) => {
                            observed_nodes.insert(*id, node.operator);
                            NodeObservation::Registered(node.operator)
                        }
                        None => {
                            observed_nodes.insert(*id, None);
                            NodeObservation::Missing
                        }
                    },
                };
                node_states.insert(*id, state);
            }
        }
        // No target subnet is implied by an administration proposal.
        if !matches!(
            current.action,
            AdministrationAction::RemoveNodeOperators { .. }
        ) {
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
                complete.insert(
                    *id,
                    (
                        (info, reply.observed_at),
                        WireEvidence {
                            receipt: reply.id,
                            bytes,
                        },
                    ),
                );
            }
        }
    }
    let mut related_replies = BTreeMap::new();
    let mut retained_reply_bytes = 0;
    let mut omitted_replies = 0;
    for (id, listed) in pending {
        let (full, source) = complete
            .remove(&id)
            .map_or((listed, None), |(value, wire)| (value, Some(wire)));
        let hydrated = source.is_some();
        let (info, observed_at) = full;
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
                    .extend(operator.iter().copied().filter(|id| operators.contains(id)));
                for operator in operator {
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
            if let Some(wire) = source {
                if retained_reply_bytes + wire.bytes.len() <= 256 * 1024 {
                    retained_reply_bytes += wire.bytes.len();
                    related_replies.insert(id, wire);
                } else {
                    omitted_replies += 1;
                }
            }
            matches.push(finding);
        }
    }
    if omitted_replies > 0 {
        issues.push(format!(
            "{omitted_replies} matched source replies exceeded the relationship retention limit."
        ));
    }
    let lifecycle = proposal(
        &mut AdministrationReads::Live(request, 0),
        sources.governance,
        binding.selection.proposal,
    )
    .await?;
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
        node_states: Some(node_states),
        related_replies: Some(related_replies),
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

fn action_targets(action: &AdministrationAction) -> (Option<Principal>, Vec<Principal>) {
    match action {
        AdministrationAction::AddProvider { provider, .. }
        | AdministrationAction::RemoveProvider { provider, .. } => (Some(*provider), Vec::new()),
        AdministrationAction::UpdateOperator(update) => (
            update.node_provider_id,
            update.node_operator_id.into_iter().collect(),
        ),
        AdministrationAction::RemoveNodeOperators { operators, .. } => (None, operators.clone()),
    }
}

#[cfg(test)]
mod portable_tests {
    use super::*;
    use nexus_domain::administration::OperatorUpdate;
    use nexus_ic_sources::governance::{Action, ExecuteNnsFunction, ProposalId};

    const ORIGINAL: &[u8] = include_bytes!(
        "../../../../crates/ic-sources/tests/fixtures/administration-145280/proposal.didbin"
    );
    const REGISTER: &[u8] = include_bytes!(
        "../../../../crates/ic-sources/tests/fixtures/administration-145280/providers.didbin"
    );
    const OPERATOR: &[u8] = include_bytes!(
        "../../../../crates/ic-sources/tests/fixtures/administration-145280/operator-1.reply.pb"
    );
    const PIN: u64 = 67059;

    fn retained(operator_update: bool) -> (Sources, LiveResponse<AdministrationObservation>) {
        let sources = Sources::canonical();
        let operator =
            Principal::from_text("yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae")
                .unwrap();
        let provider =
            Principal::from_text("hyv6d-zudsu-67zna-edlv2-xe4cf-aeuwi-6jbk3-56zdc-zuudi-5cy3t-7qe")
                .unwrap();
        let proposal_id = if operator_update { 920001 } else { 145280 };
        let proposal_bytes = if operator_update {
            let mut proposal = decode_candid::<Option<ProposalInfo>>(ORIGINAL)
                .unwrap()
                .unwrap();
            proposal.id = Some(ProposalId { id: proposal_id });
            proposal.proposal.as_mut().unwrap().action =
                Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
                    nns_function: 16,
                    payload: encode_one(OperatorUpdate {
                        node_operator_id: Some(operator),
                        node_provider_id: Some(provider),
                        node_allowance: Some(17),
                        ..Default::default()
                    })
                    .unwrap(),
                }));
            encode_one(Some(proposal)).unwrap()
        } else {
            ORIGINAL.to_vec()
        };
        let head_bytes = RegistryGetLatestVersionResponse { version: PIN }.encode_to_vec();
        let operator_key = RecordKey::Operator(operator).name();
        let proposal_args = encode_one(proposal_id).unwrap();
        let governance_args = encode_args(()).unwrap();
        let operator_args = value_request_for_name(&operator_key, PIN);
        let proposal_label = proposal_id.to_string();
        let calls = [
            (
                sources.governance,
                "get_proposal_info",
                proposal_label.as_str(),
                proposal_args.as_slice(),
                proposal_bytes.as_slice(),
            ),
            (
                sources.registry,
                "get_latest_version",
                "Registry head",
                &[],
                head_bytes.as_slice(),
            ),
            (
                sources.registry,
                "get_value",
                operator_key.as_str(),
                operator_args.as_slice(),
                OPERATOR,
            ),
            (
                sources.governance,
                "list_node_providers",
                "Governance provider register",
                governance_args.as_slice(),
                REGISTER,
            ),
            (
                sources.registry,
                "get_latest_version",
                "Registry head",
                &[],
                head_bytes.as_slice(),
            ),
            (
                sources.governance,
                "list_node_providers",
                "Governance provider register",
                governance_args.as_slice(),
                REGISTER,
            ),
            (
                sources.governance,
                "get_proposal_info",
                proposal_label.as_str(),
                proposal_args.as_slice(),
                proposal_bytes.as_slice(),
            ),
        ];
        let mut receipts = Vec::new();
        let mut bodies = BTreeMap::new();
        for (index, (source, method, item, arguments, reply)) in calls.into_iter().enumerate() {
            let id = index as u64 + 1;
            bodies.insert(id, reply.to_vec());
            receipts.push(LiveReceipt {
                id,
                source,
                method: method.into(),
                item: item.into(),
                argument_hash: sha256(arguments),
                observed_at: id,
                reply_hash: Some(sha256(reply)),
                reply_bytes: reply.len() as u64,
                reject: None,
                reused: None,
            });
        }
        let row = observe(
            &mut AdministrationReads::Portable {
                receipts: &receipts,
                offset: 0,
                bodies,
                inconsistent: false,
                pin: None,
            },
            sources,
            AdministrationSelection {
                proposal: proposal_id,
                predecessor: None,
                operators: vec![operator],
                nodes: vec![],
            },
        )
        .now_or_never()
        .unwrap()
        .unwrap();
        assert!(row.accepted, "fixture before-state must validate");
        let usage = super::super::LiveUsage {
            started_at: 0,
            finished_at: 9,
            calls: receipts.len() as u32,
            source_bytes: 0,
            instructions: 0,
            balance_before: 0,
            balance_after: 0,
            peak_batch_reservation: 0,
            cache: None,
        };
        (
            sources,
            LiveResponse {
                registry_version: Some(PIN),
                outcome: Ok(row),
                receipts,
                usage,
            },
        )
    }

    fn check(
        operator_update: bool,
        tamper: impl FnOnce(&mut LiveResponse<AdministrationObservation>),
        valid: bool,
    ) {
        let (sources, mut record) = retained(operator_update);
        tamper(&mut record);
        // Round-trip the edited bytes as an importer would. The digest alone cannot detect the edit.
        let wire = encode_one(Ok::<_, String>(record)).unwrap();
        let envelope: Result<LiveResponse<AdministrationObservation>, String> =
            decode_candid(&wire).unwrap();
        assert_eq!(validate_portable(envelope.unwrap(), sources).is_ok(), valid);
    }

    #[test]
    fn rejects_rehashed_changes_to_interpretation_and_accepted_basis() {
        check(false, |_| {}, true);
        check(true, |_| {}, true);
        check(
            false,
            |case| case.outcome.as_mut().unwrap().registry_heads = None,
            true,
        );
        check(
            false,
            |case| {
                let row = case.outcome.as_mut().unwrap();
                row.initial.action = AdministrationAction::RemoveProvider {
                    provider: Principal::anonymous(),
                    ignored_reward_account: None,
                };
            },
            false,
        );
        check(
            true,
            |case| {
                if let OperatorState::Registered(operator) = &mut case
                    .outcome
                    .as_mut()
                    .unwrap()
                    .original_operators
                    .values_mut()
                    .next()
                    .unwrap()
                    .state
                {
                    operator.node_allowance += 1;
                }
            },
            false,
        );
        check(
            false,
            |case| {
                case.outcome
                    .as_mut()
                    .unwrap()
                    .initial_providers
                    .as_mut()
                    .unwrap()
                    .providers
                    .as_mut()
                    .unwrap()
                    .clear()
            },
            false,
        );
        check(
            true,
            |case| {
                case.outcome
                    .as_mut()
                    .unwrap()
                    .effective_operator
                    .as_mut()
                    .unwrap()
                    .node_allowance += 1
            },
            false,
        );
        check(
            false,
            |case| case.outcome.as_mut().unwrap().accepted = false,
            false,
        );
        check(false, |case| case.registry_version = Some(PIN + 1), false);
        check(
            false,
            |case| case.receipts[2].argument_hash = [0; 32],
            false,
        );
        check(
            false,
            |case| case.receipts[0].source = Principal::anonymous(),
            false,
        );
    }
}
