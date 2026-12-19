// Development-only measurements of selected native Registry history pages.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Certificate, HttpAgent, IC_ROOT_KEY, lookupResultToBuffer, reconstruct } from '@icp-sdk/core/agent';
import { IDL } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';

const registry = Principal.fromText('rwlgt-iiaaa-aaaaa-aaaaa-cai');
const pin = 67_319;
const nodePrefix = 'node_record_';
const operatorPrefix = 'node_operator_record_';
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

async function measure(agent, since, apply) {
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
    const version = since + index + 1;
    if (version > pin) continue;
    for (const mutation of all(leaf[1], 1)) {
      const key = text.decode(one(mutation, 2));
      const node = key.startsWith(nodePrefix);
      const type = one(mutation, 1, 0n);
      const chunked = all(mutation, 4).length > 0;
      apply?.(key, type, mutation, chunked, version);
      if (node && type === 2n) nodeDeletes++;
      else if (node) nodeWrites++;
      else otherMutations++;
      if (chunked && node) chunkedNodes++;
      if (chunked && !node) chunkedOther++;
    }
  }
  assert.ok(changes.length > 0 && BigInt(since + changes.length) <= head);
  return { since, first: since + 1, last: since + changes.length, head: Number(head), bytes: raw.length,
    queryMs, certifiedAtNs: String(nanos), verifyAndInspectMs: Math.round(performance.now() - start) - queryMs, certificateAgeMs, sha256: digest(raw),
    mutationsThroughPin: { nodeWrites, nodeDeletes, otherMutations, chunkedNodes, chunkedOther } };
}

const proposalIds = [145700, 145701, 145702];
const packageBSource = 'd3b2b5bad81a210eb7f2f2febd3d03ab0f0ff04f';

function retainedTargets() {
  const type = IDL.Record({ node_operators_to_remove: IDL.Vec(IDL.Vec(IDL.Nat8)),
    node_operator_principals_to_remove: IDL.Opt(IDL.Record({ principals: IDL.Vec(IDL.Principal) })) });
  return proposalIds.map(id => {
    const path = `crates/ic-sources/tests/fixtures/remove-node-operators/${id}.didbin`;
    const bytes = execFileSync('git', ['show', `${packageBSource}:${path}`], { cwd: new URL('..', import.meta.url) });
    const [decoded] = IDL.decode([type], Uint8Array.from(bytes));
    const legacy = decoded.node_operators_to_remove;
    const current = decoded.node_operator_principals_to_remove[0];
    assert.ok(!current || !legacy.length, 'Conflicting executable fields');
    const principals = current?.principals ?? legacy.map(bytes => Principal.fromUint8Array(bytes));
    assert.ok(principals.length && principals.every(id => id.toUint8Array().length <= 29));
    return { id, payloadSha256: digest(bytes), operators: principals.map(id => id.toText()) };
  });
}

async function replayOperatorCases(agent) {
  const maxPages = 160;
  const maxBytes = 192 * 1024 * 1024;
  const maxWallMs = 360_000;
  const scopes = retainedTargets();
  const nodes = new Map();
  const operators = new Set();
  const targets = new Set(scopes.flatMap(scope => scope.operators));
  let since = 0, bytes = 0, pages = 0;
  let nodeWrites = 0, nodeDeletes = 0, chunkedNodes = 0;
  const started = performance.now();
  console.log(JSON.stringify({ replay: { pin, maxPages, maxBytes, maxWallMs, scopes } }));

  const apply = (key, type, mutation, chunked, version) => {
    if (key.startsWith(nodePrefix)) {
      const id = key.slice(nodePrefix.length);
      assert.equal(Principal.fromText(id).toText(), id, 'Invalid NodeRecord key at Registry ' + version);
      if (type === 2n) {
        nodes.delete(id);
        nodeDeletes++;
      } else {
        assert.ok([0n, 1n, 4n].includes(type), 'Unknown NodeRecord mutation at Registry ' + version);
        // Keep large values unresolved while they remain active. A later
        // inline replacement or deletion can still establish the final state.
        if (chunked) chunkedNodes++;
        nodes.set(id, chunked ? null : one(one(mutation, 3), 15, new Uint8Array()));
        nodeWrites++;
      }
    } else if (key.startsWith(operatorPrefix)) {
      const id = key.slice(operatorPrefix.length);
      if (!targets.has(id)) return;
      if (type === 2n) operators.delete(id);
      else {
        assert.ok([0n, 1n, 4n].includes(type), 'Unknown NodeOperatorRecord mutation at Registry ' + version);
        operators.add(id);
      }
    }
  };
  while (since < pin && pages < maxPages && bytes + 2 * 1024 * 1024 <= maxBytes
      && performance.now() - started + 20_000 <= maxWallMs) {
    let page;
    try {
      page = await measure(agent, since, apply);
    } catch (error) {
      console.error(JSON.stringify({ incomplete: { coveredThrough: since, pages, bytes, reason: error.message } }));
      process.exitCode = 1;
      return;
    }
    assert.ok(page.head >= pin, 'Certified Registry head below replay pin');
    bytes += page.bytes;
    pages++;
    since = Math.min(page.last, pin);
    console.log(JSON.stringify({ page }));
  }
  const timing = { pin, coveredThrough: since, pages, bytes, elapsedMs: Math.round(performance.now() - started) };
  if (since !== pin) {
    console.log(JSON.stringify({ incomplete: { ...timing, reason: 'Reached replay resource limit' } }));
    process.exitCode = 1;
    return;
  }
  let unresolvedNodeRecords = 0, missingOperator = 0;
  const references = new Map([...targets].map(id => [id, []]));
  for (const [id, operator] of nodes) {
    if (operator === null) unresolvedNodeRecords++;
    else if (!operator.length) missingOperator++;
    else references.get(Principal.fromUint8Array(operator).toText())?.push(id);
  }
  const results = scopes.map(scope => ({ id: scope.id, payloadSha256: scope.payloadSha256,
    operators: scope.operators.map(id => ({ id, operatorRecordPresent: operators.has(id),
      nodeReferences: references.get(id).sort(), outcome: !operators.has(id) ? 'already_absent'
        : references.get(id).length ? 'would_retain' : unresolvedNodeRecords ? 'unresolved' : 'would_delete' })) }));
  console.log(JSON.stringify({ result: { ...timing, liveNodeRecords: nodes.size, nodeWrites, nodeDeletes, chunkedNodes,
    unresolvedNodeRecords, missingOperator, results } }));
}

// Analysis of a recorded stream, separate from certificate verification and
// production admission. Use the full observed page sizes even when the final
// page discloses mutations beyond the review pin.
function measureSuffix(events) {
  const sourceLimit = 4 * 1024 * 1024;
  const recordedAdministrationBytes = 4_490;
  const { pin } = events[0].replay;
  const result = events.at(-1).result;
  assert.ok(Number.isSafeInteger(pin) && pin > 0);
  assert.ok(result?.pin === pin && result.coveredThrough === pin, 'The ledger did not reach its review pin');
  const pages = events.slice(1, -1).map(event => event.page);
  let previous = 0;
  let totalBytes = 0;
  for (const page of pages) {
    assert.equal(page.since, previous, 'The ledger has a missing or repeated range');
    assert.equal(page.first, previous + 1, 'The page starts outside the requested range');
    assert.ok(Number.isSafeInteger(page.last) && page.last >= page.first && page.last <= page.head);
    assert.ok(Number.isSafeInteger(page.bytes) && page.bytes > 0);
    totalBytes += page.bytes;
    previous = page.last;
  }
  assert.equal(pages.length, result.pages);
  assert.equal(totalBytes, result.bytes);
  assert.ok((pages.at(-2)?.last ?? 0) < pin && previous >= pin, 'The final page must be the first to reach the pin');

  // These are page-boundary checkpoints from this exact observation. The
  // digest ledger by itself is insufficient to authenticate a checkpoint.
  const headroom = sourceLimit - recordedAdministrationBytes;
  let suffixBytes = 0;
  let pageCount = 0;
  let earliestFit;
  let immediatelyOlder;
  for (const page of pages.slice().reverse()) {
    suffixBytes += page.bytes;
    pageCount++;
    const row = { checkpoint: page.since, versionsThroughPin: pin - page.since,
      pages: pageCount, suffixBytes, totalWithAdministrationBytes: suffixBytes + recordedAdministrationBytes,
      remainingBytes: headroom - suffixBytes };
    if (row.remainingBytes < 0) {
      immediatelyOlder = row;
      break;
    }
    earliestFit = row;
  }
  return { pin, sourceLimit, recordedAdministrationBytes, earliestFit, immediatelyOlder };
}

const args = process.argv.slice(2);
const replay = args.length === 1 && args[0] === '--replay-operator-cases';
const analyze = args.length === 2 && args[0] === '--analyze-suffix';
const offline = args.length === 2 && args[1] === '--checkpoint-only';
if (!replay && !analyze && args.length !== 1 && !offline) {
  throw new Error('Pass the upstream history file and optional --checkpoint-only, --replay-operator-cases, or --analyze-suffix <ledger>.');
}
const agent = async () => HttpAgent.create({ host: 'https://icp-api.io', retryTimes: 0,
  fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(20_000) }) });
if (analyze) {
  const events = (await readFile(args[1], 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  console.log(JSON.stringify(measureSuffix(events)));
} else if (replay) await replayOperatorCases(await agent());
else {
  const base = checkpoint(await readFile(args[0]));
  assert.equal(base.last, 28_097);
  assert.equal(base.sha256, '0b36c4ca5aca9aad965877add8dc3ea8b25ee18cfa540471314df527389708a0');
  console.log(JSON.stringify({ checkpoint: base }));
  if (!offline) {
    const client = await agent();
    for (const since of [0, base.last, 45_000, 60_000, pin - 1]) {
      const page = await measure(client, since);
      console.log(JSON.stringify({ measuredAt: new Date().toISOString(), page }));
    }
  }
}
