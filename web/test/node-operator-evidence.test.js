import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nodeOperatorEvidence, projectedOperatorRemoval } from '../src/node-operator-evidence.js';

const id = text => ({ toText: () => text });

test('operator removal keeps positive references separate from incomplete inventory', () => {
  const row = {
    accepted: true,
    final_proposal: [{}],
    original_operators: [
      [id('operator-1'), { state: { Registered: { provider: 'provider-1' } } }],
      [id('operator-2'), { state: { Registered: { provider: 'provider-2' } } }],
      [id('operator-3'), { state: { Absent: null } }],
      [id('operator-4'), { state: { Unavailable: 'Source failed' } }],
    ],
    operator_nodes: [[
      { node: id('unassigned-node'), state: { Registered: [id('operator-1')] } },
      { node: id('cloud-engine-node'), state: { Registered: [id('operator-1')] } },
      { node: id('missing-node'), state: { Missing: null } },
      { node: id('unavailable-node'), state: { Unavailable: null } },
    ]],
  };
  const lookup = id => nodeOperatorEvidence(row, id);
  assert.deepEqual(lookup('operator-1').references, ['unassigned-node', 'cloud-engine-node']);
  assert.equal(projectedOperatorRemoval(row, lookup('operator-1')), 'Retained because a registered node references it');
  assert.equal(projectedOperatorRemoval(row, lookup('operator-2')), 'Unresolved because complete NodeRecord coverage is unavailable');
  assert.equal(projectedOperatorRemoval(row, lookup('operator-3')), 'Already absent');
  assert.equal(projectedOperatorRemoval(row, lookup('operator-4')), 'Unresolved because the operator record is unavailable');
  assert.equal(projectedOperatorRemoval({ ...row, accepted: false }, lookup('operator-3')), 'Unresolved at the observed basis');
});
