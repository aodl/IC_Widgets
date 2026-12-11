//! Read and bracket one firewall instruction without writing Registry state.
use candid::{CandidType, Principal, encode_one};
use nexus_ic_sources::{
    decode_candid,
    governance::ProposalInfo,
    registry::{ValueContent, decode_value_for_name, value_request_for_name},
};
use serde::Deserialize;

use super::{LiveError, LiveResponse, Request, RequestGuard, registry, source_error};
use crate::{Sources, store};

#[cfg(feature = "prepared-results")]
mod preparation;
#[cfg(feature = "prepared-results")]
pub(super) use preparation::{PreparedFirewall, prepare};

const PAYLOAD_BYTES: usize = 256 * 1024;
const RECORD_BYTES: usize = 384 * 1024;

#[derive(CandidType, Deserialize)]
enum FirewallScope {
    Global,
    ReplicaNodes,
    ApiBoundaryNodes,
    CloudEngines,
    Node(Principal),
    Subnet(Principal),
}

impl FirewallScope {
    fn registry_key(self) -> String {
        let suffix = match self {
            Self::Global => "global".to_string(),
            Self::ReplicaNodes => "replica_nodes".to_string(),
            Self::ApiBoundaryNodes => "api_boundary_nodes".to_string(),
            Self::CloudEngines => "cloud_engines".to_string(),
            Self::Node(id) => format!("node_{id}"),
            Self::Subnet(id) => format!("subnet_{id}"),
        };
        format!("firewall_rules_{suffix}")
    }
}

#[derive(CandidType, Deserialize)]
struct ScopeProjection {
    scope: FirewallScope,
}

#[derive(CandidType, Deserialize)]
pub struct FirewallCapture {
    proposal_id: u64,
    initial_governance: Vec<u8>,
    final_governance: Option<Vec<u8>>,
    registry_key: Option<String>,
    registry_reply: Option<Vec<u8>>,
    registry_record_version: Option<u64>,
    limitation: Option<String>,
}

async fn observe(
    request: &mut Request,
    governance: Principal,
    id: u64,
) -> Result<(ProposalInfo, Vec<u8>, u64), LiveError> {
    let reply = request
        .one(
            governance,
            "get_proposal_info",
            id.to_string(),
            encode_one(id).expect("proposal ID"),
        )
        .await?;
    let raw = reply
        .body
        .map_err(|reason| source_error(reply.id, reason))?;
    let info = decode_candid::<Option<ProposalInfo>>(&raw)
        .map_err(|error| source_error(reply.id, error))?
        .filter(|info| info.id.is_some_and(|value| value.id == id))
        .ok_or_else(|| source_error(reply.id, "no matching individual Governance observation"))?;
    Ok((info, raw, reply.id))
}

fn eligible(info: &ProposalInfo) -> bool {
    matches!(info.status, 1 | 3)
        && info.executed_timestamp_seconds == 0
        && info.failed_timestamp_seconds.unwrap_or(0) == 0
}

async fn read(
    request: &mut Request,
    sources: Sources,
    id: u64,
) -> Result<FirewallCapture, LiveError> {
    let (initial, raw, _) = observe(request, sources.governance, id).await?;
    let mut capture = FirewallCapture {
        proposal_id: id,
        initial_governance: raw,
        final_governance: None,
        registry_key: None,
        registry_reply: None,
        registry_record_version: None,
        limitation: None,
    };
    let Some(action) = initial
        .executable()
        .filter(|action| matches!(action.nns_function, 25..=27))
    else {
        capture.limitation = Some("Proposal is outside the supported firewall functions.".into());
        return Ok(capture);
    };
    if !eligible(&initial) {
        capture.limitation = Some("A terminal or otherwise ineligible proposal cannot establish a new pre-execution baseline.".into());
        return Ok(capture);
    }
    let scope = (action.payload.len() <= PAYLOAD_BYTES)
        .then(|| decode_candid::<ScopeProjection>(&action.payload).ok())
        .flatten();
    let Some(scope) = scope else {
        capture.limitation = Some("Unsupported, malformed or oversized firewall scope.".into());
        return Ok(capture);
    };
    let key = scope.scope.registry_key();
    capture.registry_key = Some(key.clone());
    let acquisition = async {
        let pin = registry::pinned_head(request, sources.registry).await?;
        let reply = request
            .one(
                sources.registry,
                "get_value",
                key.clone(),
                value_request_for_name(&key, pin),
            )
            .await?;
        let raw = reply
            .body
            .map_err(|reason| source_error(reply.id, reason))?;
        if raw.len() > RECORD_BYTES {
            return Err(source_error(
                reply.id,
                "firewall record exceeds the review size limit",
            ));
        }
        let decoded =
            decode_value_for_name(&raw, &key, pin).map_err(|error| source_error(reply.id, error));
        capture.registry_reply = Some(raw);
        match decoded? {
            Some(record) if matches!(record.content, ValueContent::Inline(_)) => {
                capture.registry_record_version = Some(record.version);
            }
            Some(_) => {
                return Err(source_error(
                    reply.id,
                    "chunked firewall record unavailable to this review",
                ));
            }
            None => return Err(source_error(reply.id, "no rule record at the accepted pin")),
        }
        let (final_info, raw, observation) = observe(request, sources.governance, id).await?;
        capture.final_governance = Some(raw);
        let stable_payload = final_info.executable().is_some_and(|next| {
            next.nns_function == action.nns_function && next.payload == action.payload
        });
        if !eligible(&final_info)
            || initial.status != final_info.status
            || initial.proposal_timestamp_seconds != final_info.proposal_timestamp_seconds
            || !stable_payload
        {
            return Err(LiveError::ProposalChanged {
                id,
                status: final_info.status,
                observation,
            });
        }
        Ok(())
    }
    .await;
    if let Err(error) = acquisition {
        capture.limitation = Some(match error {
            LiveError::Source { reason, .. } => reason,
            LiveError::ProposalChanged { .. } => {
                "Governance changed during the capture. The before-state was not accepted.".into()
            }
            other => format!("{other:?}"),
        });
    }
    Ok(capture)
}

#[ic_cdk::update]
async fn capture_firewall_review(id: u64) -> Result<LiveResponse<FirewallCapture>, String> {
    if id == 0 {
        return Err("Select a positive proposal ID.".into());
    }
    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let sources = if cfg!(feature = "local-fixtures") {
        store::config().sources
    } else {
        Sources::canonical()
    };
    let outcome = read(&mut request, sources, id).await;
    Ok(request.finish(outcome))
}
