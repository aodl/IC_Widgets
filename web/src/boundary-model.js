import { countryComparison } from './country-presentation.js';
import { compositionDimensions, compositionRows, distanceSummary, memberEvidence } from './detail-model.js';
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
    assignmentCoverage: coverage && { listed: coverage.listed, checked: coverage.checked },
    dimensions, countries, distances: distanceSummary(baseline.distances, selected.distances),
    beforeCount: baseline.member_count, selectedCount: selected.member_count };
}
