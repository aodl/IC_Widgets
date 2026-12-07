import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const [web, role, canister, phase] = process.argv.slice(2);
const node = name => pathToFileURL(`${web}/node_modules/${name}`);
const { HttpAgent, Actor } = await import(node('@icp-sdk/core/lib/esm/agent/index.js'));
const { IDL } = await import(node('@icp-sdk/core/lib/esm/candid/index.js'));
const { Principal } = await import(node('@icp-sdk/core/lib/esm/principal/index.js'));
const { verifyRequestResponsePair } = await import(node('@dfinity/response-verification/dist/nodejs/nodejs.js'));
const agent = await HttpAgent.create({ host: 'http://127.0.0.1:4987', shouldFetchRootKey: true });
const headers = IDL.Vec(IDL.Tuple(IDL.Text, IDL.Text));
const blob = IDL.Vec(IDL.Nat8);
const request = IDL.Record({ method: IDL.Text, url: IDL.Text, headers, body: blob, certificate_version: IDL.Opt(IDL.Nat16) });
const response = IDL.Record({ status_code: IDL.Nat16, headers, body: blob });
const id = Principal.fromText(canister);
const actor = Actor.createActor(() => IDL.Service({ http_request: IDL.Func([request], [response], ['query']) }), { agent, canisterId: id });
const host = 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net';
const paths = [];
async function verify(url, ancestor) {
  const input = { method: 'GET', url, headers: [], body: [], certificate_version: [2] };
  const output = await actor.http_request(input);
  const result = verifyRequestResponsePair(input, output, id.toUint8Array(), BigInt(Date.now()) * 1_000_000n,
    300_000_000_000n, agent.rootKey, 2);
  assert.equal(result.verificationVersion, 2);
  assert.equal(result.response.statusCode, 200);
  assert.deepEqual(Buffer.from(result.response.body), Buffer.from(output.body));
  const csp = new Map(result.response.headers.map(([key, value]) => [key.toLowerCase(), value])).get('content-security-policy');
  if (ancestor) assert.ok(csp?.endsWith('frame-ancestors ' + ancestor), csp);
  const sha256 = createHash('sha256').update(output.body).digest('hex');
  if (/^\/(app|styles)\.[a-f0-9]{64}\./.test(url)) assert.equal(sha256, url.split('.')[1]);
  paths.push({ url, sha256, certified: 2, ...(ancestor && { frameAncestors: ancestor }) });
  return Buffer.from(output.body).toString();
}
const html = await verify(role === 'inspector' ? '/embed' : '/', role === 'inspector' ? host : "'none'");
for (const [, path] of html.matchAll(/(?:src|href)="\.\/((?:app|styles)\.[a-f0-9]{64}\.[a-z]+)"/g)) await verify('/' + path);
if (role === 'standalone') {
  await verify('/firewall', host);
  await verify('/test-cases', "'none'");
}
console.log(JSON.stringify({ role, canister, phase, paths }));
