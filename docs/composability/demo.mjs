import { IDL } from '../../web/node_modules/@icp-sdk/core/lib/esm/candid/index.js';
import { Principal } from '../../web/node_modules/@icp-sdk/core/lib/esm/principal/index.js';
import { connectPrepared, preparedRead, readPreparedReply } from '../../web/prepared-spike-client.mjs';
import { preparedMembershipMaps, mountPreparedMembership } from '../../web/src/prepared-membership-profile.js';
import { nodeEvidence, observedRoster } from '../../web/src/node-evidence.js';
import { nodeDetails, nodeInspection } from '../../web/src/node-details.js';
import { nodeMap } from '../../web/src/map-interaction.js';
import { metricDelta, metrics, membershipTopology, registeredShare } from '../../web/src/detail-model.js';
import { topologyComparison } from '../../web/src/topology-comparison.js';
import { mergeProfile } from '../../web/src/merge-result.js';
import { acceptNexusHost } from '../../web/src/widget-frame.js';
import { el, table, styled } from '../../web/src/view.js';

const host = document.querySelector('#demo');
if (location.pathname === '/embed') {
  acceptNexusHost('http://nexus.localhost:8690', values => {
    host.dataset.connected = String(Object.keys(values).length === 0);
  });
}
const fetchFixture = name => fetch('./fixtures/' + name);
const canisterId = 's34gv-3qaaa-aaaar-qcifa-cai';
const { trust } = await connectPrepared({ host: location.origin, canisterId });
const [wire, split, merge] = await Promise.all([
  fetchFixture('145679.didbin').then(row => row.arrayBuffer()),
  fetchFixture('split-145276.json').then(row => row.json()),
  fetchFixture('merge-145487.json').then(row => row.json()),
]);
const [reply] = IDL.decode([preparedRead], new Uint8Array(wire));
const data = await readPreparedReply(reply, trust, { historical: true });
const maps = preparedMembershipMaps(data);
const [[subnet, result]] = maps;
const [[, { baseline }]] = data.membership.comparisons;
const version = data.review.report.manifest.registry_version;
const incoming = result.changes.find(node => node.role === 'Added');
const membershipEvidence = node => nodeEvidence(node, { version, revision: data.revision, state: 'historical' },
  node.role === 'Added' ? undefined : observedRoster(subnet));
const dispose = [];

function mapFor(label, members) {
  const map = nodeMap({ existing: true });
  map.section.querySelector('h3').textContent = label;
  map.update({ key: label, members });
  dispose.push(map.dispose);
  return styled('div', 'demo-map', map.section);
}

function standalone() {
  const principal = Object.assign(el('input'), { type: 'text', value: incoming.id, required: true });
  const button = Object.assign(el('button', 'Inspect recorded node'), { type: 'button' });
  const status = el('p');
  status.setAttribute('role', 'status');
  const surface = el('div');
  const controls = styled('div', 'node-search', el('label', 'Node principal', principal), button);
  principal.addEventListener('input', () => { surface.replaceChildren(); status.textContent = ''; });
  function inspect() {
    surface.replaceChildren();
    let id;
    try { id = Principal.fromText(principal.value.trim()).toText(); } catch {
      status.textContent = 'Enter a valid node principal.';
      return;
    }
    const node = result.changes.find(candidate => candidate.id === id);
    status.textContent = node ? '' : 'No node evidence for this principal in the recorded case.';
    if (node) surface.append(nodeDetails(membershipEvidence(node), { showIdentifier: false }));
  }
  button.addEventListener('click', inspect);
  principal.addEventListener('keydown', event => {
    if (event.key === 'Enter') inspect();
  });
  return [el('h1', 'Node Details'),
    el('p', 'Inspect the retained records for a node in the #145679 comparison. This preview searches the captured evidence.'),
    controls, status, surface];
}

function registeredSubnet() {
  const members = result.changes.filter(node => node.role !== 'Added').map(node => ({ ...node, role: 'Retained' }));
  const topology = membershipTopology(baseline, baseline);
  return [el('h1', 'Subnet Details'), el('p', 'Historical registered roster · Registry ' + version + ' · ' + members.length + ' nodes'),
    el('p', 'Roster observed during #145679. Performance is an optional, separately observed finite-node view.'),
    nodeInspection(members, membershipEvidence),
    mapFor('Registered node locations', members), topologyComparison(topology, 'Decentralisation of the observed roster', { state: 'Observed roster' })];
}

function splitTopology(parent, child, label) {
  const dimensions = parent.dimensions.flatMap(before => {
    const after = child.dimensions.find(row => row.dimension === before.dimension);
    if (!after) return [];
    const bounds = { beforePartial: !!before.unknown, afterPartial: !!after.unknown };
    const [b, a] = [before, after];
    return [{ key: b.dimension, label: metrics[b.dimension]?.label ?? b.dimension,
      distinct: metricDelta(b.distinct, a.distinct, bounds), largest: metricDelta(b.largest, a.largest, bounds),
      unknown: metricDelta(b.unknown, a.unknown), largestShares: [
        registeredShare(b.largest, parent.count, b.unknown), registeredShare(a.largest, child.count, a.unknown),
      ], coefficient: metricDelta(b.descriptive?.coefficient ?? undefined, a.descriptive?.coefficient ?? undefined),
      thresholds: [b.descriptive?.threshold, a.descriptive?.threshold],
      faultBudgetCoefficient: metricDelta(b.consensus?.coefficient ?? undefined, a.consensus?.coefficient ?? undefined),
      faultBudgetThresholds: [b.consensus?.threshold, a.consensus?.threshold] }];
  });
  return topologyComparison({ dimensions, composition: [] }, label, { before: 'Projected parent', after: 'Result' });
}

function splitView() {
  const parent = split.comparison.parent;
  return [el('h1', 'Split #145276'), el('p', 'Registry ' + split.pin + ' · Observed parent ' + split.observedCount
    + ' nodes · Projected parent ' + parent.count + ' nodes after three preparation stages'),
  styled('div', 'demo-pair', [['remaining', 'Remaining subnet'], ['destination', 'New subnet · ID assigned on execution']].map(([key, label]) => {
    const child = split.comparison[key];
    const members = child.members.map(node => ({ ...node, operatorId: node.operator, owner: node.registeredOwner }));
    return styled('section', 'demo-scoped', el('h2', label), el('p', child.metrics.count + ' projected members'),
      nodeInspection(members, node => nodeEvidence(node, { version: split.pin, revision: split.caseSha256, state: 'projected' })),
      mapFor('Projected committee locations · ' + key, members), splitTopology(parent, child.metrics, 'Decentralisation against the projected parent'));
  }))];
}

function mergeView() {
  const profile = mergeProfile(merge);
  const members = roster => roster.members.map(id => {
    const point = roster.points.find(row => row.id === id);
    return { ...point, id, role: 'Retained', operatorId: point?.operator };
  });
  return [el('h1', 'Merge #145487'), el('p', 'Registry ' + merge.pin + ' · Historical routing evidence · '
    + merge.observedRanges + ' observed source ranges · ' + merge.overlapCount + ' overlap findings'),
    el('p', profile.summary),
    profile.rows.length ? table(['Registered topology', 'Source before', 'Destination before and result'], profile.rows)
      : el('p', 'The retained comparison lacks the topology distributions for these rosters.'),
    styled('div', 'demo-pair', [[profile.destination, 'Destination before and projected host'], [profile.source, 'Source before']].map(([roster, label]) => {
      const nodes = members(roster);
      return styled('section', 'demo-scoped', el('h2', label), el('p', nodes.length + ' registered members'),
        nodeInspection(nodes, node => nodeEvidence(node, { version: merge.pin,
          revision: 'merge/' + merge.id + '/' + merge.pin + '/' + roster.id, state: 'historical' }, observedRoster(roster.id))),
        mapFor('Registered locations · ' + label, nodes));
    }))];
}

function draw() {
  dispose.splice(0).forEach(disposeMap => disposeMap());
  const key = location.hash.slice(1);
  const screens = { node: standalone, subnet: registeredSubnet, split: splitView, merge: mergeView,
    membership: () => {
      const review = mountPreparedMembership(data, maps);
      dispose.push(review.dispose);
      return [el('h1', 'Membership #145679'), el('p', 'Certified historical result · Registry ' + version
        + ' · One of 127 listed subnets checked'), review.section];
    } };
  const view = Object.hasOwn(screens, key) ? key : 'node';
  host.replaceChildren(...screens[view]());
  host.setAttribute('aria-busy', 'false');
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}
addEventListener('hashchange', draw);
draw();
