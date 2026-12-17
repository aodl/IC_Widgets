// Development-only measurements of selected native Registry history pages.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Certificate, HttpAgent, IC_ROOT_KEY, lookupResultToBuffer, reconstruct } from '@icp-sdk/core/agent';
import { Principal } from '@icp-sdk/core/principal';

const registry = Principal.fromText('rwlgt-iiaaa-aaaaa-aaaaa-cai');
const pin = 67_319;
const nodePrefix = 'node_record_';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const text = new TextDecoder('utf-8', { fatal: true });

function varint(bytes, position) {
  let value = 0n;
  for (let shift = 0n; shift <= 63n && position < bytes.length; shift += 7n) {
    const byte = bytes[position++];
    assert.ok(shift !== 63n || byte <= 1, 'Varint exceeds 64 bits');
    value |= BigInt(byte & 0x7f) << shift;
    if (byte < 0x80) return [value, position];
  }
  throw new Error('Truncated protobuf varint');
}

function* fields(bytes) {
  for (let position = 0; position < bytes.length;) {
    const [tag, start] = varint(bytes, position);
    const field = Number(tag >> 3n);
    position = start;
    assert.ok(field > 0);
    switch (Number(tag & 7n)) {
      case 0: {
        const [value, end] = varint(bytes, position);
        position = end;
        yield [field, value];
        break;
      }
      case 2: {
        const [length, start] = varint(bytes, position);
        assert.ok(length <= BigInt(bytes.length - start), 'Truncated protobuf field');
        position = start + Number(length);
        yield [field, bytes.subarray(start, position)];
        break;
      }
      default: throw new Error('Unexpected protobuf wire type for the sampled message');
    }
  }
}

const all = (bytes, field) => Array.from(fields(bytes)).filter(([number]) => number === field).map(([, value]) => value);
function one(bytes, field, fallback) {
  const values = all(bytes, field);
  assert.ok(values.length < 2, 'Repeated singular field');
  if (!values.length && fallback === undefined) throw new Error('Missing field ' + field);
  return values[0] ?? fallback;
}

function hashTree(bytes, depth = 0) {
  const [[tag, value], ...extra] = fields(bytes);
  assert.ok(!extra.length && depth < 64);
  const child = tag => hashTree(one(value, tag), depth + 1);
  if (tag === 1) return [0];
  if (tag === 2) return [1, child(1), child(2)];
  if (tag === 3) return [2, one(value, 1), child(2)];
  if (tag === 4) return [3, value];
  if (tag === 5 && value.length === 32) return [4, value];
  throw new Error('Unexpected Registry witness node');
}

function* labelledChildren(node) {
  if (node[0] === 1) {
    yield* labelledChildren(node[1]);
    yield* labelledChildren(node[2]);
  } else if (node[0] === 2) yield [node[1], node[2]];
  else assert.ok(node[0] === 0 || node[0] === 4, 'Expected a labelled subtree');
}

function checkpoint(bytes) {
  const base = Number(one(bytes, 1, 0n));
  const entries = all(bytes, 2);
  const live = new Map();
  for (const entry of entries) for (const mutation of all(entry, 1)) {
    const key = text.decode(one(mutation, 1));
    if (!key.startsWith(nodePrefix)) continue;
    const type = one(mutation, 3);
    if (type === 2n) live.delete(key);
    else {
      assert.equal(type, 1n);
      live.set(key, one(mutation, 2));
    }
  }
  const operators = new Set();
  let missingOperator = 0;
  for (const value of live.values()) {
    const operator = one(value, 15, new Uint8Array());
    if (!operator.length) missingOperator++;
    else operators.add(Principal.fromUint8Array(operator).toText());
  }
  return { base, last: base + entries.length, versionCount: entries.length, bytes: bytes.length, sha256: digest(bytes),
    liveNodeRecords: live.size, distinctOperators: operators.size, missingOperator };
}

async function measure(agent, since) {
  const start = performance.now();
  const request = [];
  for (let value = since; value; value = Math.floor(value / 128)) {
    request.push(value % 128 + (value >= 128 ? 128 : 0));
  }
  const response = await agent.query(registry, { methodName: 'get_certified_changes_since',
    arg: Uint8Array.from(request.length ? [8, ...request] : []) });
  assert.equal(response.status, 'replied');
  const queryMs = Math.round(performance.now() - start);
  const raw = Buffer.from(response.reply.arg);
  assert.ok(raw.length <= 2 * 1024 * 1024, 'Sample exceeds probe byte limit');
  const witness = hashTree(one(raw, 1));
  // Copy the protobuf byte slice before CBOR decoding. Verify freshness from
  // the signed time leaf with the offset-aware reader above.
  const certificate = await Certificate.create({ certificate: Uint8Array.from(one(raw, 2)), rootKey: Buffer.from(IC_ROOT_KEY, 'hex'),
    principal: { canisterId: registry }, disableTimeVerification: true });
  const signedTime = lookupResultToBuffer(certificate.lookup_path(['time']));
  assert.ok(signedTime, 'Missing certified time');
  const [nanos, timeEnd] = varint(signedTime, 0);
  assert.equal(timeEnd, signedTime.length);
  const certificateAgeMs = Date.now() - Number(nanos / 1_000_000n);
  assert.ok(certificateAgeMs >= -60_000 && certificateAgeMs <= 120_000, 'Registry certificate outside the live freshness window');
  const root = lookupResultToBuffer(certificate.lookup_path(['canister', registry.toUint8Array(), 'certified_data']));
  assert.ok(root && Buffer.from(root).equals(await reconstruct(witness)), 'Registry witness digest does not match certificate');
  const top = new Map(Array.from(labelledChildren(witness), ([label, subtree]) => [text.decode(label), subtree]));
  const current = top.get('current_version');
  assert.equal(current[0], 3);
  const [head, end] = varint(current[1], 0);
  assert.equal(end, current[1].length);
  const changes = Array.from(labelledChildren(top.get('delta')));
  let nodeWrites = 0, nodeDeletes = 0, otherMutations = 0, chunkedNodes = 0, chunkedOther = 0;
  for (const [index, [label, leaf]] of changes.entries()) {
    assert.equal(label.length, 8);
    assert.equal(Buffer.from(label).readBigUInt64BE(), BigInt(since + index + 1), 'Noncontiguous versions');
    assert.equal(leaf[0], 3);
    if (since + index + 1 > pin) continue;
    for (const mutation of all(leaf[1], 1)) {
      const node = text.decode(one(mutation, 2)).startsWith(nodePrefix);
      const type = one(mutation, 1, 0n);
      const chunked = all(mutation, 4).length > 0;
      if (node && type === 2n) nodeDeletes++;
      else if (node) nodeWrites++;
      else otherMutations++;
      if (chunked && node) chunkedNodes++;
      if (chunked && !node) chunkedOther++;
    }
  }
  assert.ok(changes.length > 0 && BigInt(since + changes.length) <= head);
  return { since, first: since + 1, last: since + changes.length, head: Number(head), bytes: raw.length,
    queryMs, verifyAndInspectMs: Math.round(performance.now() - start) - queryMs, certificateAgeMs, sha256: digest(raw),
    mutationsThroughPin: { nodeWrites, nodeDeletes, otherMutations, chunkedNodes, chunkedOther } };
}

const path = process.argv[2];
const offline = process.argv[3] === '--checkpoint-only';
if (!path || process.argv.length !== (offline ? 4 : 3)) {
  throw new Error('Pass the upstream mainnet_delta_00-6d-c1.pb path and optional --checkpoint-only.');
}
const base = checkpoint(await readFile(path));
assert.equal(base.last, 28_097);
assert.equal(base.sha256, '0b36c4ca5aca9aad965877add8dc3ea8b25ee18cfa540471314df527389708a0');
console.log(JSON.stringify({ checkpoint: base }));
if (!offline) {
  const agent = await HttpAgent.create({ host: 'https://icp-api.io', retryTimes: 0,
    fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(20_000) }) });
  for (const since of [0, base.last, 45_000, 60_000, pin - 1]) {
    const page = await measure(agent, since);
    console.log(JSON.stringify({ measuredAt: new Date().toISOString(), page }));
  }
}
