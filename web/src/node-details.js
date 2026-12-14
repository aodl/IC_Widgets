import { countryLabel, countryToken } from './country-presentation.js';
import { dashboardLink } from './dashboard.js';
import { shortIds } from './detail-model.js';
import { el, styled } from './view.js';

export function nodeDetails(node, { version, evidenceLabel, observedAt, subnet, comparison = false, showIdentifier = true }) {
  const incoming = comparison && node.role === 'Added';
  const assignment = subnet && !incoming
    ? el('div', node.registration === 'absent' ? 'Inconsistent evidence · ' : null,
      comparison ? 'Observed before the proposal · ' : 'Observed subnet membership · ',
      dashboardLink('subnet', subnet))
    : 'Assignment not established by the supplied evidence.';
  const registration = {
    registered: 'Node record present',
    absent: 'Node record absent at this pin',
    unavailable: 'Node record unavailable',
    unchecked: 'Registration evidence not supplied',
  }[node.registration] ?? 'Registration evidence not supplied';
  const identifier = Object.assign(el('input'), { type: 'text', readOnly: true, value: node.id });
  identifier.addEventListener('focus', () => identifier.select());
  const country = countryToken(node.region);
  const fields = [
    ['Registration', registration],
    ['Consensus assignment', assignment],
    ['Registered country', countryLabel(country, node.centerIssue ?? 'Unavailable')],
    ['Data centre', node.dc ? dashboardLink('center', node.dc) : node.operatorIssue],
    ['Data-centre owner', node.owner || node.centerIssue],
    ['Node operator', node.operatorId ? el('code', node.operatorId) : node.nodeIssue],
    ['Node provider', node.provider ? dashboardLink('provider', node.provider) : node.operatorIssue],
    ['Registered region', node.region],
    ['Registered coordinates', node.point ? node.point.lat + ', ' + node.point.lon : node.locationIssue],
  ];
  return styled('section', 'node-evidence',
    styled('p', 'hint', evidenceLabel + ' · Registry ' + version + (observedAt ? ' · ' + observedAt : '')),
    incoming ? el('p', 'Proposed incoming node. Its projected membership does not establish its registered assignment.') : null,
    showIdentifier ? el('label', 'Node principal', identifier) : null,
    el('dl', fields.map(([label, value]) => el('div', el('dt', label), el('dd', value || 'Unavailable')))));
}

export function nodeInspection(members, context) {
  if (!members.length) return null;
  const labels = shortIds(members.map(member => member.id));
  const nodes = new Map(members.map(member => [member.id, member]));
  const picker = el('select', Object.assign(el('option', 'Choose a node'), { value: '' }),
    members.map(member => Object.assign(el('option', labels.get(member.id)
      + (member.dc ? ' · ' + member.dc : '')
      + (context.comparison && member.role !== 'Retained' ? ' · ' + (member.role === 'Added' ? 'Incoming' : 'Outgoing') : '')),
    { value: member.id })));
  picker.setAttribute('aria-label', 'Node');
  const card = el('div');
  card.setAttribute('aria-live', 'polite');
  picker.addEventListener('change', () => {
    const member = nodes.get(picker.value);
    card.replaceChildren(...(member ? [nodeDetails(member, context)] : []));
  });
  return el('details', el('summary', 'Inspect a node'), el('label', 'Node', picker), card);
}
