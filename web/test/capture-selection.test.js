import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Principal } from '@icp-sdk/core/principal';
import { captureSelection } from '../src/capture-selection.js';
import { inspectionSubjectProfile } from '../src/view-inputs.js';

test('capture selection preserves observed identity and rejects duplicate or noncanonical subjects', () => {
  const subnet = Principal.fromUint8Array(new Uint8Array([19, 22, 29, 2])).toText();
  const proposal = { id: '145052', lifecycle: 'AdoptedPendingExecution', observed: '1796052556637697015', deadline: '1796052856', subnet: subnet };
  const message = proposals => ({ kind: 'ready', profile: inspectionSubjectProfile,
    value: { kind: 'capture-queue', domain: 'subnet', proposals } });
  const selected = value => captureSelection(value, inspectionSubjectProfile, 'subnet');
  assert.deepEqual(selected(message([proposal])), [{ ...proposal, domain: 'subnet' }]);
  assert.throws(() => selected(message([proposal, proposal])), /Invalid/);
  assert.throws(() => selected(message([{ ...proposal, id: '0145052' }])), /Invalid/);
  assert.throws(() => selected(message([{ ...proposal, subnet: subnet.toUpperCase() }])), /Invalid|valid checksum/);
  assert.throws(() => selected(message([{ ...proposal, lifecycle: 'Executed' }])), /Invalid/);
  assert.equal(selected({ ...message([proposal]), profile: { id: inspectionSubjectProfile.id, major: 2 } }), undefined);
});
