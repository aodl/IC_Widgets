import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decisionLabel, discoveryComplete, discoveryRow } from '../prepared-lifecycle.mjs';

const observedAt = 1_797_247_000_000_000_000n;
const row = (id, status, reward, reviewKind, deadline = 1_797_248_000n) => ({
  id: BigInt(id), decision: [status], review_kind: reviewKind ? [{ [reviewKind]: null }] : [],
  reward_status: reward === undefined ? [] : [reward], observed_at: observedAt, deadline: [deadline],
});

test('executed Membership can still accept votes, and closure requires independent observed facts', () => {
  const old = decisionLabel(1);
  for (const id of [145679, 145680]) {
    assert.equal(discoveryRow(row(id, 4, 1, 'Membership')).decision, 'Executed');
    assert.match(discoveryRow(row(id, 4, 1, 'Membership')).voting, /Accepting votes/);
  }
  assert.equal(old, 'Open');
  assert.match(discoveryRow(row(145679, 4, 2, 'Membership', 1_797_246_999n)).voting, /Voting closed/);
  assert.match(discoveryRow(row(145680, 4, undefined, 'Membership')).voting, /unverified/);
});

test('scans classify the returned executable separately from incomplete discovery', () => {
  for (const [id, family] of [[145693, 'Administration'], [145694, 'Administration'], [145695, 'Membership']]) {
    assert.equal(discoveryRow(row(id, 1, 1, family)).review, family);
  }
  for (const id of [145700, 145701, 145702]) {
    assert.equal(discoveryRow(row(id, 1, 1, 'Unsupported')).support, 'Unsupported proposal type');
  }
  assert.equal(discoveryRow(row(145702, 1, 1)).support, 'Executable action unverified');
  assert.equal(discoveryComplete({ coverage: { pagination_complete: true }, voting_pagination_complete: [false] }), false);
  assert.equal(discoveryComplete({ coverage: { pagination_complete: true }, voting_pagination_complete: [true] }), true);
});
