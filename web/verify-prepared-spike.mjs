import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { IDL, idlLabelToId } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';
import { verifyPreparedSnapshot } from './prepared-spike-proof.mjs';
import { idlFactory } from './src/reviewer.did.js';

const directory = process.argv[2] ?? '.local/proposal-overview';
const read = name => readFile(join(directory, name));
const [wire, rootKey, id] = await Promise.all([
  read('prepared-read.didbin'), read('prepared-root.der'), read('prepared-canister.txt'),
]);
const schema = IDL.Record({ snapshot_bytes: IDL.Vec(IDL.Nat8), certificate: IDL.Opt(IDL.Vec(IDL.Nat8)) });
const [reply] = IDL.decode([schema], wire);
const options = {
  bytes: reply.snapshot_bytes,
  certificate: reply.certificate[0],
  canister: Principal.fromText(id.toString().trim()),
  rootKey,
};
assert.deepEqual(await verifyPreparedSnapshot(options), options.bytes);
const mismatched = new Uint8Array(options.bytes);
mismatched[mismatched.length - 1] ^= 1;
await assert.rejects(verifyPreparedSnapshot({ ...options, bytes: mismatched }), /certified digest/);
await assert.rejects(verifyPreparedSnapshot({ ...options, canister: Principal.anonymous() }));
const [snapshot] = IDL.decode([IDL.Record({
  proposal: IDL.Opt(IDL.Nat64), result: IDL.Opt(IDL.Vec(IDL.Nat8)),
})], options.bytes);
const response = idlFactory({ IDL }).fieldsAsObject().review_on_demand.retTypes[0]
  .alternativesAsObject[idlLabelToId('Ok')].fieldsAsObject;
const [, , review] = IDL.decode([
  IDL.Nat16, IDL.Record({ governance: IDL.Principal, registry: IDL.Principal }),
  response[idlLabelToId('outcome')].alternativesAsObject[idlLabelToId('Ok')], response[idlLabelToId('receipts')],
], snapshot.result[0]);
assert.deepEqual(review.report.manifest.proposals.map(row => row.id), snapshot.proposal);
assert.deepEqual(review.review_context, []);
assert.ok(review.report.manifest.registry_version > 0n);
const subnets = review.report.scenarios[0].subnets;
assert.equal(subnets.length, 1);
assert.equal(subnets[0][1].baseline.member_count, 50);
assert.equal(subnets[0][1].after_steps[0][0].member_count, 50);
console.log('Prepared snapshot certificate and pinned Membership result verified. Modified bytes and wrong canister rejected.');
