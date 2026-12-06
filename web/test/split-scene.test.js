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

test('split discovery preserves a typed relationship in JSON-safe publication evidence', async () => {
  const { reviewCheckSummary } = await import('../src/review-checks.js');
  const { publicationInteractions } = await import('../src/review-markdown.js');
  const source = Principal.fromUint8Array(Uint8Array.of(1));
  const node = Principal.fromUint8Array(Uint8Array.of(2));
  const proposal = (id, fn) => ({ id, function: [fn], lifecycle: { Open: null }, observed_at: 9n,
    target_subnet: [source], motion: false, topic: 8 });
  const observation = (id, other, role, otherRole, fn) => ({ response: { outcome: { Ok: {
    coverage: { oldest_listed: [], issues: [] }, complete: false, proposals: [proposal(other, fn)],
    matches: [{ proposal: id, other, node, requested_role: { [role]: null }, other_role: { [otherRole]: null } }],
  } } } });
  const fromSplit = reviewCheckSummary([], undefined, observation(12n, 11n, 'NewSubnetMember', 'Incoming', 31),
    source.toText()).interactions;
  assert.equal(fromSplit.state, 'incomplete');
  assert.equal(JSON.parse(JSON.stringify(fromSplit)).findings[0].proposal, '11');
  assert.match(publicationInteractions(fromSplit).join(' '), /Proposal #11.*would add the node to the source subnet/);
  const fromMembership = reviewCheckSummary([], undefined, observation(11n, 12n, 'Incoming', 'NewSubnetMember', 56)).interactions;
  assert.match(publicationInteractions(fromMembership).join(' '), /Proposal #12.*allocates this node to the new subnet/);
  assert.match(publicationInteractions(fromMembership).join(' '), /wasn’t able to complete all checks/);
});
