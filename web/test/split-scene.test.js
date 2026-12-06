import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Principal } from '@icp-sdk/core/principal';
import { readSplitMapScene, readMapScene } from '../src/composed-scope.js';
import { splitScenes } from '../src/split-inspector.js';

test('both split scenes carry an independent result identity and clear together', () => {
  const member = index => ({ id: Principal.fromUint8Array(Uint8Array.of(index, 2)).toText(),
    role: 'Retained', label: 'Synthetic member ' + index });
  const scene = splitScenes({
    caseSha256: 'a'.repeat(64), basis: 'projected', pin: '66961',
    comparison: { parent: { count: 2 }, remaining: { metrics: { count: 1 }, members: [member(1)] },
      destination: { metrics: { count: 1 }, members: [member(2)] } },
  });
  assert.equal(readSplitMapScene(scene.remaining).members[0].id, member(1).id);
  assert.equal(readSplitMapScene(scene.destination).members[0].id, member(2).id);
  assert.notEqual(scene.remaining.revision, scene.destination.revision);
  assert.throws(() => readSplitMapScene({ ...scene.remaining, revision: scene.destination.revision }), /Invalid widget evidence/);
  assert.throws(() => readMapScene(scene.destination), /Invalid widget evidence/);
  assert.deepEqual(readSplitMapScene({
    ...scene.destination, value: { ...scene.destination.value, members: [] },
  }).members, []);
  assert.deepEqual(Object.values(splitScenes()).map(output => output.kind), ['waiting', 'waiting']);
});
