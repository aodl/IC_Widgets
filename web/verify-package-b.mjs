import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { IDL } from '@icp-sdk/core/candid';
import { idlFactory as currentBindings } from './src/reviewer.did.js';
import { verifyPreparedOverviewGateway } from './verify-embedded-frontend.mjs';

const [gateway, inspector, replicaTime, phase] = process.argv.slice(2);
const port = new URL(gateway).port;
const host = 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net';
const origin = 'http://' + inspector + '.localhost:' + port;
const output = process.env.PACKAGE_B_QUALIFICATION_OUT;
const { idlFactory: previousBindings } = await import(pathToFileURL(process.env.PACKAGE_B_PREDECESSOR_BINDINGS));
const bytes = file => readFile(resolve(output, file + '.didbin'));
const decode = (factory, wire) =>
  IDL.decode(factory({ IDL }).fieldsAsObject().observe_administration.retTypes, wire)[0].Ok.outcome.Ok.initial.action;
for (const file of ['prior-on-prior', 'existing-on-candidate', ...(phase === 'rollback' ? ['existing-after-rollback'] : [])]) {
  const wire = await bytes(file);
  assert.deepEqual(decode(previousBindings, wire), decode(currentBindings, wire));
}
const newAction = await bytes('operator-on-candidate');
assert.ok(IDL.decode(currentBindings({ IDL }).fieldsAsObject().observe_administration.retTypes, newAction)[0]
  .Ok.outcome.Ok.accepted);
assert.ok(decode(currentBindings, newAction).RemoveNodeOperators);
assert.throws(() => decode(previousBindings, newAction));

const { observed } = await verifyPreparedOverviewGateway({ port, origin, frontend: inspector }, host, BigInt(replicaTime));
await writeFile(resolve(output, phase + '.json'), JSON.stringify({ observed, previousActionDecoded: true,
  newActionDecoded: true, previousBindingsRejectNewAction: true }, null, 2) + '\n');
