import assert from 'node:assert/strict';
import test from 'node:test';
import { Principal } from '@icp-sdk/core/principal';
import { boundaryMapProfile, boundaryPool, boundarySubjectProfile, readBoundarySubject } from '../src/boundary-scope.js';
import { readBoundaryMapScene, readMapScene, readNodeFilter } from '../src/composed-scope.js';

const ready = (profile, value) => ({ kind: 'ready', profile, revision: 'test-pin', value });

test('Boundary subjects permit the current pool and exact ordered distinct proposal identities', () => {
  const subject = proposalIds => ready(boundarySubjectProfile, { pool: boundaryPool, proposalIds });
  assert.deepEqual(readBoundarySubject(subject([])), []);
  assert.deepEqual(readBoundarySubject(subject(['44', '43'])), ['44', '43']);
  for (const ids of [['44', '44'], ['043'], ['0'], ['43', '44', '45']]) {
    assert.throws(() => readBoundarySubject(subject(ids)));
  }
  assert.throws(() => readBoundarySubject(ready(boundarySubjectProfile,
    { pool: boundaryPool, proposalIds: [], subnet: 'aaaaa-aa' })));
});

test('the explicit Boundary map scene cannot be read as a subnet scene or finite Performance input', () => {
  const id = Principal.fromUint8Array(new Uint8Array([12, 49])).toText();
  const value = { pool: boundaryPool, kind: 'comparison', registryVersion: '70000', label: 'Registered pool',
    members: [{ id, label: id, role: 'Added' }], countries: { groups: [], shades: {}, note: '' } };
  const scene = ready(boundaryMapProfile, value);
  assert.deepEqual(readBoundaryMapScene(scene), value);
  assert.throws(() => readMapScene(scene));
  assert.throws(() => readNodeFilter(scene));
  assert.throws(() => readBoundaryMapScene(ready(boundaryMapProfile, { ...value, subnet: 'aaaaa-aa' })));
  assert.throws(() => readBoundaryMapScene(ready(boundaryMapProfile, { ...value, kind: 'existing' })));
});
