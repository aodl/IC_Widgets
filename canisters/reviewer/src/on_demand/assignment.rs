//! Exact-pin consensus observations shared by entity and proposal workflows.
use std::collections::{BTreeMap, BTreeSet};

use candid::{CandidType, Principal};
use nexus_ic_sources::projection::RecordKey;
use nexus_review_engine::{Record, ReviewError, listed_subnets};

use super::{LiveError, PARALLEL, RequestGuard, registry::Resolver};
use crate::review_records;

#[derive(Clone, CandidType)]
pub(super) enum Assignment {
    ConsensusSubnet(Principal),
    CheckedAbsent,
    Incomplete,
}

#[derive(CandidType)]
pub(super) struct AssignmentCoverage {
    pub(super) listed: u32,
    pub(super) checked: u32,
    pub(super) assignments: BTreeMap<Principal, Assignment>,
    pub(super) missing_subnets: Vec<Principal>,
}

pub(super) struct MembershipSurvey {
    pub(super) listed: Option<u32>,
    pub(super) checked: u32,
    pub(super) matches: BTreeMap<Principal, Vec<Principal>>,
    pub(super) missing_subnets: Vec<Principal>,
}

impl MembershipSurvey {
    pub(super) fn complete(&self) -> bool {
        self.listed.is_some_and(|listed| listed == self.checked)
    }
}

pub(super) enum Survey {
    Cached,
    Complete,
    PublicComplete,
}

pub(super) async fn survey(
    resolver: &mut Resolver<'_>,
    candidates: &BTreeSet<Principal>,
    mode: Survey,
) -> Result<MembershipSurvey, LiveError> {
    let full = !matches!(mode, Survey::Cached);
    let public = matches!(mode, Survey::PublicComplete);
    let cached_list = resolver.is_cached(&RecordKey::SubnetList);
    if public && !cached_list {
        RequestGuard::charge_cold_work(48)?;
    }
    let roster = if full || cached_list {
        let row = resolver
            .read(vec![RecordKey::SubnetList], review_records::roster)
            .await?
            .remove(0);
        match listed_subnets(&row) {
            Ok(listed) => Some(listed),
            Err(error) if full => return Err(LiveError::InvalidEvidence(error)),
            Err(_) => None,
        }
    } else {
        None
    };
    let listed = roster.as_ref().map(|rows| rows.len() as u32);
    let known = roster.unwrap_or_else(|| resolver.cached_subnets());
    let (readable, mut missing_subnets): (Vec<_>, Vec<_>) = known
        .into_iter()
        .partition(|id| full || resolver.is_cached(&RecordKey::Subnet(*id)));
    if public && cached_list {
        let missing = readable
            .iter()
            .filter(|id| !resolver.is_cached(&RecordKey::Subnet(**id)))
            .count();
        if missing > 0 {
            // A batch always carries the native response prepayment. Scale
            // smaller gaps too, so repeated rejected reads still cost quota.
            let charge = (missing.div_ceil(PARALLEL) as u64 * 3).min(48);
            RequestGuard::charge_cold_work(charge)?;
        }
    }
    let rows = resolver
        .read(
            readable.iter().copied().map(RecordKey::Subnet).collect(),
            review_records::subnet,
        )
        .await?;
    let mut matches: BTreeMap<_, Vec<_>> = candidates.iter().map(|&id| (id, vec![])).collect();
    let mut checked = 0;
    for (id, row) in readable.into_iter().zip(rows) {
        let Record::Present { value, .. } = row else {
            missing_subnets.push(id);
            continue;
        };
        checked += 1;
        for member in value.members {
            if let Some(subnets) = matches.get_mut(&member) {
                subnets.push(id);
            }
        }
    }
    Ok(MembershipSurvey {
        listed,
        checked,
        matches,
        missing_subnets,
    })
}

pub(super) async fn assignments(
    resolver: &mut Resolver<'_>,
    candidates: &BTreeSet<Principal>,
) -> Result<AssignmentCoverage, LiveError> {
    let survey = survey(resolver, candidates, Survey::Complete).await?;
    let complete = survey.complete();
    let assignments = survey
        .matches
        .into_iter()
        .map(|(node, subnets)| {
            let status = match subnets.as_slice() {
                [subnet] => Assignment::ConsensusSubnet(*subnet),
                [] if complete => Assignment::CheckedAbsent,
                [] => Assignment::Incomplete,
                _ => return Err(LiveError::InvalidEvidence(ReviewError::InvalidTopology)),
            };
            Ok((node, status))
        })
        .collect::<Result<_, _>>()?;
    Ok(AssignmentCoverage {
        listed: survey.listed.expect("full survey requires a roster"),
        checked: survey.checked,
        assignments,
        missing_subnets: survey.missing_subnets,
    })
}
