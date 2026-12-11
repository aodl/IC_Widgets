import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preparedResultSummary } from '../prepared-result-summary.mjs';
import { registeredShare } from '../src/detail-model.js';

test('incomplete registered group shares round down at the full-roster denominator', () => {
  assert.equal(registeredShare(3, 7, true), '≥42.8%');
  assert.equal(registeredShare(3, 7, false), '42.9%');
});

test('a projected split preview keeps the observed parent and preparation basis separate', () => {
  const preview = preparedResultSummary({ split: { data: {
    observedParent: Array(13), basis: 'projected', pin: '66961',
    comparison: { parent: { count: 26 }, remaining: { members: Array(13) }, destination: { members: Array(13) } },
  } } });
  assert.deepEqual(preview, {
    changes: ['13 observed → 26 after preparation → 13 + 13'],
    limitation: 'Registry 66961 · Conditional on the recorded preparation sequence.',
  });
});

test('the Merge preview names only the hosting roster and keeps incomplete routing in view', () => {
  const preview = preparedResultSummary({ operation: {
    merge: true, source: 'qj5wi', destination: 'pae4o', pin: '67096',
    subnets: [{ id: 'qj5wi', members: Array(13) }, { id: 'pae4o', members: Array(13) }],
    overlaps: Array(10),
  } });
  assert.deepEqual(preview, {
    changes: ['qj5wi routes → pae4o · 13 retained destination members'],
    limitation: 'Registry 67096 · Incomplete routing inventory · Routing overlaps recorded.',
  });
});
