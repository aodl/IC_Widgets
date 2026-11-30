import assert from 'node:assert/strict';
import test from 'node:test';
import { blockmakingSeries, dayNanos, performanceRequests } from '../src/blockmaking.js';
import { publicationMargin } from '../src/review-checks.js';

const node = id => ({ toText: () => id });
const sample = (day, counters) => ({
  timestamp_nanos: BigInt(day) * dayNanos,
  node_metrics: Object.entries(counters).map(([id, [proposed, failed]]) => ({
    node_id: node(id), num_blocks_proposed_total: BigInt(proposed), num_block_failures_total: BigInt(failed),
  })),
});
const series = (samples, start = 0, end = 7) =>
  blockmakingSeries(samples, ['a'], BigInt(start) * dayNanos, BigInt(end) * dayNanos)[0];

test('native deltas retain nat64 precision, sparse timestamps and distinct 7/30-day windows', () => {
  const value = 2n ** 62n;
  const samples = [sample(-23, { a: [value, 4] }), sample(-13, { a: [value + 10n, 4] }),
    sample(0, { a: [value + 17n, 4] }), sample(1, { a: [value + 20n, 5] }),
    sample(3, { a: [value + 26n, 6] }), sample(7, { a: [value + 26n, 6] })];
  const week = series(samples);
  assert.deepEqual(week.intervals.map(row => row.proposed), [3n, 6n, 0n]);
  assert.equal(week.intervals[1].note, 'Multi-day total');
  assert.equal(week.proposed, 9n);
  assert.equal(week.failed, 2n);
  assert.equal(week.rate, 18.18);
  assert.equal(series(samples, -23).proposed, 26n);
});

test('missing rows remain unknown and a demonstrated reset contributes qualified new-generation counts', () => {
  const samples = [sample(0, { a: [42, 10] }), sample(1, {}), sample(2, { a: [44, 10] }),
    sample(3, { a: [50, 11] }), sample(4, {}), sample(5, { a: [3, 1] }),
    sample(6, { a: [1, 0] }), sample(7, { a: [1, 0] })];
  const result = series(samples);
  assert.match(result.intervals[0].issue, /No counter row/);
  const actual = result.intervals.filter(row => row.issue !== 'No counter row in this sample');
  assert.match(actual[0].issue, /continuity unknown/);
  assert.equal(actual[1].proposed, 6n);
  assert.equal(actual[2].partial, true);
  assert.equal(actual[2].proposed, 3n);
  assert.equal(actual[2].failed, 1n);
  assert.match(actual[3].issue, /Incompatible/);
  assert.equal(actual[4].proposed, 0n);
  assert.equal(result.rate, 14.29);
  assert.equal(result.compatibleFailures, 1n);
  assert.equal(series([sample(1, { a: [10, 2] })]).intervals[0].issue, 'Baseline unavailable');
  assert.match(series([sample(-1, { a: [2, 0] }), sample(1, { a: [4, 0] })]).intervals[0].issue, /straddles/);
  assert.equal(series([sample(0, { a: [0, 0] }), sample(1, { a: [0, 0] })]).rate, undefined);
});

test('history uses only selected IDs and deduplicates established incoming subnets', () => {
  const metadata = { nodes: [
    { id: 'add1', role: 'Added', historySubnet: 'prior' },
    { id: 'add2', role: 'Added', historySubnet: 'prior' },
    { id: 'add3', role: 'Added' },
    { id: 'remove', role: 'Removed' },
    { id: 'stay', role: 'Retained' },
    { id: 'outside', role: 'Added', historySubnet: 'outside' },
  ] };
  assert.deepEqual(performanceRequests('selected', ['add1', 'add2', 'add3', 'remove', 'stay'], metadata), {
    requests: [{ subnet: 'selected', nodeIds: ['add3', 'remove', 'stay'] }, { subnet: 'prior', nodeIds: ['add1', 'add2'] }],
    omitted: [],
  });
  assert.deepEqual(performanceRequests('selected', [], metadata), { requests: [], omitted: [] });
});

test('publication describes the 13-node modeled margins without changing the warning boundary', () => {
  assert.equal(publicationMargin(2), '2 additional faults tolerable while incoming nodes catch up.');
  assert.equal(publicationMargin(1), '1 additional fault tolerable while incoming nodes catch up.');
  assert.match(publicationMargin(0), /^No additional faults/);
  assert.equal(publicationMargin(-1), 'The modeled fault budget is already exceeded by 1 fault.');
});

test('compatible intervals yield an observed share despite a boundary gap and daily jitter', () => {
  const next = sample(2, { a: [411107, 9] });
  next.timestamp_nanos += 348_000_000n;
  const result = series([sample(-1, { a: [0, 0] }), sample(1, { a: [1, 1] }), next]);
  assert.match(result.intervals[0].issue, /straddles/);
  assert.equal(result.intervals[1].note, undefined);
  assert.equal(result.compatible, 1);
  assert.equal(result.compatibleFailures, 8n);
  assert.equal(result.rate, 0);
  assert.equal(series([sample(0, { a: [0, 0] }), sample(1, { a: [111960, 276011] })]).rate, 71.14);
  assert.equal(series([sample(0, { a: [0, 0] }), sample(1, { a: [14, 0] })]).compatibleFailures, 0n);
});
