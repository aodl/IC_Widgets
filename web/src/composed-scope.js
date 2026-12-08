import { Principal } from '@icp-sdk/core/principal';
import { boundaryMapProfile, boundaryPool } from './boundary-scope.js';

export const mapSceneProfile = Object.freeze({ id: 'urn:ic-widgets:map-scene', major: 1 });
export const nodeFilterProfile = Object.freeze({ id: 'urn:ic-widgets:node-filter', major: 1 });

export function hasProfile(value, profile) {
  return value?.profile?.id === profile.id && value.profile.major === profile.major;
}

function ready(profile, revision, value) {
  return { kind: 'ready', profile, revision, value };
}

export const comparisonFilterLabels = Object.freeze({
  'membership-union': 'All related nodes',
  'proposed-membership': 'Proposed',
  'before-membership': 'Existing',
  'changed-membership': 'Added and removed members',
  'incoming-membership': 'Add',
  'outgoing-membership': 'Remove',
  'affected-membership': 'Nodes affected across hypothetical operations',
});
export const maxFilterSize = 256;

export function performanceNodes(selection, requestedScope) {
  if (!selection) return undefined;
  const { nodes } = selection;
  if (selection.kind === 'existing') return nodes.selected;
  switch (requestedScope) {
    case 'membership-union': return [...new Set([...nodes.before, ...nodes.selected])];
    case 'proposed-membership': return nodes.selected;
    case 'before-membership': return nodes.before;
    case 'changed-membership': return [...nodes.incoming, ...nodes.outgoing];
    case 'incoming-membership': return nodes.incoming;
    case 'outgoing-membership': return nodes.outgoing;
    case 'affected-membership': return nodes.affected;
    default: throw new Error('Unsupported Performance scope.');
  }
}

export function performanceMetadata(selection, nodeIds) {
  const { nodes, revision, historySubnets } = selection;
  const roles = new Map([
    ...nodes.selected.map(id => [id, 'Retained']),
    ...nodes.incoming.map(id => [id, 'Added']),
    ...nodes.outgoing.map(id => [id, 'Removed']),
  ]);
  const affected = new Set(nodes.affected);
  return { revision, nodes: nodeIds.map(id => {
    const role = roles.get(id);
    const historySubnet = role === 'Added' && historySubnets?.[id];
    return { id, ...(role && { role }), ...(affected.has(id) && { affected: true }), ...(historySubnet && { historySubnet }) };
  }) };
}

export function composedOutputs(selection, { members, countries }, requestedScope = 'membership-union') {
  const { kind, revision, subnet, registryVersion, label } = selection;
  const { receipts, ...observation } = selection.observation ?? {};
  const scope = kind === 'existing' ? 'existing-membership' : requestedScope;
  const nodeIds = performanceNodes(selection, scope);
  const filter = nodeIds.length <= maxFilterSize ? ready(nodeFilterProfile, revision,
    { subnet, registryVersion, scope, label, nodeIds, comparison: performanceMetadata(selection, nodeIds) })
    : { kind: 'unavailable', retryable: false, reason: 'This finite filter exceeds 256 nodes. Select a narrower scope.' };
  return {
    // A connected consumer receives one exact filter, with the producer's scope label.
    filter,
    scene: ready(mapSceneProfile, revision, JSON.parse(JSON.stringify({
      kind, subnet, registryVersion, label, members, countries, observation, coverage: selection.coverage,
    }))),
  };
}

function canonicalPrincipal(text) {
  return typeof text === 'string' && Principal.fromText(text).toText() === text;
}

function checked(input, profile, checkScope = value => canonicalPrincipal(value.subnet)) {
  const value = input?.value;
  if (input?.kind !== 'ready' || !hasProfile(input, profile) || !value || typeof input.revision !== 'string'
    || !input.revision.length || input.revision.length > 240 || !checkScope(value)
    || typeof value.label !== 'string' || value.label.length > 240 || typeof value.registryVersion !== 'string'
    || !/^\d{1,20}$/.test(value.registryVersion) || BigInt(value.registryVersion) > 18_446_744_073_709_551_615n) {
    throw new Error('Invalid widget evidence.');
  }
  return value;
}

export function readNodeFilter(input) {
  const value = checked(input, nodeFilterProfile);
  if ((value.scope !== 'existing-membership' && !Object.hasOwn(comparisonFilterLabels, value.scope))
    || !Array.isArray(value.nodeIds) || value.nodeIds.length > maxFilterSize
    || new Set(value.nodeIds).size !== value.nodeIds.length || !value.nodeIds.every(canonicalPrincipal)) {
    throw new Error('Invalid finite node filter.');
  }
  const comparison = value.comparison;
  if (comparison !== undefined && (!comparison || comparison.revision !== input.revision
    || !Array.isArray(comparison.nodes) || comparison.nodes.length !== value.nodeIds.length
    || comparison.nodes.some((node, index) => !node || node.id !== value.nodeIds[index]
      || (node.role !== undefined && !['Added', 'Removed', 'Retained'].includes(node.role))
      || (node.affected !== undefined && typeof node.affected !== 'boolean')
      || (node.historySubnet !== undefined && (node.role !== 'Added' || !canonicalPrincipal(node.historySubnet)))
      || (value.scope === 'existing-membership' && node.role && node.role !== 'Retained')
      || (value.scope === 'incoming-membership' && node.role && node.role !== 'Added')
      || (value.scope === 'outgoing-membership' && node.role && node.role !== 'Removed')
      || (value.scope === 'before-membership' && node.role === 'Added')
      || (value.scope === 'proposed-membership' && node.role === 'Removed')
      || (value.scope === 'changed-membership' && node.role === 'Retained')))) {
    throw new Error('Invalid comparison roles for this finite node filter.');
  }
  return value;
}

export function readMapScene(input) {
  return checkedMap(checked(input, mapSceneProfile));
}

export function readBoundaryMapScene(input) {
  return checkedMap(checked(input, boundaryMapProfile, value => value.pool === boundaryPool && !Object.hasOwn(value, 'subnet')));
}

export const splitMapProfile = Object.freeze({ id: 'urn:ic-widgets:split-result-map', major: 1 });
export const splitModeProfile = Object.freeze({ id: 'urn:ic-widgets:split-mode', major: 1 });
export const isSplitMode = input => input?.kind === 'ready' && hasProfile(input, splitModeProfile)
  && input.value === 'subnet-split';

export const reviewModeProfile = Object.freeze({ id: 'urn:ic-widgets:review-mode', major: 1 });
export function readReviewMode(input) {
  if (input?.kind !== 'ready' || !hasProfile(input, reviewModeProfile)) return undefined;
  return ['administration', 'subnet-operations'].includes(input.value) ? input.value : undefined;
}

export function readSplitMapScene(input) {
  return checkedMap(checked(input, splitMapProfile, value => !Object.hasOwn(value, 'subnet')
    && value.kind === 'existing' && /^[a-f0-9]{64}$/.test(value.caseSha256)
    && ['remaining', 'destination'].includes(value.result)
    && ['observed', 'projected'].includes(value.basis)
    && input.revision === value.caseSha256 + '/' + value.result));
}

function checkedMap(value) {
  const { kind, members, countries } = value;
  const roles = kind === 'existing' ? ['Retained'] : ['Added', 'Removed', 'Retained'];
  const validPoint = point => point === undefined || (point && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90
    && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180);
  const validMember = member => member && canonicalPrincipal(member.id) && roles.includes(member.role)
    && typeof member.label === 'string' && validPoint(member.point)
    && ['dc', 'owner', 'region', 'nodeIssue', 'operatorIssue', 'centerIssue', 'locationIssue'].every(key =>
      member[key] === undefined || typeof member[key] === 'string')
    && ['provider', 'operatorId'].every(key => member[key] === undefined || canonicalPrincipal(member[key]));
  if (!['existing', 'comparison'].includes(kind) || !Array.isArray(members) || members.length > 256
    || !members.every(validMember) || new Set(members.map(member => member.id)).size !== members.length
    || !Array.isArray(countries?.groups) || typeof countries.note !== 'string' || !countries.shades
    || Object.values(countries.shades).some(shade => !['neutral', 'increase', 'decrease', 'exit'].includes(shade))
    || !countries.groups.every(group => typeof group?.token === 'string' && typeof group.delta?.text === 'string')) {
    throw new Error('Invalid finite map scene.');
  }
  return value;
}
