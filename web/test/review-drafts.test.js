import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewDrafts } from '../src/review-drafts.js';

test('a written draft survives more than 12 scenes and is tied to the exact payload and scene', () => {
  const lookup = reviewDrafts();
  const subnet = { toText: () => 'subnet' };
  const context = { subnet, scenario: { id: { A: null } }, index: 1 };
  const report = (id, hash) => ({ manifest: { proposals: [{ id, payload_hash: [hash] }] } });
  const fields = { vote: 'Adopt', summary: '  My original notes.\n', attribution: 'Reviewer' };
  const writer = lookup(report(1n, 1), context);
  Object.assign(writer.draft, fields);
  writer.changed();
  for (let id = 2n; id <= 25n; id++) lookup(report(id, 1), context);
  assert.deepEqual(lookup(report(1n, 1), context).draft, fields);
  assert.deepEqual(lookup(report(1n, 2), context).draft, {});
  assert.deepEqual(lookup(report(1n, 1), { ...context, index: 2 }).draft, {});
  Object.assign(writer.draft, { vote: '', summary: '', attribution: '' });
  writer.changed();
  assert.deepEqual(lookup(report(1n, 1), context).draft, {});
});
