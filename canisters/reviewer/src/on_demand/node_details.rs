//! Public current entity reads share the existing foreground request guard.
use std::collections::{BTreeMap, BTreeSet};

use candid::{CandidType, Principal};
use nexus_ic_sources::projection::RecordKey;
use nexus_review_engine::{DataCenter, Node, Operator, Record};

use super::{
    LiveError, LiveResponse, Request, RequestGuard, assignment,
    detail::{ExecutionError, RegistryGraph},
    registry::{Resolver, pinned_head},
    source_error,
};
use crate::{Sources, review_records, store};

const MAX_NODES: usize = 4;

#[derive(CandidType)]
pub struct NodeDetailsSnapshot {
    listed_subnets: Option<u32>,
    checked_subnets: u32,
    rows: Vec<NodeAssignmentEvidence>,
    nodes: BTreeMap<Principal, Record<Node>>,
    operators: BTreeMap<Principal, Record<Operator>>,
    data_centers: BTreeMap<String, Record<DataCenter>>,
}

#[derive(CandidType)]
struct NodeAssignmentEvidence {
    id: Principal,
    consensus: Vec<Principal>,
    boundary: Record<()>,
}

#[ic_cdk::update]
async fn node_details_on_demand(
    nodes: Vec<Principal>,
    check_at_current_pin: Option<u64>,
) -> Result<LiveResponse<NodeDetailsSnapshot>, String> {
    let unique: BTreeSet<_> = nodes.iter().copied().collect();
    if nodes.is_empty()
        || nodes.len() > MAX_NODES
        || unique.len() != nodes.len()
        || nodes
            .iter()
            .any(|id| id.as_slice().len() != 29 || id == &Principal::anonymous())
    {
        return Err("Select one to four distinct node principals.".into());
    }

    let guard = RequestGuard::acquire()?;
    let mut request = Request::new(guard.0);
    let source = if cfg!(feature = "local-fixtures") {
        store::config().sources.registry
    } else {
        Sources::canonical().registry
    };
    let outcome = read_nodes(&mut request, source, unique, check_at_current_pin).await;
    Ok(request.finish(outcome))
}

async fn read_nodes(
    request: &mut Request,
    source: Principal,
    nodes: BTreeSet<Principal>,
    check_at_current_pin: Option<u64>,
) -> Result<NodeDetailsSnapshot, LiveError> {
    let pin = pinned_head(request, source).await?;
    if check_at_current_pin.is_some_and(|expected| expected != pin) {
        return Err(source_error(
            request.receipts.last().expect("head receipt").id,
            "The Registry head changed. Open a new current snapshot before checking assignments.",
        ));
    }
    let mut resolver = Resolver {
        request,
        source,
        version: pin,
        chunks: BTreeMap::new(),
        pinned: true,
    };
    let mode = if check_at_current_pin.is_some() {
        assignment::Survey::PublicComplete
    } else {
        assignment::Survey::Cached
    };
    let mut survey = assignment::survey(&mut resolver, &nodes, mode).await?;
    let mut graph = RegistryGraph::default();
    graph
        .resolve(&mut resolver, nodes.clone(), None)
        .await
        .map_err(|error| match error {
            ExecutionError::Source(error) => error,
            ExecutionError::Session(_) => unreachable!("node details has no review context"),
        })?;
    let roles = resolver
        .read(
            nodes.iter().copied().map(RecordKey::ApiBoundary).collect(),
            review_records::boundary,
        )
        .await?;
    let rows = nodes
        .into_iter()
        .zip(roles)
        .map(|(id, boundary)| NodeAssignmentEvidence {
            id,
            consensus: survey
                .matches
                .remove(&id)
                .expect("survey covers each candidate"),
            boundary,
        })
        .collect();
    Ok(NodeDetailsSnapshot {
        listed_subnets: survey.listed,
        checked_subnets: survey.checked,
        rows,
        nodes: graph.nodes,
        operators: graph.operators,
        data_centers: graph.data_centers,
    })
}
