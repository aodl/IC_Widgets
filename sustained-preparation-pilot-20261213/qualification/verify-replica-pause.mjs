// Run with the Reviewer checkout's web directory as the working directory.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const fromWeb = path => import(pathToFileURL(resolve(path)).href);
const [{ IDL }, { Principal }, { verifyPreparedSnapshot }] = await Promise.all([
  fromWeb('node_modules/@icp-sdk/core/lib/esm/candid/index.js'),
  fromWeb('node_modules/@icp-sdk/core/lib/esm/principal/index.js'),
  fromWeb('prepared-spike-proof.mjs'),
]);
const record = JSON.parse(await readFile(process.argv[2], 'utf8'));
// The SDK Candid reader expects a byte view starting at offset zero.
const bytes = Uint8Array.from(Buffer.from(record.catalogueHex, 'hex'));
// The fixture advances the replica clock to exercise the on-chain deadline.
await verifyPreparedSnapshot({ bytes, certificate: Uint8Array.from(Buffer.from(record.certificateHex, 'hex')),
  canister: Principal.fromText(record.canister), rootKey: Buffer.from(record.rootKeyHex, 'hex'), historical: true });
const [catalogue] = IDL.decode([IDL.Record({ service: IDL.Opt(IDL.Record({ enabled: IDL.Bool,
  state: IDL.Text, pilot: IDL.Opt(IDL.Record({ deadline_ns: IDL.Nat64 })) })) })], bytes);
const [service] = catalogue.service;
assert.equal(service.enabled, false);
assert.equal(service.state, 'Pilot deadline reached');
assert.equal(service.pilot[0].deadline_ns, BigInt(record.deadlineNs));
console.log(`Verified signed pause for local Reviewer ${record.canister} at deadline ${record.deadlineNs}`);
