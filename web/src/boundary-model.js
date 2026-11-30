import { countryComparison } from './country-presentation.js';
import { compositionDimensions, compositionRows, distanceSummary, memberEvidence } from './detail-model.js';
import { branch, option, principal } from './view.js';

const indexed = rows => new Map(rows.map(([id, row]) => [typeof id === 'string' ? id : principal(id), [id, row]]));
const distributions = state => new Map(state.distributions.map(([group, distribution]) => [branch(group), distribution]));

export function boundaryModel(pool, comparison, step) {
  const { baseline, selected } = comparison;
  const rawByNode = indexed(pool.nodes);
  const nodes = indexed(pool.nodes.map(([id, row]) => [id, row.Present
    ? { Present: { ...row.Present, value: row.Present.value.metadata } } : row]));
  const evidence = { Nodes: nodes, Operators: indexed(pool.operators), DataCenters: indexed(pool.data_centers) };
  const added = new Set(selected.added.map(principal));
  const removed = new Set(selected.removed.map(principal));
  const roles = indexed(pool.roles);
  const configured = new Map((step?.configured_versions ?? []).map(([id, version]) => [principal(id), version]));
  const members = [...new Set([...baseline.members, ...selected.members].map(principal))].map(id => {
    const row = memberEvidence(evidence, id, added.has(id) ? 'Added' : removed.has(id) ? 'Removed' : 'Retained', { work: 'settled' });
    const raw = rawByNode.get(id)?.[1].Present?.value;
    const priorVersion = roles.get(id)?.[1].Present?.value;
    return { ...row, label: id, priorVersion, domain: option(raw?.domain ?? []), address: option(raw?.http ?? []), ipv4: option(raw?.ipv4 ?? []),
      version: configured.get(id) ?? priorVersion };
  });
  const before = distributions(baseline), after = distributions(selected);
  const dimensions = compositionDimensions(before, after);
  const countries = countryComparison(compositionRows(before, after), dimensions.find(item => item.key === 'RegisteredCountry'));
  return { members, dimensions, countries, distances: distanceSummary(baseline.distances, selected.distances),
    beforeCount: baseline.member_count, selectedCount: selected.member_count };
}
