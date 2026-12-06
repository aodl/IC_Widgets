//! Split review uses a single parent roster for both deterministic comparisons.
use candid::{CandidType, Principal};
use nexus_domain::{CanisterRange, MembershipAction, SplitSubnet};
use serde::Deserialize;
use std::collections::BTreeSet;

use crate::{MembershipComparison, ProposalEvidence, TopologyEvidence, compare_membership};

#[derive(Clone, Debug, PartialEq, Eq, CandidType, Deserialize)]
pub enum SplitFinding {
    InvalidSource,
    SourceRosterUnavailable,
    InvalidParent,
    InvalidDestination,
    DuplicateDestination,
    ParentDoesNotContainDestination,
    UnequalPartition,
    PreparationLimit,
    IncompatiblePreparation(u64),
    ConflictingPreparation(u64),
    PreparationAssignmentUnavailable(u64),
    PreparationAssignmentConflict(u64),
    UnsupportedSubnetType,
    HaltedSource,
    SigningSource,
    RentalSource,
    InvalidInitialDkgSubnet,
    InitialDkgEvidenceUnavailable,
    FeatureDisabled,
    FeatureEvidenceUnavailable,
    EmptyDestinationRanges,
    MalformedDestinationRanges,
    UnsortedDestinationRanges,
    OverlappingDestinationRanges,
    UnhostedDestinationRanges,
    AllSourceRangesMigrated,
    RoutingEvidenceUnavailable,
    MigrationConflict,
    MigrationEvidenceUnavailable,
}

#[derive(Clone, Debug, CandidType, Deserialize)]
pub enum SplitIncomingAssignment {
    RegisteredUnassigned,
    Conflicting,
    Unavailable,
}

#[derive(Clone, Debug, CandidType, Deserialize)]
pub struct SplitPreparation {
    pub evidence: ProposalEvidence,
    pub pin: u64,
    pub action: MembershipAction,
    pub incoming_assignments: Vec<(Principal, SplitIncomingAssignment)>,
}

/// Inputs must be bound to the same pin by the evidence adapter. A missing
/// field is an unavailable check, and a known empty migration set is distinct.
pub struct SplitPrerequisites<'a> {
    pub subnet_type: i32,
    pub halted: bool,
    pub signing: bool,
    pub rental: bool,
    pub enabled: Option<bool>,
    pub listed_subnets: Option<&'a [Principal]>,
    pub source_ranges: Option<&'a [CanisterRange]>,
    pub migration_subnets: Option<&'a [Principal]>,
}

#[derive(Debug, PartialEq, Eq, CandidType, Deserialize)]
pub struct SplitComparison {
    pub observed_parent: Vec<Principal>,
    pub observed_partition_findings: Vec<SplitFinding>,
    pub projected_stages: Vec<(u64, Vec<Principal>)>,
    pub parent: Vec<Principal>,
    pub partition_findings: Vec<SplitFinding>,
    pub prerequisite_findings: Vec<SplitFinding>,
    pub remaining: Option<MembershipComparison>,
    pub destination: Option<MembershipComparison>,
}

fn node_id(id: Principal) -> bool {
    id.as_slice().len() == 29 && id.as_slice().last() == Some(&2)
}

fn subnet_id(id: Principal) -> bool {
    id != Principal::anonymous() && id != Principal::management_canister()
}

fn partition(parent: &[Principal], destination: &[Principal]) -> Vec<SplitFinding> {
    use SplitFinding::*;
    let before: BTreeSet<_> = parent.iter().copied().collect();
    let moving: BTreeSet<_> = destination.iter().copied().collect();
    let mut findings = vec![];
    if parent.is_empty()
        || parent.len() > 128
        || parent.len() != before.len()
        || !parent.iter().copied().all(node_id)
    {
        findings.push(InvalidParent);
    }
    if destination.is_empty() || destination.len() > 64 || !destination.iter().copied().all(node_id)
    {
        findings.push(InvalidDestination);
    }
    if moving.len() != destination.len() {
        findings.push(DuplicateDestination);
    }
    if !moving.is_subset(&before) {
        findings.push(ParentDoesNotContainDestination);
    }
    if moving.len().checked_mul(2) != Some(before.len()) {
        findings.push(UnequalPartition);
    }
    findings
}

pub fn compare_split(
    payload: &SplitSubnet,
    observed: &[Principal],
    pin: u64,
    preparation: &[SplitPreparation],
    topology: &TopologyEvidence<'_>,
    prerequisites: SplitPrerequisites<'_>,
) -> SplitComparison {
    use SplitFinding::*;
    let mut observed_findings = partition(observed, &payload.destination_node_ids);
    if !subnet_id(payload.source_subnet_id)
        || pin == 0
        || prerequisites
            .listed_subnets
            .is_some_and(|roster| !roster.contains(&payload.source_subnet_id))
    {
        observed_findings.push(InvalidSource);
    }
    let mut projection_checks = vec![];
    let mut parent = observed.to_vec();
    let mut stages = vec![];
    let mut findings = vec![];
    if preparation.len() > 3 {
        findings.push(PreparationLimit);
    } else if !observed_findings.contains(&InvalidParent)
        && !observed_findings.contains(&InvalidSource)
    {
        let mut ids = BTreeSet::new();
        let mut previous_changes = BTreeSet::new();
        for stage in preparation {
            let id = stage.evidence.id;
            let (subnet, add, remove, function) = match &stage.action {
                MembershipAction::Add { subnet, nodes } => (*subnet, nodes.as_slice(), &[][..], 2),
                MembershipAction::Change {
                    subnet,
                    add,
                    remove,
                } => (*subnet, add.as_slice(), remove.as_slice(), 31),
                MembershipAction::Remove { .. } => {
                    findings.push(IncompatiblePreparation(id));
                    break;
                }
            };
            if stage.pin != pin
                || stage.evidence.function != function
                || id == 0
                || !ids.insert(id)
                || subnet != payload.source_subnet_id
                || stage.evidence.payload_hash == [0; 32]
            {
                findings.push(IncompatiblePreparation(id));
                break;
            }
            let current: BTreeSet<_> = parent.iter().copied().collect();
            let incoming: BTreeSet<_> = add.iter().copied().collect();
            let outgoing: BTreeSet<_> = remove.iter().copied().collect();
            if add.len() != incoming.len()
                || remove.len() != outgoing.len()
                || !incoming.is_disjoint(&current)
                || !outgoing.is_subset(&current)
                || !incoming.is_disjoint(&previous_changes)
                || !outgoing.is_disjoint(&previous_changes)
                || !incoming.iter().all(|id| node_id(*id))
                || !incoming.is_disjoint(&outgoing)
            {
                findings.push(ConflictingPreparation(id));
                break;
            }
            let known: std::collections::BTreeMap<_, _> = stage
                .incoming_assignments
                .iter()
                .map(|(node, state)| (*node, state))
                .collect();
            if known.len() != stage.incoming_assignments.len()
                || !known.keys().all(|node| incoming.contains(node))
            {
                findings.push(IncompatiblePreparation(id));
                break;
            }
            if incoming
                .iter()
                .any(|node| matches!(known.get(node), Some(SplitIncomingAssignment::Conflicting)))
            {
                findings.push(PreparationAssignmentConflict(id));
                break;
            }
            if !incoming.iter().all(|node| {
                matches!(
                    known.get(node),
                    Some(SplitIncomingAssignment::RegisteredUnassigned)
                )
            }) {
                projection_checks.push(PreparationAssignmentUnavailable(id));
            }
            previous_changes.extend(incoming.union(&outgoing).copied());
            let next = crate::simulation::changed_membership(&parent, add, &outgoing);
            if next.is_empty() || next.len() > 128 {
                findings.push(ConflictingPreparation(id));
                break;
            }
            parent = next;
            stages.push((id, parent.clone()));
        }
    }
    findings.extend(partition(&parent, &payload.destination_node_ids));
    if !subnet_id(payload.source_subnet_id)
        || pin == 0
        || prerequisites
            .listed_subnets
            .is_some_and(|roster| !roster.contains(&payload.source_subnet_id))
    {
        findings.push(InvalidSource);
    }

    let mut checks = prerequisite_findings(payload, &prerequisites);
    checks.extend(projection_checks);
    checks.extend(routing_findings(
        &payload.destination_canister_ranges,
        prerequisites.source_ranges,
    ));
    let (remaining, destination) = if findings.is_empty() {
        let moving: BTreeSet<_> = payload.destination_node_ids.iter().copied().collect();
        let kept = parent
            .iter()
            .copied()
            .filter(|id| !moving.contains(id))
            .collect::<Vec<_>>();
        (
            Some(compare_membership(
                topology,
                &parent,
                &kept,
                prerequisites.subnet_type,
            )),
            Some(compare_membership(
                topology,
                &parent,
                &payload.destination_node_ids,
                prerequisites.subnet_type,
            )),
        )
    } else {
        (None, None)
    };
    SplitComparison {
        observed_parent: observed.to_vec(),
        observed_partition_findings: observed_findings,
        projected_stages: stages,
        parent,
        partition_findings: findings,
        prerequisite_findings: checks,
        remaining,
        destination,
    }
}

fn prerequisite_findings(
    payload: &SplitSubnet,
    evidence: &SplitPrerequisites<'_>,
) -> Vec<SplitFinding> {
    use SplitFinding::*;
    let mut result = vec![];
    if evidence.listed_subnets.is_none() {
        result.push(SourceRosterUnavailable);
    }
    if !matches!(evidence.subnet_type, 1 | 4) {
        result.push(UnsupportedSubnetType);
    }
    if evidence.halted {
        result.push(HaltedSource);
    }
    if evidence.signing {
        result.push(SigningSource);
    }
    if evidence.rental && evidence.subnet_type == 1 {
        result.push(RentalSource);
    }
    match evidence.enabled {
        None => result.push(FeatureEvidenceUnavailable),
        Some(false) => result.push(FeatureDisabled),
        Some(true) => {}
    }
    if let Some(dkg) = payload.initial_dkg_subnet_id {
        if dkg == payload.source_subnet_id
            || !subnet_id(dkg)
            || evidence
                .listed_subnets
                .is_some_and(|list| !list.contains(&dkg))
        {
            result.push(InvalidInitialDkgSubnet);
        } else if evidence.listed_subnets.is_none() {
            result.push(InitialDkgEvidenceUnavailable);
        }
    }
    match evidence.migration_subnets {
        None => result.push(MigrationEvidenceUnavailable),
        Some(migrating) if migrating.contains(&payload.source_subnet_id) => {
            result.push(MigrationConflict)
        }
        Some(_) => {}
    }
    result
}

fn canister_index(id: Principal) -> Option<u64> {
    let bytes = id.as_slice();
    let (index, suffix) = bytes.split_first_chunk::<8>()?;
    (suffix == [1, 1]).then(|| u64::from_be_bytes(*index))
}

fn range_indexes(ranges: &[CanisterRange]) -> Option<Vec<(u64, u64)>> {
    ranges
        .iter()
        .map(|range| {
            let start = canister_index(range.start)?;
            let end = canister_index(range.end)?;
            (start <= end).then_some((start, end))
        })
        .collect()
}

fn routing_findings(
    destination: &[CanisterRange],
    source: Option<&[CanisterRange]>,
) -> Vec<SplitFinding> {
    use SplitFinding::*;
    if destination.is_empty() {
        return vec![EmptyDestinationRanges];
    }
    if destination.len() > 256 {
        return vec![MalformedDestinationRanges];
    }
    let Some(mut destination) = range_indexes(destination) else {
        return vec![MalformedDestinationRanges];
    };
    let ordered = destination.is_sorted();
    destination.sort_unstable();
    if destination.windows(2).any(|pair| pair[0].1 >= pair[1].0) {
        return vec![OverlappingDestinationRanges];
    }
    // The pinned Registry checks subset containment on the supplied order before
    // reconstructing CanisterIdRanges. An unordered vector is not review-ready.
    if !ordered {
        return vec![UnsortedDestinationRanges];
    }
    let Some(source) = source
        .filter(|ranges| !ranges.is_empty() && ranges.len() <= 2048)
        .and_then(range_indexes)
        .filter(|ranges| {
            ranges.is_sorted() && !ranges.windows(2).any(|pair| pair[0].1 >= pair[1].0)
        })
    else {
        return vec![RoutingEvidenceUnavailable];
    };
    if !destination
        .iter()
        .all(|&(start, end)| source.iter().any(|&(lo, hi)| lo <= start && end <= hi))
    {
        return vec![UnhostedDestinationRanges];
    }
    let count = |ranges: &[(u64, u64)]| {
        ranges
            .iter()
            .map(|&(start, end)| u128::from(end) - u128::from(start) + 1)
            .sum::<u128>()
    };
    if count(&destination) == count(&source) {
        return vec![AllSourceRangesMigrated];
    }
    vec![]
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    fn principal(index: u8) -> Principal {
        let mut raw = [0; 29];
        raw[0] = index;
        raw[28] = 2;
        Principal::from_slice(&raw)
    }

    fn range(start: u64, end: u64) -> CanisterRange {
        let id = |index: u64| {
            let mut raw = [1; 10];
            raw[..8].copy_from_slice(&index.to_be_bytes());
            Principal::from_slice(&raw)
        };
        CanisterRange {
            start: id(start),
            end: id(end),
        }
    }

    fn preparation(id: u64, source: Principal, add: Vec<Principal>) -> SplitPreparation {
        SplitPreparation {
            evidence: ProposalEvidence {
                id,
                observation: id,
                observed_at_nanos: 1,
                raw_hash: [1; 32],
                payload_hash: [2; 32],
                decoder: "synthetic".into(),
                function: 31,
                lifecycle_status: 1,
                proposed_at_seconds: None,
                executed_at_seconds: None,
            },
            pin: 66961,
            incoming_assignments: add
                .iter()
                .map(|id| (*id, SplitIncomingAssignment::RegisteredUnassigned))
                .collect(),
            action: MembershipAction::Change {
                subnet: source,
                add,
                remove: vec![],
            },
        }
    }

    #[test]
    fn one_projected_parent_drives_both_child_comparisons() {
        let source = principal(30);
        let original: Vec<_> = (1..=13).map(principal).collect();
        let preparation = [
            preparation(1, source, (14..=16).map(principal).collect()),
            preparation(2, source, (17..=20).map(principal).collect()),
            preparation(3, source, (21..=26).map(principal).collect()),
        ];
        let destination: Vec<_> = (14..=26).map(principal).collect();
        let payload = SplitSubnet {
            source_subnet_id: source,
            destination_node_ids: destination.clone(),
            destination_canister_ranges: vec![range(4, 5)],
            initial_dkg_subnet_id: None,
        };
        let nodes = BTreeMap::new();
        let operators = BTreeMap::new();
        let data_centers = BTreeMap::new();
        let topology = TopologyEvidence {
            nodes: &nodes,
            operators: &operators,
            data_centers: &data_centers,
        };
        let prerequisites = || SplitPrerequisites {
            subnet_type: 1,
            halted: false,
            signing: false,
            rental: false,
            enabled: Some(true),
            listed_subnets: Some(std::slice::from_ref(&source)),
            source_ranges: None,
            migration_subnets: Some(&[]),
        };
        let report = compare_split(
            &payload,
            &original,
            66961,
            &preparation,
            &topology,
            prerequisites(),
        );
        assert_eq!(report.observed_parent, original);
        assert!(
            report
                .observed_partition_findings
                .contains(&SplitFinding::ParentDoesNotContainDestination)
        );
        assert_eq!(
            report
                .projected_stages
                .iter()
                .map(|(_, nodes)| nodes.len())
                .collect::<Vec<_>>(),
            [16, 20, 26]
        );
        assert!(report.partition_findings.is_empty());
        assert_eq!(
            report.prerequisite_findings,
            [SplitFinding::RoutingEvidenceUnavailable]
        );
        let remaining = report.remaining.unwrap();
        let moving = report.destination.unwrap();
        assert_eq!(remaining.baseline, moving.baseline);
        assert_eq!(remaining.selected.members, original);
        assert_eq!(moving.selected.members, destination);
        assert_eq!(remaining.selected.distances.unknown_nodes, 13);
        for distribution in remaining.baseline.distributions.values() {
            assert_eq!(
                distribution
                    .greater_than_one_third
                    .as_ref()
                    .unwrap()
                    .nodes_required,
                9
            );
            assert_eq!(
                distribution
                    .fault_budget_plus_one
                    .as_ref()
                    .unwrap()
                    .nodes_required,
                9
            );
        }
        assert_eq!(
            compare_membership(&topology, &report.parent, &original, 1).selected,
            remaining.selected
        );
        let later = compare_split(
            &payload,
            &report.parent,
            66962,
            &[],
            &topology,
            prerequisites(),
        );
        assert!(later.projected_stages.is_empty());
        assert_eq!(later.observed_parent.len(), 26);
        let wrong_pin = compare_split(
            &payload,
            &original,
            66962,
            &preparation,
            &topology,
            prerequisites(),
        );
        assert!(
            wrong_pin
                .partition_findings
                .contains(&SplitFinding::IncompatiblePreparation(1))
        );
        assert!(wrong_pin.remaining.is_none() && wrong_pin.destination.is_none());
        let mut conflict = preparation;
        conflict[1].incoming_assignments[0].1 = SplitIncomingAssignment::Conflicting;
        let conflict = compare_split(
            &payload,
            &original,
            66961,
            &conflict,
            &topology,
            prerequisites(),
        );
        assert!(
            conflict
                .partition_findings
                .contains(&SplitFinding::PreparationAssignmentConflict(2))
        );
        assert!(conflict.remaining.is_none() && conflict.destination.is_none());
    }

    #[test]
    fn rejects_invalid_partition_and_qualifies_missing_checks() {
        use SplitFinding::*;
        let parent = [principal(1), principal(2)];
        assert!(partition(&parent, &[principal(3)]).contains(&ParentDoesNotContainDestination));
        assert!(partition(&parent, &[parent[0], parent[0]]).contains(&DuplicateDestination));
        assert!(partition(&parent, &parent).contains(&UnequalPartition));
        assert!(partition(&parent, &[]).contains(&InvalidDestination));
        assert!(partition(&[parent[0]; 2], &parent[..1]).contains(&InvalidParent));
        let source = principal(4);
        let payload = SplitSubnet {
            source_subnet_id: source,
            destination_node_ids: vec![parent[0]],
            destination_canister_ranges: vec![],
            initial_dkg_subnet_id: Some(source),
        };
        let evidence = SplitPrerequisites {
            subnet_type: 2,
            halted: true,
            signing: true,
            rental: false,
            enabled: None,
            listed_subnets: None,
            source_ranges: None,
            migration_subnets: Some(&[source]),
        };
        let findings = prerequisite_findings(&payload, &evidence);
        for finding in [
            UnsupportedSubnetType,
            HaltedSource,
            SigningSource,
            InvalidInitialDkgSubnet,
            FeatureEvidenceUnavailable,
            MigrationConflict,
            SourceRosterUnavailable,
        ] {
            assert!(findings.contains(&finding), "{finding:?}");
        }
    }

    #[test]
    fn pinned_routing_validates_payload_distinct_from_missing_shards() {
        use SplitFinding::*;
        let source = [range(1, 8), range(11, 18)];
        assert!(routing_findings(&[range(2, 4), range(12, 13)], Some(&source)).is_empty());
        assert_eq!(
            routing_findings(&source, Some(&source)),
            [AllSourceRangesMigrated]
        );
        assert_eq!(
            routing_findings(&[range(8, 11)], Some(&source)),
            [UnhostedDestinationRanges]
        );
        assert_eq!(
            routing_findings(&[range(1, 6), range(6, 8)], None),
            [OverlappingDestinationRanges]
        );
        assert_eq!(
            routing_findings(&[range(6, 8), range(2, 3)], None),
            [UnsortedDestinationRanges]
        );
        assert_eq!(
            routing_findings(&[range(8, 7)], None),
            [MalformedDestinationRanges]
        );
        assert_eq!(
            routing_findings(&[range(1, 4)], None),
            [RoutingEvidenceUnavailable]
        );
        assert_eq!(routing_findings(&[], None), [EmptyDestinationRanges]);
    }
}
