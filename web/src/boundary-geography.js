import { metricDelta } from './detail-model.js';

export const continents = ['Africa', 'Asia', 'Europe', 'North America', 'Oceania', 'South America'];
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const known = value => typeof value === 'string' && !!value.trim();
const continent = node => {
  const [region, country] = node.region?.split(',') ?? [];
  return country !== undefined && continents.includes(region.trim()) ? region.trim() : 'Unknown';
};

// Matches the registered-coordinate distance calculation in review-engine/topology.rs.
export function distanceMetres(a, b) {
  const radians = Math.PI / 180;
  const latA = a.lat * radians, latB = b.lat * radians;
  const h = Math.sin((latB - latA) / 2) ** 2
    + Math.cos(latA) * Math.cos(latB) * Math.sin((b.lon - a.lon) * radians / 2) ** 2;
  return Math.round(2 * 6_376_500 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h)))));
}

const affiliation = (first, second, field) => !known(first?.[field]) || !known(second?.[field]) ? 'Unknown'
  : first[field] === second[field] ? 'Shared' : 'Different registered labels';

function nearest(reference, state) {
  if (!reference.point || !known(reference.dc) || state.some(node => !node.point || !known(node.dc))) {
    return { coverage: 'Unavailable' };
  }
  const sites = state.map(node => ({ node, metres: distanceMetres(reference.point, node.point) }));
  sites.sort((a, b) => a.metres - b.metres || compare(a.node.dc, b.node.dc) || compare(a.node.id, b.node.id));
  const primary = sites[0];
  if (!primary) return { coverage: 'No registered location' };
  const alternative = sites.find(site => site.node.dc !== primary.node.dc);
  const compact = site => ({ dc: site.node.dc, metres: site.metres });
  return { coverage: 'Complete', primary: compact(primary), alternative: alternative && compact(alternative),
    ...(alternative && { provider: affiliation(primary.node, alternative.node, 'provider'),
      owner: affiliation(primary.node, alternative.node, 'owner') }) };
}

const stateRegion = (state, region) => {
  const rows = state.filter(node => continent(node) === region);
  return { roles: rows.length, sites: new Set(rows.map(node => node.dc).filter(known)).size,
    partial: rows.some(node => !known(node.dc)) };
};

export function boundaryGeography(members, references = members) {
  const states = [members.filter(node => node.role !== 'Added'), members.filter(node => node.role !== 'Removed')];
  const unknown = states.map(state => state.some(node => continent(node) === 'Unknown'));
  const regions = [...continents, ...(unknown.some(Boolean) ? ['Unknown'] : [])].map(region => {
    const [before, after] = states.map(state => stateRegion(state, region));
    const partial = unknown.map(value => value && region !== 'Unknown');
    const notes = [];
    if (before.roles && !after.roles && !partial[1]) notes.push('No registered roles in the proposed state');
    if (after.roles && after.sites === 1 && !after.partial && !partial[1]) notes.push('One represented data centre');
    return { region, roles: metricDelta(before.roles, after.roles, { beforePartial: partial[0], afterPartial: partial[1] }),
      sites: metricDelta(before.sites, after.sites, { beforePartial: partial[0] || before.partial, afterPartial: partial[1] || after.partial }),
      note: notes.join('. ') };
  });
  // One reference per registered site/coordinate pair, including outgoing locations.
  const unique = new Map();
  for (const node of references) {
    const key = node.dc && node.point ? JSON.stringify([node.dc, node.point.lat, node.point.lon]) : node.id;
    if (!unique.has(key)) unique.set(key, node);
  }
  const rows = [...unique.values()].sort((a, b) => compare(a.dc ?? a.id, b.dc ?? b.id)).map(node => ({
    location: node.dc ?? node.id, states: states.map(state => nearest(node, state)),
  }));
  const affected = rows.filter(({ states: [a, b] }) => JSON.stringify(a) !== JSON.stringify(b));
  const worst = field => [0, 1].map(index => {
    const values = rows.map(row => row.states[index]);
    if (!values.length || values.some(value => value.coverage === 'Unavailable')) return 'Unavailable';
    if (values.some(value => !value[field])) return field === 'primary' ? 'No registered location' : 'No alternative';
    return Math.max(...values.map(value => value[field].metres));
  });
  return { regions, rows, affected, worstPrimary: worst('primary'), worstAlternative: worst('alternative') };
}
