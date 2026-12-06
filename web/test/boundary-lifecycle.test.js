import assert from 'node:assert/strict';
import test from 'node:test';
import { boundaryLifecycleObservation } from '../src/terminal-outcome.js';

const ids = ['145096', '145097'];
const initial = ids.map((id, i) => ({ id, function: 43 + i, payloadSha256: '0' + i, lifecycle: 1 }));
const proposal = (i, status, executed = []) => ({
  id: BigInt(ids[i]), function: initial[i].function, payload_hash: Uint8Array.of(i),
  lifecycle_status: status, observed_at_nanos: 1_000_000_000n, executed_at_seconds: executed,
});
const reply = (...rows) => ({ Ok: { outcome: { Ok: rows } } });

test('saved Boundary selections display current Governance lifecycle independently of original evidence', () => {
  for (const [status, label] of [[1, 'Open'], [2, 'Rejected'], [3, 'Adopted'], [4, 'Executed'], [5, 'Failed']]) {
    const pendingAndTerminal = reply(proposal(1, status), proposal(0, 1));
    assert.match(boundaryLifecycleObservation(pendingAndTerminal, ids, initial),
      new RegExp('^#145096 Open at .*#145097 ' + label + ' at '));
  }
  assert.match(boundaryLifecycleObservation(reply(proposal(0, 3, [1n]), proposal(1, 3)), ids, initial),
    /^#145096 Executed at .*#145097 Adopted at /);
  assert.deepEqual(initial.map(row => row.lifecycle), [1, 1]);
});

test('Boundary lifecycle rejects incomplete, changed or unknown observations as a unit', () => {
  const first = proposal(0, 1), second = proposal(1, 1);
  for (const bad of [
    reply(first), reply(first, first), reply(first, { ...second, function: 43 }),
    reply(first, { ...second, payload_hash: Uint8Array.of(9) }), reply(first, proposal(1, 0)),
    { Err: 'busy' }, { Ok: { outcome: { Err: { Deadline: null } } } },
  ]) assert.throws(() => boundaryLifecycleObservation(bad, ids, initial), /Lifecycle evidence/);
});
