export function preparedResultSummary(data) {
  const { review, split, operation, boundary, firewall, administration } = data;
  if (review) {
    const changes = (review.report.scenarios[0]?.subnets ?? []).flatMap(([id, scope]) => {
      const result = scope.after_steps[0]?.[0];
      return result ? [id.toText().slice(0, 5) + ' · ' + scope.baseline.member_count + ' → ' + result.member_count
        + ' members · +' + result.added.length + ' / −' + result.removed.length] : [];
    });
    return { changes, limitation: 'Registry ' + review.report.manifest.registry_version + ' · '
      + review.listed_subnets + ' of ' + (review.total_listed_subnets[0] ?? 'an unknown number of') + ' listed subnets checked.' };
  }
  if (split?.data.comparison) {
    const { observedParent, comparison, basis, pin } = split.data;
    const parent = basis === 'projected'
      ? observedParent.length + ' observed → ' + comparison.parent.count + ' after preparation'
      : comparison.parent.count + ' observed parent members';
    return { changes: [parent + ' → ' + comparison.remaining.members.length + ' + ' + comparison.destination.members.length],
      limitation: 'Registry ' + pin + (basis === 'projected' ? ' · Conditional on the recorded preparation sequence.' : ' · Projected split.') };
  }
  if (operation?.merge) {
    const members = operation.subnets.find(row => row.id === operation.destination)?.members.length;
    return { changes: members === undefined ? [] : [operation.source.slice(0, 5) + ' routes → '
      + operation.destination.slice(0, 5) + ' · ' + members + ' retained destination members'],
    limitation: 'Registry ' + operation.pin + ' · Incomplete routing inventory'
      + (operation.overlaps?.length ? ' · Routing overlaps recorded.' : '.') };
  }
  if (operation?.requested) {
    const supplied = Object.values(operation.requested).filter(value => value !== undefined).length;
    return { changes: [supplied + ' supplied configuration ' + (supplied === 1 ? 'field' : 'fields')],
      limitation: 'Registry ' + operation.pin + ' · Registered flags do not establish operational readiness.' };
  }
  if (boundary) return { changes: ['API Boundary role-pool comparison'], limitation: 'Eligibility and coverage are shown in the result.' };
  if (firewall) return { changes: ['Ordered rule comparison'], limitation: 'The projection applies only to the reviewed Firewall scope.' };
  if (administration) return { changes: ['Registered provider or operator fields'],
    limitation: 'Prepared evidence covers proposal-specified records.' };
}
