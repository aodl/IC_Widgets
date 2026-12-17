import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memberEvidence } from '../src/detail-model.js';

test('node projections preserve absent, unavailable and unexamined registration evidence', () => {
  const scope = { Operators: new Map(), DataCenters: new Map() };
  for (const [record, registration] of [
    [undefined, 'unchecked'],
    [{ Missing: null }, 'absent'],
    [{ Unavailable: { reason: 'source rejected' } }, 'unavailable'],
    [{ Present: { value: { operator: [] } } }, 'registered'],
  ]) {
    scope.Nodes = new Map(record ? [['node', ['node', record]]] : []);
    const row = memberEvidence(scope, 'node', 'Retained', { work: 'settled' });
    assert.equal(row.registration, registration);
    assert.equal(row.point, undefined);
    assert.equal(row.provider, undefined);
  }
});

import { Principal } from '@icp-sdk/core/principal';
import { assignmentStatus, nodeEvidence, nodeOutput, observedRoster, readNodeEvidence } from '../src/node-evidence.js';

const id = number => Principal.fromUint8Array(Uint8Array.from([number, 1])).toText();
const nodeId = id(7);
const subnet = id(8);
const basis = { version: 67282, revision: 'accepted/67282', state: 'historical' };
const evidence = assignment => nodeEvidence({ id: nodeId, registration: 'registered' }, basis, assignment);

test('only complete consensus coverage and authoritative Boundary absence establish unassigned', () => {
  const complete = { consensus: [], boundary: 'absent', checked: 129, listed: 129 };
  assert.equal(assignmentStatus(evidence(complete)), 'unassigned');
  for (const incomplete of [{ checked: 128 }, { listed: undefined }, { boundary: 'unavailable' }, { boundary: 'unchecked' }]) {
    assert.equal(assignmentStatus(evidence({ ...complete, ...incomplete })), 'incomplete');
  }
  assert.equal(assignmentStatus(evidence({ ...complete, boundary: 'present' })), 'boundary');
  assert.equal(assignmentStatus(evidence({ ...complete, consensus: [subnet], boundary: 'present' })), 'inconsistent');
  assert.equal(assignmentStatus(evidence({ ...complete, consensus: [subnet, id(9)] })), 'inconsistent');
  assert.equal(assignmentStatus(nodeEvidence({ id: nodeId, registration: 'absent' }, basis, observedRoster(subnet))), 'inconsistent');
});

test('a hypothetical roster cannot supply observed membership; typed evidence binds the pin and revision', () => {
  const projected = nodeEvidence({ id: nodeId, registration: 'registered' }, { ...basis, state: 'projected' });
  assert.equal(assignmentStatus(projected), 'incomplete');
  const observed = evidence(observedRoster(subnet));
  assert.equal(assignmentStatus(observed), 'subnet');
  const ready = nodeOutput(observed);
  assert.equal(readNodeEvidence(ready), observed);
  assert.equal(nodeOutput(undefined).kind, 'waiting');
  for (const bad of [{ ...ready, revision: 'other' }, { ...ready, value: { ...observed, version: '0' } },
    { ...ready, value: { ...observed, assignment: { ...observed.assignment, listed: 0 } } }]) {
    assert.throws(() => readNodeEvidence(bad), /declared scope/);
  }
});
