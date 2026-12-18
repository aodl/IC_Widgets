import { dashboardLink, dashboardUrl } from './dashboard.js';
import { membershipTopology, metrics, registeredDistribution } from './detail-model.js';
import { collapsed, markdownTable } from './review-markdown.js';
import { topologyComparison } from './topology-comparison.js';
import { branch, el, option, table } from './view.js';

const types = { 1: 'Application', 2: 'System', 4: 'Verified application', 5: 'Cloud Engine' };
const principal = id => id.toText();
const identity = value => option(value)?.toText();
const registered = value => value === true ? 'Registered' : value === false ? 'No node record' : 'Unavailable';
const boundary = value => value === true ? 'API Boundary Node' : value === false ? 'No role record' : 'Unavailable';

export function creationReview({ instruction, evidence }, pin, bracket) {
  const members = instruction.members.map(principal);
  const row = bracket && pin && option(evidence);
  const accepted = row && row.topology.member_count === members.length && row.nodes.length === members.length
    && row.nodes.every((node, index) => principal(node.node) === members[index]) ? row : undefined;
  const consensus = [1, 2, 4].includes(instruction.subnet_type);
  const checked = accepted?.checked_subnets;
  const listed = accepted && option(accepted.listed_subnets);
  const complete = listed > 0 && checked === listed;
  const points = accepted && option(accepted.points ?? []);
  return {
    members, type: types[instruction.subnet_type] ?? 'Unrecognised subnet type', consensus,
    requestedId: identity(instruction.requested_subnet_id), dkgSubnet: identity(instruction.initial_dkg_subnet_id),
    ...(points && { points: points
      .filter(([, lat, lon]) => Math.abs(lat) <= 90 && Math.abs(lon) <= 180)
      .map(([id, lat, lon, dc]) => ({ id: principal(id), dc, point: { lat, lon } })) }),
    ...(accepted && { topology: accepted.topology, checked, listed, complete, nodes: accepted.nodes.map(node => ({
      id: principal(node.node), registered: option(node.registered), boundary: option(node.api_boundary),
      subnets: node.observed_subnets.map(principal),
    })) }),
  };
}

export function creationFindings(creation, pin) {
  const { members, type, requestedId, dkgSubnet, topology, consensus, nodes, checked, listed, complete } = creation;
  const outcome = 'The executable proposes a ' + type + ' subnet with ' + members.length + ' nodes.';
  const identity = requestedId ? 'Requested subnet ID ' + requestedId + '.' : 'Initial key generation would produce the subnet ID.';
  const lines = [
    outcome + ' ' + identity + (dkgSubnet ? ' The executable requests initial key generation on subnet ' + dkgSubnet + '.' : ''),
  ];
  if (!topology) {
    lines.push('No bracketed Registry evidence establishes the proposed roster’s registered topology or assignment.');
  } else {
    const other = nodes.filter(node => node.subnets.length).length;
    const roles = nodes.filter(node => node.boundary === true).length;
    const absent = nodes.filter(node => node.registered === false).length;
    const assignment = [
      other && 'Existing consensus membership was observed for ' + other + ' of the proposed nodes.',
      roles && 'A registered API Boundary role was observed for ' + roles + ' of the proposed nodes.',
      absent && 'No pinned registration record was found for ' + absent + ' of the proposed nodes.',
    ];
    if (nodes.some(node => node.subnets.length > 1
      || (node.subnets.length && (node.boundary === true || node.registered === false)))) {
      assignment.push('Some pinned assignment observations are inconsistent. Verify these nodes before execution.');
    }
    lines.push(assignment.filter(Boolean).join(' '));
    lines.push([
      listed === undefined
        ? 'Registry ' + pin + ' supplied ' + checked + ' checked consensus subnet rosters. The full list was unavailable.'
        : 'At Registry ' + pin + ', cached evidence covered ' + checked + ' of ' + listed + ' listed consensus subnets.',
      !complete && 'Unchecked consensus memberships prevent a complete unassigned finding.',
      nodes.some(node => node.registered === undefined || node.boundary === undefined)
        && 'Some node registrations or API Boundary roles could not be established.',
    ].filter(Boolean).join(' '));
    if (!consensus) lines.push('The registered distributions describe the proposed roster. Consensus thresholds are not applied to this subnet type.');
  }
  lines.push('These are proposed nodes. The review does not establish that the subnet was created or is ready to operate.');
  return lines.filter(Boolean);
}

const columns = ['Node', 'Registry registration', 'Observed consensus membership', 'API Boundary role'];
function nodeRows(creation, link) {
  const assignment = row => row.subnets.length ? row.subnets.join(', ')
    : creation.complete ? 'Absent from checked memberships' : 'Unresolved';
  return creation.nodes
    ? creation.nodes.map(row => [link(row.id), registered(row.registered), assignment(row), boundary(row.boundary)])
    : creation.members.map(id => [link(id)]);
}

export function renderCreation(creation) {
  const { topology, consensus } = creation;
  return [
    topology && topologyComparison(membershipTopology(topology, topology, { single: true }),
      'Proposed roster topology', { state: 'Proposed roster', concentration: consensus }),
    el('details', el('summary', 'Proposed node roster'), table(creation.nodes ? columns : ['Node'],
      nodeRows(creation, node => dashboardLink('node', node, node)))),
  ];
}

export function creationMarkdown(creation) {
  const { topology, consensus } = creation;
  const rows = topology?.distributions.flatMap(([key, distribution]) => {
    const dimension = branch(key);
    if (!['Provider', 'RegisteredCountry', 'RegisteredContinent'].includes(dimension)) return [];
    const row = registeredDistribution(distribution, topology.member_count);
    return [[metrics[dimension].plural, (row.unknown ? '≥' : '') + row.groups.length, row.largestShare,
      String(row.unknown), ...(consensus ? [String(row.oneThird?.groups ?? 'Unavailable')] : [])]];
  });
  return [
    rows?.length ? markdownTable({ headers: ['Registered grouping', 'Distinct groups', 'Largest share', 'Unresolved nodes',
      ...(consensus ? ['Groups over one third'] : [])], rows }) : undefined,
    collapsed('Proposed node roster', markdownTable({ headers: creation.nodes ? columns : ['Node'],
      rows: nodeRows(creation, node => ({ text: node, href: dashboardUrl('node', node) })) })),
  ].filter(Boolean);
}
