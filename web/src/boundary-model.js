import { countryComparison } from './country-presentation.js';
import { compositionDimensions, compositionRows, distanceSummary, memberEvidence, metricDelta } from './detail-model.js';
import { boundaryConfiguration } from './boundary-configuration.js';
import { branch, option, principal } from './view.js';

const indexed = rows => new Map(rows.map(([id, row]) => [typeof id === 'string' ? id : principal(id), [id, row]]));
const distributions = state => new Map(state.distributions.map(([group, distribution]) => [branch(group), distribution]));

export function boundaryMembers(pool) {
  const rawByNode = indexed(pool.nodes);
  const nodes = indexed(pool.nodes.map(([id, row]) => [id, row.Present
    ? { Present: { ...row.Present, value: row.Present.value.metadata } } : row]));
  const evidence = { Nodes: nodes, Operators: indexed(pool.operators), DataCenters: indexed(pool.data_centers) };
  const roles = indexed(pool.roles ?? []);
  return [...rawByNode.keys()].map(id => {
    const row = memberEvidence(evidence, id, 'Retained', { work: 'settled' });
    const raw = rawByNode.get(id)[1].Present?.value;
    const priorVersion = roles.get(id)?.[1].Present?.value;
    return { ...row, label: id, priorVersion, configurationKnown: !!raw,
      domain: option(raw?.domain ?? []), address: option(raw?.http ?? []), ipv4: option(raw?.ipv4 ?? []),
      version: priorVersion };
  });
}

export function boundaryIncomingCoverage(pool, members) {
  const coverage = option(pool.assignments ?? []);
  if (!coverage) return undefined;
  const registered = new Set(members.filter(node => node.role === 'Added' && node.configurationKnown).map(node => node.id));
  return { listed: coverage.listed, checked: coverage.checked, assignments: coverage.assignments.map(([id, value]) => {
    const node = principal(id);
    return [node, 'ConsensusSubnet' in value ? { OtherSubnet: principal(value.ConsensusSubnet) }
      : 'CheckedAbsent' in value && registered.has(node) ? { RegisteredUnassigned: null } : { Incomplete: null }];
  }) };
}

export function boundaryModel(pool, comparison, step, scenarios = []) {
  const { baseline, selected } = comparison;
  const added = new Set(selected.added.map(principal));
  const removed = new Set(selected.removed.map(principal));
  const chosen = new Set([...baseline.members, ...selected.members].map(principal));
  const references = new Set([...chosen, ...scenarios.flatMap(scenario => scenario.steps)
    .flatMap(row => row.issues.length ? [] : (option(row.comparison)?.selected.members ?? []).map(principal))]);
  const configured = new Map((step?.configured_versions ?? []).map(([id, version]) => [principal(id), version]));
  const all = boundaryMembers(pool);
  const members = all.filter(row => chosen.has(row.id)).map(row => ({ ...row,
    role: added.has(row.id) ? 'Added' : removed.has(row.id) ? 'Removed' : 'Retained',
    version: configured.get(row.id) ?? row.priorVersion,
  }));
  const coverage = option(pool.assignments ?? []);
  const configurationFindings = boundaryConfiguration(members, coverage && coverage.checked === coverage.listed
    && coverage.assignments.every(([, assignment]) => 'CheckedAbsent' in assignment));
  const before = distributions(baseline), after = distributions(selected);
  const dimensions = compositionDimensions(before, after);
  const countries = countryComparison(compositionRows(before, after), dimensions.find(item => item.key === 'RegisteredCountry'));
  return { members, referenceMembers: all.filter(row => references.has(row.id)), configurationFindings,
    assignmentCoverage: boundaryIncomingCoverage(pool, members),
    dimensions, countries, distances: distanceSummary(baseline.distances, selected.distances),
    beforeCount: baseline.member_count, selectedCount: selected.member_count };
}

// Packages captured before descriptive thresholds were emitted have no saved
// coefficient. Reconstruct it offline from the verified, pinned member records.
export function retainedBoundaryDimensions(dimensions, members, before, after) {
  const groupLabels = {
    RegisteredContinent: member => geographyLabel(member, 0),
    RegisteredCountry: member => geographyLabel(member, 1),
    DataCenter: member => member.dc,
    RegisteredOwner: member => member.owner,
    Provider: member => member.provider,
    Operator: member => member.operatorId,
  };
  return dimensions.map(row => {
    if (row.thresholds?.some(Number.isInteger)) return row;
    const label = groupLabels[row.key];
    if (!label) return row;
    const values = [before, after].map(ids => {
      if (!ids.size) return {};
      const threshold = Math.floor(ids.size / 3) + 1;
      const counts = new Map();
      for (const id of ids) {
        const member = members.get(id);
        const key = member && label(member);
        if (!key) return { threshold };
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      let sum = 0;
      const index = [...counts.values()].sort((a, b) => b - a).findIndex(count => (sum += count) >= threshold);
      return { threshold, coefficient: index + 1 };
    });
    return { ...row, thresholds: values.map(value => value.threshold),
      coefficient: metricDelta(...values.map(value => value.coefficient)) };
  });
}

function geographyLabel(member, index) {
  const labels = member.region?.split(',');
  return labels?.length >= 2 ? labels[index].trim() : undefined;
}
