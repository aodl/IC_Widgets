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
