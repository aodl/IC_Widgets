import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Principal } from '@icp-sdk/core/principal';
import { readSplitMapScene, readMapScene } from '../src/composed-scope.js';
import { memberEvidence } from '../src/detail-model.js';
import { splitScenes } from '../src/split-inspector.js';
import { splitReplayMarkdown } from '../src/split-replay.js';

test('both split scenes carry an independent result identity and clear together', () => {
  const evidence = { Nodes: new Map(), Operators: new Map(), DataCenters: new Map() };
  const member = index => ({
    ...memberEvidence(evidence, Principal.fromUint8Array(Uint8Array.of(index, 2)).toText(),
      'Retained', { work: 'settled' }),
    label: 'Synthetic member ' + index,
  });
  const scene = splitScenes({
    caseSha256: 'a'.repeat(64), basis: 'projected', pin: '66961',
    comparison: { parent: { count: 2 }, remaining: { metrics: { count: 1 }, members: [member(1)] },
      destination: { metrics: { count: 1 }, members: [member(2)] } },
  });
  assert.equal(Object.hasOwn(member(1), 'point'), true);
  assert.deepEqual(scene, JSON.parse(JSON.stringify(scene)));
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

test('forum links replace exact local split images while the package Markdown retains both paths', async () => {
  const { splitForumMarkdown, splitMapName } = await import('../src/split-replay.js');
  const { verifyLedger } = await import('../src/publication-preparation.js');
  const data = { id: '145276', pin: '66961', basis: 'projected' };
  const names = ['remaining', 'destination'].map(key => splitMapName(data, key));
  const images = ['Remaining subnet', 'New subnet'].map((title, i) =>
    '![' + title + ', projected basis](' + names[i] + ')').join('\n');
  const link = 'https://x.com/example/status/42';
  const forum = splitForumMarkdown(data, images, { remaining: link, destination: link + '/photo/2' });
  assert.match(forum, /View the remaining subnet map/);
  assert.match(forum, /status\/42\/photo\/2/);
  assert.ok(names.every(name => images.includes(name) && !forum.includes(name)));
  assert.throws(() => splitForumMarkdown(data, images, { remaining: 'https://unrelated.example/status/42' }), /Invalid publication URL/);
  const value = { proposal: '145276', subnet: Principal.fromUint8Array(Uint8Array.of(1)).toText(),
    caseSha256: 'a'.repeat(64), forumReply: 'https://forum.dfinity.org/t/example/23/4',
    splitMaps: { remaining: { url: link, sha256: 'b'.repeat(64) }, destination: { url: link, sha256: 'c'.repeat(64) } } };
  assert.deepEqual(verifyLedger([value])[0].splitMaps, value.splitMaps);
  assert.throws(() => verifyLedger([{ ...value, splitMaps: { remaining: value.splitMaps.remaining } }]), /two exact map associations/);
});

test('publication keeps separate coefficient columns when the measures differ', () => {
  const state = (descriptive, consensus) => ({
    count: 1, distances: { known: 1 },
    dimensions: [{ dimension: 'country', distinct: 1, largest: 1, unknown: 0, descriptive, consensus }],
  });
  const member = Principal.fromUint8Array(Uint8Array.of(1)).toText();
  const measure = { threshold: 1, coefficient: 1 };
  const data = {
    id: '145276', pin: '66969', source: member, basis: 'observed', observedParent: [member],
    sourceConfig: { subnetType: 1, signingKeys: 0 }, projectedStages: [], observedPartitionFindings: [],
    partitionFindings: [], prerequisiteFindings: [], destinationRanges: [],
    comparison: { parent: state(measure, measure), remaining: { metrics: state(measure, measure), members: [] },
      destination: { metrics: state(measure, { threshold: 2, coefficient: 1 }), members: [] } },
  };
  assert.match(splitReplayMarkdown(data), /Descriptive coefficient \/ maximum \| Consensus coefficient \/ maximum/);
});
