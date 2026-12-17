import { countryLabel, countryToken } from './country-presentation.js';
import { dashboardLink } from './dashboard.js';
import { shortIds } from './detail-model.js';
import { assignmentStatus } from './node-evidence.js';
import { el, styled } from './view.js';

export function nodeDetails(evidence, { showIdentifier = true } = {}) {
  const { node, version, state, observedAt, revision, assignment } = evidence;
  const status = assignmentStatus(evidence);
  const assignments = {
    inconsistent: 'Inconsistent assignment observations',
    absent: 'Node record absent at this pin',
    subnet: ['Observed consensus subnet · ', dashboardLink('subnet', assignment.consensus[0])],
    boundary: 'Registered API Boundary Node',
    unassigned: 'Registered and unassigned',
    incomplete: 'Assignment not established by the supplied evidence.',
  };
  const registrations = {
    registered: 'Node record present',
    absent: 'Node record absent at this pin',
    unavailable: 'Node record unavailable',
    unchecked: 'Registration evidence not supplied',
  };
  const identifier = Object.assign(el('input'), { type: 'text', readOnly: true, value: node.id });
  identifier.addEventListener('focus', () => identifier.select());
  const country = countryToken(node.region);
  const boundary = { present: 'Role record present', absent: 'Role record absent',
    unavailable: 'Role record unavailable', unchecked: 'Role record not supplied' };
  const fields = [
    ['Registration', registrations[node.registration]],
    ['Observed consensus membership', assignment.consensus.length
      ? assignment.consensus.map(id => el('div', dashboardLink('subnet', id))) : undefined],
    ['API Boundary role evidence', boundary[assignment.boundary]],
    ['Consensus coverage', assignment.checked + (assignment.listed === undefined
      ? ' checked · total listed scope unavailable' : ' of ' + assignment.listed + ' listed subnets checked')],
    ['Data-centre owner', node.owner || node.centerIssue],
    ['Node operator', node.operatorId ? el('code', node.operatorId) : node.nodeIssue],
    ['Registered region', node.region],
    ['Registered coordinates', node.point ? node.point.lat + ', ' + node.point.lon : node.locationIssue],
    ['Evidence revision', el('code', revision)],
  ];
  const labels = { current: 'Current Registry observation', observed: 'Observed Registry evidence',
    historical: 'Historical Registry evidence', projected: 'Projected roster context' };
  return styled('section', 'node-evidence',
    styled('p', 'hint', labels[state] + ' · Registry ' + version + (observedAt ? ' · ' + observedAt : '')),
    el('p', assignments[status]),
    el('p', node.dc ? dashboardLink('center', node.dc) : 'Data centre unavailable', ' · ',
      countryLabel(country, node.centerIssue ?? 'Location unavailable')),
    el('p', 'Provider · ', node.provider ? dashboardLink('provider', node.provider) : (node.operatorIssue || 'Unavailable')),
    showIdentifier ? el('label', 'Node principal', identifier) : null,
    el('details', el('summary', 'Registration details and evidence'),
      el('dl', fields.map(([label, value]) => el('div', el('dt', label), el('dd', value || 'Unavailable'))))));
}

export function nodeInspection(members, project, { label = member => member.dc, select } = {}) {
  if (!members.length) return null;
  const labels = shortIds(members.map(member => member.id));
  const nodes = new Map(members.map(member => [member.id, member]));
  const picker = el('select', Object.assign(el('option', 'Choose a node'), { value: '' }),
    members.map(member => Object.assign(el('option', [labels.get(member.id), label(member)].filter(Boolean).join(' · ')),
      { value: member.id })));
  picker.setAttribute('aria-label', 'Node');
  const card = el('div');
  card.setAttribute('aria-live', 'polite');
  picker.addEventListener('change', () => {
    const member = nodes.get(picker.value);
    const evidence = member ? project(member) : undefined;
    const connected = select?.(evidence);
    card.replaceChildren(...(evidence && !connected ? [nodeDetails(evidence)] : []));
  });
  return el('details', el('summary', 'Inspect a node'), el('label', 'Node', picker), card);
}
