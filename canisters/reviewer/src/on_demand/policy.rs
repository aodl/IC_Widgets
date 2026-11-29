//! Bounded transient review contexts, keyed by the browser's ephemeral caller.
use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
};

use candid::{CandidType, Principal, encode_one};
use ic_cdk::api::{msg_caller, time};
use nexus_domain::{Hash, sha256};
use nexus_ic_sources::{
    decode_candid,
    governance::{Action, ProposalInfo},
    projection::RecordKey,
    registry::{
        NNS_SUBNET_KEY, ValueContent, decode_value_for_name, nns_subnet, value_request_for_name,
    },
};
use nexus_review_engine::{NnsTarget, ProposalEvidence, Review, parse_nns_target};
use serde::Deserialize;

use super::{
    Allowance, DetailComparisonInput, LiveError, LiveResponse, Request, RequestGuard, SECOND,
    SubnetRules, check_proposal, proposals,
};
use crate::{Sources, store};

struct Context {
    token: Hash,
    expires_at: u64,
    revision: Hash,
    version: u64,
    states: BTreeSet<Hash>,
    kinds: BTreeMap<Principal, i32>,
    members: BTreeSet<Principal>,
    reads: BTreeMap<RecordKey, u8>,
    records: BTreeMap<RecordKey, BoundRecord>,
    proposals: Vec<ProposalEvidence>,
    execution: Option<ExecutionScope>,
    policy: Option<PolicySnapshot>,
}

const RECORD_LIMIT_PER_KIND: usize = 256;
const CONTEXT_LIMIT: usize = 32;
const CONTEXT_LIFETIME: u64 = 30 * 60 * SECOND;
const CONTEXT_UNAVAILABLE: &str =
    "This review session has expired or was replaced. Start a new review.";

pub(super) struct BoundRecord {
    digest: Hash,
    next: Option<RecordKey>,
}

pub(super) fn bind_record<T: CandidType>(record: &T, next: Option<RecordKey>) -> BoundRecord {
    BoundRecord {
        digest: sha256(&encode_one(record).expect("observed record")),
        next,
    }
}

struct ExecutionScope {
    subnet: Principal,
    before: Vec<Principal>,
    after: Vec<Principal>,
    kind: i32,
}

const EXECUTION_NODE_LIMIT: usize = 48;

fn execution_scope(report: &Review, rules: &[SubnetRules]) -> Option<ExecutionScope> {
    let [scenario] = report.scenarios.as_slice() else {
        return None;
    };
    if scenario.subnets.len() != 1 || report.manifest.proposals.len() != 1 {
        return None;
    }
    let (&subnet, view) = scenario.subnets.first_key_value()?;
    let [Some(after)] = view.after_steps.as_slice() else {
        return None;
    };
    let before = &view.baseline.members;
    let kind = rules.iter().find(|row| row.subnet == subnet)?.kind;
    if before
        .iter()
        .chain(&after.members)
        .collect::<BTreeSet<_>>()
        .len()
        > EXECUTION_NODE_LIMIT
    {
        return None;
    }
    Some(ExecutionScope {
        subnet,
        before: before.clone(),
        after: after.members.clone(),
        kind,
    })
}

pub(super) fn execution_subnet(report: &Review, rules: &[SubnetRules]) -> Option<Principal> {
    execution_scope(report, rules).map(|scope| scope.subnet)
}

pub(super) fn execution_input(
    token: Hash,
    subnet: Principal,
) -> Result<DetailComparisonInput, String> {
    with_context(token, |context| {
        let scope = context
            .execution
            .as_ref()
            .filter(|scope| scope.subnet == subnet)
            .ok_or("The selected comparison requires paged execution.")?;
        Ok(DetailComparisonInput {
            subnet,
            registry_version: context.version,
            preview_revision: context.revision,
            before: scope.before.clone(),
            after: scope.after.clone(),
            kind: scope.kind,
            nodes: BTreeMap::new(),
            operators: BTreeMap::new(),
            data_centers: BTreeMap::new(),
        })
    })?
}

thread_local! {
    // Previously at most 96 detail-shaped updates of 24 keys could be admitted
    // in a burst. Account for the same logical work independently of ingress.
    static PUBLIC_DETAIL_KEYS: RefCell<Allowance> = const { RefCell::new(Allowance::new(96 * 24, 30 * SECOND)) };
    static CONTEXTS: RefCell<BTreeMap<Principal, Context>> = const { RefCell::new(BTreeMap::new()) };
}

#[derive(Clone, CandidType, Deserialize)]
pub struct PolicySnapshot {
    pub digest: Hash,
    pub nns_subnet: Option<Principal>,
    pub nns_record: Option<Vec<u8>>,
    pub nns_mutation_version: Option<u64>,
    pub nns_issue: Option<String>,
    pub nns_retryable: bool,
    pub motion: Option<PolicyMotion>,
}

#[derive(Default, CandidType, Deserialize)]
pub struct RegistryRole {
    pub nns_subnet: Option<Principal>,
    pub mutation_version: Option<u64>,
    pub record: Option<Vec<u8>>,
    pub issue: Option<String>,
    pub retryable: bool,
}

#[derive(Clone, CandidType, Deserialize)]
pub struct PolicyMotion {
    pub id: u64,
    pub status: Option<i32>,
    pub observed_at: Option<u64>,
    pub raw_hash: Option<Hash>,
    pub raw: Option<Vec<u8>>,
    pub rule: Option<NnsTarget>,
    pub issue: Option<String>,
    pub retryable: bool,
}

fn sources() -> Sources {
    if cfg!(feature = "local-fixtures") {
        store::config().sources
    } else {
        Sources::canonical()
    }
}

fn state_id(subnet: Principal, before: &[Principal], after: &[Principal]) -> Hash {
    sha256(&candid::encode_args((subnet, before, after)).expect("review membership identity"))
}

pub(super) fn begin(report: &Review, rules: &[SubnetRules]) -> Result<Hash, String> {
    let caller = msg_caller();
    let now = time();
    let previous = CONTEXTS.with_borrow_mut(|contexts| {
        contexts.retain(|_, context| context.expires_at > now);
        let previous = contexts.get(&caller).map(|context| context.token);
        if previous.is_none() && contexts.len() >= CONTEXT_LIMIT {
            return Err("The public review session limit is full. Try again later.");
        }
        Ok(previous)
    })?;
    let token = sha256(
        &candid::encode_args((caller, now, report.revision, previous)).expect("review token"),
    );
    let states = report
        .scenarios
        .iter()
        .flat_map(|scenario| scenario.subnets.iter())
        .flat_map(|(&subnet, view)| {
            let before = &view.baseline.members;
            std::iter::once(&view.baseline)
                .chain(view.after_steps.iter().flatten())
                .map(move |next| state_id(subnet, before, &next.members))
        })
        .collect();
    let context = Context {
        token,
        expires_at: now.saturating_add(CONTEXT_LIFETIME),
        revision: report.revision,
        version: report.manifest.registry_version,
        states,
        kinds: rules.iter().map(|row| (row.subnet, row.kind)).collect(),
        members: report
            .scenarios
            .iter()
            .flat_map(|scenario| scenario.subnets.values())
            .flat_map(|view| {
                std::iter::once(&view.baseline).chain(view.after_steps.iter().flatten())
            })
            .flat_map(|state| state.members.iter().copied())
            .collect(),
        reads: BTreeMap::new(),
        records: BTreeMap::new(),
        proposals: report.manifest.proposals.clone(),
        execution: execution_scope(report, rules),
        policy: None,
    };
    CONTEXTS.with_borrow_mut(|contexts| contexts.insert(caller, context));
    Ok(token)
}

pub(super) fn admit_details(
    token: Hash,
    keys: &[RecordKey],
) -> Result<(RequestGuard, u64), String> {
    let version = check_detail_keys(token, keys)?;
    let guard = RequestGuard::acquire()?;
    charge_detail_keys(token, keys)?;
    Ok((guard, version))
}

pub(super) fn reserve_details(token: Hash, keys: &[RecordKey]) -> Result<(), String> {
    check_detail_keys(token, keys)?;
    charge_detail_keys(token, keys)
}

fn check_detail_keys(token: Hash, keys: &[RecordKey]) -> Result<u64, String> {
    if keys.is_empty() {
        return with_context(token, |context| context.version);
    }
    with_context(token, |context| -> Result<u64, String> {
        for key in keys {
            let allowed = match key {
                RecordKey::Node(id) => context.members.contains(id),
                _ => context
                    .records
                    .values()
                    .any(|record| record.next.as_ref() == Some(key)),
            };
            if !allowed {
                return Err("Detail key is outside the accepted review graph.".into());
            }
            if context.reads.get(key).copied().unwrap_or(0) >= 2 {
                return Err("Retry limit reached for this detail key.".into());
            }
        }
        let kind = std::mem::discriminant(&keys[0]);
        let used = context
            .reads
            .keys()
            .filter(|key| std::mem::discriminant(*key) == kind)
            .count();
        let new = keys
            .iter()
            .filter(|key| !context.reads.contains_key(*key))
            .count();
        if used + new > RECORD_LIMIT_PER_KIND {
            return Err("Detail budget exhausted for this review.".into());
        }
        Ok(context.version)
    })?
}

fn charge_detail_keys(token: Hash, keys: &[RecordKey]) -> Result<(), String> {
    if !PUBLIC_DETAIL_KEYS
        .with_borrow_mut(|budget| budget.consume_rate(time(), keys.len() as u64, 24))
    {
        return Err(
            "The public Registry detail budget is temporarily exhausted. Try again later.".into(),
        );
    }
    with_context_mut(token, |context| {
        for key in keys {
            *context.reads.entry(key.clone()).or_default() += 1;
        }
    })
}

pub(super) fn retain_details(
    token: Hash,
    records: impl IntoIterator<Item = (RecordKey, BoundRecord)>,
) {
    let _ = with_context_mut(token, |context| context.records.extend(records));
}

fn check_records<K: Ord, T: CandidType>(
    observed: &BTreeMap<RecordKey, BoundRecord>,
    keys: BTreeSet<RecordKey>,
    submitted: &BTreeMap<K, T>,
    key_for: impl Fn(&K) -> RecordKey,
) -> Result<BTreeSet<RecordKey>, String> {
    let expected = keys
        .iter()
        .filter_map(|key| observed.get(key).map(|record| (key, record)))
        .collect::<BTreeMap<_, _>>();
    if submitted.len() != expected.len()
        || submitted.iter().any(|(key, value)| {
            expected
                .get(&key_for(key))
                .is_none_or(|record| record.digest != bind_record(value, None).digest)
        })
    {
        return Err(
            "Submitted detail evidence does not match the accepted Registry observations.".into(),
        );
    }
    Ok(expected
        .values()
        .filter_map(|record| record.next.clone())
        .collect())
}

fn with_context<T>(token: Hash, read: impl FnOnce(&Context) -> T) -> Result<T, String> {
    CONTEXTS.with_borrow(|contexts| {
        contexts
            .get(&msg_caller())
            .filter(|context| context.token == token && context.expires_at > time())
            .map(read)
            .ok_or_else(|| CONTEXT_UNAVAILABLE.into())
    })
}

fn with_context_mut<T>(token: Hash, write: impl FnOnce(&mut Context) -> T) -> Result<T, String> {
    CONTEXTS.with_borrow_mut(|contexts| {
        contexts
            .get_mut(&msg_caller())
            .filter(|context| context.token == token && context.expires_at > time())
            .map(write)
            .ok_or_else(|| CONTEXT_UNAVAILABLE.into())
    })
}

pub(super) fn verify_context(token: Hash) -> Result<(), String> {
    with_context(token, |_| ())
}

pub(super) fn verify_input(token: Hash, input: &DetailComparisonInput) -> Result<(), String> {
    with_context(token, |context| {
        if input.registry_version != context.version
            || input.preview_revision != context.revision
            || context.kinds.get(&input.subnet) != Some(&input.kind)
            || !context
                .states
                .contains(&state_id(input.subnet, &input.before, &input.after))
        {
            return Err("Comparison does not match a state in the pinned preview.".into());
        }
        let nodes = input
            .before
            .iter()
            .chain(&input.after)
            .copied()
            .map(RecordKey::Node)
            .collect();
        let operators = check_records(&context.records, nodes, &input.nodes, |id| {
            RecordKey::Node(*id)
        })?;
        let centers = check_records(&context.records, operators, &input.operators, |id| {
            RecordKey::Operator(*id)
        })?;
        check_records(&context.records, centers, &input.data_centers, |id| {
            RecordKey::DataCenter(id.clone())
        })?;
        Ok(())
    })?
}

pub(super) fn policy_for(
    token: Hash,
    digest: Hash,
    input: &DetailComparisonInput,
) -> Result<Option<PolicySnapshot>, String> {
    verify_input(token, input)?;
    with_context(token, |context| {
        if digest == [0; 32] && context.policy.is_none() {
            return Ok(None);
        }
        context
            .policy
            .as_ref()
            .filter(|snapshot| snapshot.digest == digest)
            .cloned()
            .map(Some)
            .ok_or_else(|| "Selected policy observation is unavailable for this review.".into())
    })?
}

pub(super) async fn observe_role(
    request: &mut Request,
    registry: Principal,
    version: u64,
) -> RegistryRole {
    let mut role = RegistryRole::default();
    let result = match request
        .one(
            registry,
            "get_value",
            NNS_SUBNET_KEY.into(),
            value_request_for_name(NNS_SUBNET_KEY, version),
        )
        .await
    {
        Ok(reply) => {
            role.retryable = reply.body.is_err();
            reply.body.and_then(|bytes| {
                let value = decode_value_for_name(&bytes, NNS_SUBNET_KEY, version)?
                    .ok_or("NNS role was not recorded at the pinned version")?;
                let ValueContent::Inline(raw) = value.content else {
                    return Err("Chunked NNS role is unsupported".into());
                };
                Ok((nns_subnet(&raw)?, value.version, raw))
            })
        }
        Err(error) => {
            role.retryable = true;
            Err(format!("{error:?}"))
        }
    };
    match result {
        Ok((subnet, version, raw)) => {
            role.nns_subnet = Some(subnet);
            role.mutation_version = Some(version);
            role.record = Some(raw);
        }
        Err(reason) => role.issue = Some(super::bounded_reason(reason)),
    }
    role
}

#[ic_cdk::update]
async fn membership_registry_role(token: Hash) -> Result<LiveResponse<RegistryRole>, String> {
    let version = with_context(token, |context| context.version)?;
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    request.version = Some(version);
    let role = observe_role(&mut request, sources().registry, version).await;
    Ok(request.finish(Ok(role)))
}

#[ic_cdk::update]
async fn membership_target_topology(
    token: Hash,
    policy_id: Option<u64>,
) -> Result<LiveResponse<PolicySnapshot>, String> {
    if policy_id == Some(0) {
        return Err("Select a positive policy proposal ID.".into());
    }
    let (version, prior) =
        with_context(token, |context| (context.version, context.policy.clone()))?;
    let guard = RequestGuard::acquire()?;
    let sources = sources();
    let mut request = Request::new(guard.0);
    request.version = Some(version);
    let read_role = prior.as_ref().is_none_or(|snapshot| snapshot.nns_retryable);
    let mut source = prior.unwrap_or(PolicySnapshot {
        digest: [0; 32],
        nns_subnet: None,
        nns_record: None,
        nns_mutation_version: None,
        nns_issue: None,
        nns_retryable: false,
        motion: None,
    });
    if read_role {
        let role = observe_role(&mut request, sources.registry, version).await;
        source.nns_subnet = role.nns_subnet;
        source.nns_record = role.record;
        source.nns_mutation_version = role.mutation_version;
        source.nns_issue = role.issue;
        source.nns_retryable = role.retryable;
    }
    if let Some(id) = policy_id
        && source
            .motion
            .as_ref()
            .is_none_or(|motion| motion.id != id || motion.retryable)
    {
        let mut motion = PolicyMotion {
            id,
            status: None,
            observed_at: None,
            raw_hash: None,
            raw: None,
            rule: None,
            issue: None,
            retryable: false,
        };
        match request
            .one(
                sources.governance,
                "get_proposal_info",
                id.to_string(),
                encode_one(id).expect("policy ID"),
            )
            .await
        {
            Ok(reply) => {
                motion.observed_at = Some(reply.observed_at);
                motion.raw_hash = reply.hash;
                match reply.body {
                    Ok(raw) if raw.len() <= 64 * 1024 => {
                        resolve_motion(&mut motion, &raw);
                        motion.raw = Some(raw);
                    }
                    Ok(_) => motion.issue = Some("Policy reply exceeds 64 KiB".into()),
                    Err(reason) => {
                        motion.retryable = true;
                        motion.issue = Some(super::bounded_reason(reason));
                    }
                }
            }
            Err(error) => {
                motion.retryable = true;
                motion.issue = Some(format!("{error:?}"));
            }
        }
        source.motion = Some(motion);
    }
    if policy_id.is_none() {
        source.motion = None;
    }
    source.digest = [0; 32];
    source.digest =
        sha256(&candid::encode_args((token, &source)).expect("policy evidence identity"));
    let response = request.finish(Ok(source));
    if let Ok(source) = &response.outcome {
        with_context_mut(token, |context| context.policy = Some(source.clone()))?;
    }
    Ok(response)
}

fn resolve_motion(motion: &mut PolicyMotion, raw: &[u8]) {
    let parsed = (|| {
        let info = decode_candid::<Option<ProposalInfo>>(raw)
            .map_err(|_| "Policy proposal reply could not be decoded")?
            .ok_or("Policy proposal was not returned")?;
        if info.id.map(|id| id.id) != Some(motion.id) {
            return Err("Policy proposal ID did not match");
        }
        motion.status = Some(info.status);
        if !matches!(info.status, 3 | 4) {
            return Err("Policy proposal is neither adopted nor executed");
        }
        let proposal = info
            .proposal
            .ok_or("Policy proposal content is unavailable")?;
        let Some(Action::Motion { motion_text }) = proposal.action else {
            return Err("Policy proposal is not a Motion");
        };
        parse_nns_target(&motion_text, &proposal.summary)
            .ok_or("Policy interpretation not verified")
    })();
    match parsed {
        Ok(rule) => motion.rule = Some(rule),
        Err(reason) => motion.issue = Some(reason.into()),
    }
}

#[ic_cdk::update]
async fn finalize_membership_review(
    token: Hash,
) -> Result<LiveResponse<Vec<ProposalEvidence>>, String> {
    let version = with_context(token, |context| context.version)?;
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    request.version = Some(version);
    let current = verify_lifecycle(token, &mut request).await?;
    Ok(request.finish(current))
}

pub(super) async fn verify_lifecycle(
    token: Hash,
    request: &mut Request,
) -> Result<Result<Vec<ProposalEvidence>, LiveError>, String> {
    let prior = with_context(token, |context| context.proposals.clone())?;
    let ids = prior.iter().map(|proposal| proposal.id).collect::<Vec<_>>();
    let rows = proposals(request, sources().governance, &ids).await;
    verify_context(token)?;
    Ok(rows.and_then(|rows| {
        let mut evidence = Vec::with_capacity(rows.len());
        for (before, (after, _)) in prior.iter().zip(rows) {
            check_proposal(before, &after.evidence)?;
            evidence.push(after.evidence);
        }
        Ok(evidence)
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &[u8] =
        include_bytes!("../../../../tests/source-fixture/data/143190/governance.didbin");

    fn observation(raw: &[u8]) -> PolicyMotion {
        let mut motion = PolicyMotion {
            id: 143190,
            status: None,
            observed_at: None,
            raw_hash: None,
            raw: None,
            rule: None,
            issue: None,
            retryable: false,
        };
        resolve_motion(&mut motion, raw);
        motion
    }

    #[test]
    fn recorded_motion_has_source_values_and_an_unresolved_exception() {
        let mut motion = observation(SAMPLE);
        assert_eq!(motion.status, Some(4));
        let rule = motion.rule.take().unwrap();
        assert_eq!((rule.size, rule.country_cap, rule.group_cap), (40, 3, 1));
        assert!(rule.exception.is_some());
        motion.id = 7;
        resolve_motion(&mut motion, SAMPLE);
        assert_eq!(
            motion.issue.as_deref(),
            Some("Policy proposal ID did not match")
        );
    }

    #[test]
    fn the_selected_observation_checks_lifecycle_action_and_table_content() {
        let fresh = || {
            decode_candid::<Option<ProposalInfo>>(SAMPLE)
                .unwrap()
                .unwrap()
        };
        for status in [1, 2, 3, 4, 5] {
            let mut info = fresh();
            info.status = status;
            let result = observation(&encode_one(Some(info)).unwrap());
            assert_eq!(result.rule.is_some(), matches!(status, 3 | 4));
        }
        let mut info = fresh();
        let proposal = info.proposal.as_mut().unwrap();
        proposal.summary = proposal.summary.replace("| 3 |", "| 7 | ");
        assert_eq!(
            observation(&encode_one(Some(info)).unwrap())
                .rule
                .unwrap()
                .country_cap,
            7
        );
        let mut info = fresh();
        info.proposal.as_mut().unwrap().action = None;
        assert!(observation(&encode_one(Some(info)).unwrap()).rule.is_none());
        assert!(
            observation(&encode_one(None::<ProposalInfo>).unwrap())
                .rule
                .is_none()
        );
    }
}
