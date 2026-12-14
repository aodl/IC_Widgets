import { Principal } from '@icp-sdk/core/principal';
import { memberEvidence } from './detail-model.js';
import { option, principal, time } from './view.js';

export const nodeEvidenceProfile = Object.freeze({ id: 'urn:ic-widgets:node-evidence', major: 1 });
const properties = ['dc', 'provider', 'operatorId', 'owner', 'region', 'nodeIssue', 'operatorIssue', 'centerIssue', 'locationIssue'];
const states = ['observed', 'historical', 'projected', 'current'];

export function nodeEvidence(member, { version, revision, observedAt, state }, assignment) {
  const node = { id: member.id, registration: member.registration ?? 'unchecked' };
  for (const key of properties) {
    if (member[key]) node[key] = member[key].slice(0, 240);
  }
  if (member.point) node.point = member.point;
  return {
    node, version: String(version), revision, observedAt, state,
    assignment: assignment ?? { consensus: [], boundary: 'unchecked', checked: 0 },
  };
}

export function observedRoster(subnet) {
  return { consensus: [subnet], boundary: 'unchecked', checked: 1 };
}

export function assignmentStatus({ node, assignment }) {
  const { consensus, boundary, listed, checked } = assignment;
  const positive = consensus.length > 0 || boundary === 'present';
  if (consensus.length > 1 || (consensus.length && boundary === 'present')
      || (node.registration === 'absent' && positive)) return 'inconsistent';
  if (node.registration === 'absent') return 'absent';
  if (consensus.length) return 'subnet';
  if (boundary === 'present') return 'boundary';
  if (node.registration === 'registered' && boundary === 'absent' && listed > 0 && checked === listed) return 'unassigned';
  return 'incomplete';
}

export function nodeOutput(evidence) {
  return evidence
    ? { kind: 'ready', profile: nodeEvidenceProfile, revision: evidence.revision, value: evidence }
    : { kind: 'waiting', message: 'Select a node in the subnet roster.' };
}

function canonical(value) {
  if (typeof value !== 'string' || value.length > 65) return false;
  try {
    return Principal.fromText(value).toText() === value;
  } catch {
    return false;
  }
}
const count = value => Number.isInteger(value) && value >= 0 && value <= 2_048;

export function readNodeEvidence(input) {
  const { value } = input;
  const { node, version, revision, assignment, state, observedAt } = value ?? {};
  const { consensus, boundary, checked, listed } = assignment ?? {};
  const boundedText = (value, limit) => typeof value === 'string' && value.length <= limit;
  if (input.kind !== 'ready' || input.profile?.id !== nodeEvidenceProfile.id || input.profile.major !== 1
      || !node || !canonical(node.id) || !boundedText(version, 20) || !/^[1-9][0-9]*$/.test(version)
      || BigInt(version) > 0xffff_ffff_ffff_ffffn || !boundedText(revision, 320) || !revision || input.revision !== revision
      || !states.includes(state) || (observedAt !== undefined && !boundedText(observedAt, 80))
      || !['registered', 'absent', 'unavailable', 'unchecked'].includes(node.registration)
      || !properties.every(key => node[key] === undefined || boundedText(node[key], 240))
      || !['provider', 'operatorId'].every(key => node[key] === undefined || canonical(node[key]))
      || (node.point !== undefined && (!Number.isFinite(node.point?.lat) || Math.abs(node.point.lat) > 90
        || !Number.isFinite(node.point.lon) || Math.abs(node.point.lon) > 180))
      || !Array.isArray(consensus) || consensus.length > 4 || !consensus.every(canonical)
      || new Set(consensus).size !== consensus.length || !count(checked)
      || consensus.length > checked || (listed !== undefined && (!count(listed) || checked > listed))
      || !['present', 'absent', 'unavailable', 'unchecked'].includes(boundary)) {
    throw new Error('The supplied node evidence does not match its declared scope.');
  }
  return value;
}

export function currentNodeEvidence(response, requestedId) {
  const result = response.outcome.Ok;
  const version = option(response.registry_version);
  const [assignment] = result.rows;
  if (!version || result.rows.length !== 1 || principal(assignment.id) !== requestedId) {
    throw new Error('The node response does not match the requested principal.');
  }
  const indexed = rows => new Map(rows.map(([id, record]) => [id.toText?.() ?? id, [id, record]]));
  const evidence = { Nodes: indexed(result.nodes), Operators: indexed(result.operators), DataCenters: indexed(result.data_centers) };
  const node = memberEvidence(evidence, requestedId, 'Retained', { work: 'settled' });
  return nodeEvidence(node, {
    version, revision: version + '/' + response.usage.started_at + '/' + requestedId,
    observedAt: time(response.usage.finished_at), state: 'current',
  }, {
    consensus: assignment.consensus.map(principal),
    boundary: assignment.boundary.Present ? 'present' : assignment.boundary.Unavailable ? 'unavailable' : 'absent',
    checked: result.checked_subnets, listed: option(result.listed_subnets),
  });
}
