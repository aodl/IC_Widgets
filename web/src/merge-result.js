import { branch, option } from './view.js';
import { membershipTopology, metrics, registeredDistribution, registeredShare } from './detail-model.js';

export const mergeTopologyLabels = ['Source before', 'Destination before and result'];
const dimensions = ['Operator', 'Provider', 'DataCenter', 'RegisteredOwner', 'RegisteredCountry', 'RegisteredContinent'];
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

export function mergeProfile(data) {
  if (!data.merge || !data.bracket || !data.pin || data.source === data.destination) return undefined;
  const validRoster = subnet => subnet?.members.length && new Set(subnet.members).size === subnet.members.length;
  const destination = data.subnets.find(subnet => subnet.id === data.destination);
  if (!validRoster(destination)) return undefined;
  const input = data.subnets.find(subnet => subnet.id === data.source);
  const source = validRoster(input) ? input : undefined;
  const states = [topology(data, source), topology(data, destination)];
  const grouped = dimensions.map(key => ({ label: metrics[key].plural,
    values: states.map(state => registeredDistribution(
      state?.distributions.find(([tag]) => branch(tag) === key)?.[1], state?.member_count)),
  })).filter(({ values }) => values.some(Boolean));
  const measure = value => value ? (value.groups ?? 'Unavailable') + ' · threshold ' + value.nodes : missing;
  const rows = grouped.flatMap(({ label, values }) => {
    const cell = project => values.map((value, index) => value ? project(value, states[index].member_count) : missing);
    return [
      [label + ' · distinct groups', ...cell(({ unknown, groups }) => countLabel(groups.length, unknown))],
      [label + ' · largest known group', ...cell(({ largest, largestShare, unknown }) => largest === undefined
        ? missing : countLabel(largest, unknown) + ' (' + largestShare + ')')],
      [label + ' · coverage', ...cell(({ unknown }, total) => (total - unknown) + ' recorded · ' + unknown + ' unresolved')],
      [label + ' · groups over one third', ...cell(({ oneThird }) => measure(oneThird))],
      [label + ' · groups at fault-budget threshold', ...cell(({ faultBudget }) => measure(faultBudget))],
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
  const distributions = grouped.map(({ label, values }) => ({ label, rows: values.flatMap((value, index) => value ?
    value.groups.map(({ label: group, count }) => [mergeTopologyLabels[index], group,
      share(count, states[index].member_count, value.unknown)]) : []) }));
  const summary = 'If the routing instruction executes successfully, the destination’s existing '
    + destination.members.length + '-node committee would host both workloads. The destination committee and its registered topology stay the same.';
  return { destination, source, summary, rows, distributions, states };
}

export function mergeTopologyView({ states }) {
  const [source, destination] = states;
  if (source && destination) return {
    topology: membershipTopology(source, destination, { labels: mergeTopologyLabels, neutral: true }),
    options: { before: mergeTopologyLabels[0], after: mergeTopologyLabels[1] },
  };
  const state = source ?? destination;
  if (!state) return undefined;
  return {
    topology: membershipTopology(state, state, { single: true }),
    options: { state: mergeTopologyLabels[source ? 0 : 1] },
    missing: mergeTopologyLabels[source ? 1 : 0],
  };
}
