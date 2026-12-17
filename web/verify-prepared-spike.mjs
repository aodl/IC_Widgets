import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { IC_ROOT_KEY } from '@icp-sdk/core/agent';
import { IDL } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';
import { verifyPreparedSnapshot } from './prepared-spike-proof.mjs';
import { preparedRead, readPreparedCatalogue, readPreparedReply } from './prepared-spike-client.mjs';

const args = process.argv.slice(2);
const historical = args.includes('--historical');
const directory = args.find(arg => arg !== '--historical') ?? '.local/proposal-overview';
const read = name => readFile(join(directory, name));
const [wire, rootKey, id] = await Promise.all([
  read('prepared-read.didbin'), read('prepared-root.der'), read('prepared-canister.txt'),
]);
const [reply] = IDL.decode([preparedRead], wire);
const [catalogueBytes] = reply.catalogue_bytes;
const options = {
  bytes: catalogueBytes ?? reply.snapshot_bytes,
  certificate: reply.certificate[0],
  canister: Principal.fromText(id.toString().trim()),
  rootKey,
  historical,
};
assert.deepEqual(await verifyPreparedSnapshot(options), options.bytes);
const mismatched = new Uint8Array(options.bytes);
mismatched[mismatched.length - 1] ^= 1;
await assert.rejects(verifyPreparedSnapshot({ ...options, bytes: mismatched }), /certified digest/);
await assert.rejects(verifyPreparedSnapshot({ ...options, canister: Principal.anonymous() }));
// The disposable replica has its own trust root. The mainnet root must reject its proof.
const wrongRoot = Buffer.from(IC_ROOT_KEY, 'hex');
assert.notDeepEqual(wrongRoot, rootKey);
await assert.rejects(verifyPreparedSnapshot({ ...options, rootKey: wrongRoot }));
if (catalogueBytes) {
  const catalogue = await readPreparedCatalogue({ ...reply, snapshot_bytes: catalogueBytes }, options, { historical });
  assert.ok(catalogue.rows.length >= 2);
  const altered = new Uint8Array(reply.snapshot_bytes);
  altered[altered.length - 1] ^= 1;
  await assert.rejects(readPreparedReply({ ...reply, snapshot_bytes: altered }, options, { historical }));
}
const { snapshot, review } = await readPreparedReply(reply, options, { historical });
assert.deepEqual(review.report.manifest.proposals.map(row => row.id), snapshot.proposal);
assert.deepEqual(review.review_context, []);
assert.ok(review.report.manifest.registry_version > 0n);
const subnets = review.report.scenarios[0].subnets;
assert.equal(subnets.length, 1);
assert.equal(subnets[0][1].baseline.member_count, 50);
assert.equal(subnets[0][1].after_steps[0][0].member_count, 50);
console.log('Prepared snapshot certificate and pinned Membership result verified. Modified bytes, wrong canister and wrong root rejected.');
