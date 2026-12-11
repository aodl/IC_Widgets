import { branch, option } from './view.js';
import { registeredShare } from './detail-model.js';

const labels = { Operator: 'Operators', Provider: 'Providers', DataCenter: 'Data centres',
  RegisteredOwner: 'Data-centre owners', RegisteredCountry: 'Countries', RegisteredContinent: 'Continents' };
const idText = value => value?.toText?.() ?? value?.__principal__;
const missing = 'Unavailable from retained evidence';
const countLabel = (count, incomplete) => (incomplete ? '≥' : '') + count;
const share = (count, total, incomplete) => countLabel(count, incomplete)
  + ' (' + registeredShare(count, total, incomplete) + ')';
const topology = (data, subnet) => {
  if (!subnet || String(data.technical?.registry_version?.[0]) !== data.pin) return undefined;
  const row = data.technical?.outcome?.Ok?.subnets?.find(row => idText(row.subnet) === subnet.id);
  const state = row?.topology?.[0];
  if (!state || state.member_count !== subnet.members.length || state.members.length !== subnet.members.length
      || state.members.some((member, index) => idText(member) !== subnet.members[index])) return undefined;
  return state;
};

function distribution(state, dimension) {
  const row = state?.distributions.find(([key]) => branch(key) === dimension)?.[1];
  if (!row) return undefined;
  const groups = row.groups.map(([group, count]) => [group.RegisteredLabel ?? idText(group.Principal), count])
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b));
  return { row, groups };
}

export function mergeProfile(data) {
  if (!data.merge || !data.bracket || !data.pin || data.source === data.destination) return undefined;
  const validRoster = subnet => subnet?.members.length && new Set(subnet.members).size === subnet.members.length;
  const destination = data.subnets.find(subnet => subnet.id === data.destination);
  if (!validRoster(destination)) return undefined;
  const input = data.subnets.find(subnet => subnet.id === data.source);
  const source = validRoster(input) ? input : undefined;
  const states = [topology(data, source), topology(data, destination)];
  const dimensions = Object.entries(labels).map(([key, label]) => ({ key, label,
    values: states.map(state => distribution(state, key)),
  })).filter(({ values }) => values.some(Boolean));
  const measure = (row, key) => {
    const value = option(row?.[key] ?? []);
    if (!value) return missing;
    const count = option(value.groups_to_reach);
    return (count === undefined || row.unknown ? 'Unavailable' : String(count)) + ' · threshold ' + value.nodes_required;
  };
  const rows = dimensions.flatMap(({ label, values }) => {
    const cell = project => values.map((value, index) => value ? project(value, states[index].member_count) : missing);
    return [
      [label + ' · distinct groups', ...cell(({ row, groups }) => countLabel(groups.length, row.unknown))],
      [label + ' · largest known group', ...cell(({ row }, total) => row.largest.length ? share(row.largest[0], total, row.unknown) : missing)],
      [label + ' · coverage', ...cell(({ row }, total) => (total - row.unknown) + ' recorded · ' + row.unknown + ' unresolved')],
      [label + ' · groups over one third', ...cell(({ row }) => measure(row, 'greater_than_one_third'))],
      [label + ' · groups at fault-budget threshold', ...cell(({ row }) => measure(row, 'fault_budget_plus_one'))],
    ];
  });
  const distances = states.map(state => state?.distances);
  if (distances.some(Boolean)) {
    const cell = field => distances.map(row => {
      const metres = option(row?.[field] ?? []);
      return metres === undefined ? missing : (metres / 1000).toLocaleString('en', { maximumFractionDigits: 1 }) + ' km';
    });
    rows.push(['Registered location pairs', ...distances.map(row => row ? row.valid_pairs + ' of ' + row.total_pairs : missing)],
      ['Shortest registered distance', ...cell('minimum_metres')], ['Mean registered distance', ...cell('mean_metres')],
      ['Longest registered distance', ...cell('maximum_metres')]);
  }
  const distributions = dimensions.map(({ label, values }) => ({ label, rows: values.flatMap((value, index) => value ?
    value.groups.map(([group, count]) => [index === 0 ? 'Source before' : 'Destination before and result', group,
      share(count, states[index].member_count, value.row.unknown)]) : []) }));
  const summary = 'If the routing instruction executes successfully, the destination’s existing '
    + destination.members.length + '-node committee would host both workloads. The destination committee and its registered topology stay the same.';
  return { destination, source, summary, rows, distributions };
}
