import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { IDL } from '@icp-sdk/core/candid';
import { analyzeFirewall, firewallHash, simulateFirewall } from './firewall-analysis.js';
import { inspectFirewall } from './firewall-evidence.js';

const original = JSON.parse(await readFile(new URL('./firewall-recorded-145100.json', import.meta.url)));
const rule = (comment, fields) => ({ comment, action: 1, ipv4_prefixes: [], ipv6_prefixes: ['2001:db8::/64'], ports: [443], ...fields });
const names = rows => rows.map(({ rule }) => rule.comment);

test('signed recorded #145100 raw sources reproduce the reported 6-to-7 append and scoped matches', async () => {
  const result = await inspectFirewall(original);
  assert.equal(result.limitation, undefined);
  assert.equal(result.registry.version, 59067n);
  assert.equal(result.registry.entries.length, 6);
  assert.equal(result.comparison.after.length, 7);
  assert.deepEqual(result.instruction.positions, [6]);
  assert.equal(result.comparison.resultHash, 'D72C727E524AF4FAAD574C377A46C1E1C82F9930ABFDCF02358134D5DB1B253F');
  assert.equal(result.comparison.matched, true);
  assert.deepEqual(result.comparison.permissions.map(row => [row.address, row.port, row.comparison]), [
    ['2600:c00:2:100::/64', 9090, 'New scoped allowance'],
    ['2001:4c08:2003:b09::/64', 9090, 'Repeats listed allowance'],
    ['2602:fb2b::/36', 9090, 'Repeats listed allowance'],
  ]);
});

test('the certified ordering produces the same scoped explanation and refuses unavailable rule references', async () => {
  const { comparison } = await inspectFirewall(original);
  const projection = { order: [...Array.from({ length: 6 }, (_, Retained) => ({ Retained })), { Inserted: 0 }],
    baseline_hash: Buffer.from(comparison.baselineHash, 'hex'), result_hash: Buffer.from(comparison.resultHash, 'hex') };
  const prepared = await inspectFirewall(original, { Ok: projection });
  assert.equal(prepared.comparison.resultHash, comparison.resultHash);
  assert.deepEqual(prepared.comparison.permissions, comparison.permissions);
  const rejected = await inspectFirewall(original, { Ok: { ...projection, order: [{ Retained: 6 }] } });
  assert.match(rejected.limitation, /outside the baseline/);
  assert.equal(rejected.comparison, undefined);
  const unavailable = await inspectFirewall(original, { Err: 'Unsupported Firewall projection.' });
  assert.equal(unavailable.limitation, 'Unsupported Firewall projection.');
  assert.equal(unavailable.comparison, undefined);
});

test('a missing final observation, inconsistent pin and altered receipt cannot produce a verified comparison', async () => {
  for (const modified of [{ final: undefined }, { registry: '1' }, { receipts: [] }]) {
    const report = await inspectFirewall({ ...original, ...modified });
    assert.ok(report.limitation);
    assert.equal(report.comparison, undefined);
  }
});


test('execution during the bracket retains the original observation without accepting the before-state', async () => {
  const [reply] = IDL.decode([IDL.Unknown], Buffer.from(original.final, 'hex'));
  const label = '_' + Array.from('status').reduce((id, letter) => (Math.imul(223, id) + letter.charCodeAt(0)) >>> 0, 0) + '_';
  reply[0][label] = 4;
  const final = Buffer.from(IDL.encode([reply.type()], [reply])).toString('hex');
  const result = await inspectFirewall({ ...original, final });
  assert.equal(result.initial.state, 1);
  assert.equal(result.final.state, 4);
  assert.match(result.limitation, /not bracketed/);
  assert.equal(result.comparison, undefined);
});

test('each mutation handles repeated positions in upstream order and keeps entire rules', () => {
  const baseline = ['a', 'b', 'c', 'd'].map(name => rule(name));
  const changes = [rule('first', { user: 'user', direction: 2, ports: [80] }), rule('second')];
  assert.deepEqual(names(simulateFirewall(baseline, { operation: 'Add', positions: [2, 2], rules: changes })),
    ['a', 'b', 'first', 'second', 'c', 'd']);
  assert.deepEqual(names(simulateFirewall(baseline, { operation: 'Remove', positions: [1, 1, 3], rules: [] })), ['a']);
  const result = simulateFirewall(baseline, { operation: 'Update', positions: [0, 0], rules: changes });
  assert.deepEqual(names(result), ['second', 'b', 'c', 'd']);
  assert.equal(result[0].rule.user, undefined);
  assert.equal(result[0].rule.direction, undefined);
  assert.deepEqual(result[0].rule.ports, [443]);
});

test('empty records differ from missing; invalid bounds, enum, CIDR and mismatched lengths are rejected', async () => {
  assert.equal(await firewallHash([]), 'E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855');
  const empty = { operation: 'Add', positions: [0], rules: [rule('added')] };
  assert.deepEqual(names(simulateFirewall([], empty)), ['added']);
  for (const invalid of [{ positions: [-1] }, { positions: [1] }, { positions: [0, 0] },
    { rules: [rule('bad', { action: 99 })] }, { rules: [rule('bad', { ipv6_prefixes: ['2001:db8::/129'] })] }]) {
    assert.throws(() => simulateFirewall([], { ...empty, ...invalid }));
  }
});

test('an identical result can overwrite a different baseline and a deny overlap remains visible', async () => {
  const instruction = { operation: 'Update', positions: [0], rules: [rule('replacement')] };
  const deny = rule('deny', { action: 2, ipv6_prefixes: ['2001:db8::/48'] });
  const a = await analyzeFirewall(instruction, { entries: [rule('old'), deny] });
  const b = await analyzeFirewall(instruction, { entries: [rule('other'), deny] });
  assert.equal(a.resultHash, b.resultHash);
  assert.notEqual(a.baselineHash, b.baselineHash);
  assert.deepEqual(a.permissions[0].conflictingIndices, [1]);
});
