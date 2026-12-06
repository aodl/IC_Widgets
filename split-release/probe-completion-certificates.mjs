import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const [web, project, alias, phase] = process.argv.slice(2);
const { localCanisters } = await import(pathToFileURL(web + '/verify-embedded-frontend.mjs'));
const { Cbor } = await import(pathToFileURL(web + '/node_modules/@icp-sdk/core/lib/esm/agent/index.js'));
const { Principal } = await import(pathToFileURL(web + '/node_modules/@icp-sdk/core/lib/esm/principal/index.js'));
const { verifyRequestResponsePair } = await import(pathToFileURL(web + '/node_modules/@dfinity/response-verification/dist/nodejs/nodejs.js'));
const { port, origin, frontend } = await localCanisters(project, alias);
const root = Cbor.decode(new Uint8Array(await (await fetch('http://127.0.0.1:' + port + '/api/v2/status')).arrayBuffer())).root_key;
const extra = new Set(['access-control-allow-origin', 'access-control-expose-headers', 'connection', 'date', 'keep-alive',
  'set-cookie', 'transfer-encoding', 'vary', 'x-ic-canister-id', 'x-request-id']);
const paths = [];
async function verify(url, ancestor) {
  const reply = await new Promise((done, reject) => {
    const req = request('http://127.0.0.1:' + port + url, {
      headers: { host: new URL(origin).host, 'accept-encoding': 'identity' },
    }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        const headers = response.rawHeaders.filter((_, i) => i % 2 === 0)
          .map((name, i) => [name.toLowerCase(), response.rawHeaders[2 * i + 1]])
          .filter(([name]) => !extra.has(name));
        done({ status_code: response.statusCode, body: Buffer.concat(chunks), headers });
      });
    });
    req.on('error', reject);
    req.setTimeout(60000, () => req.destroy(new Error('Gateway timed out')));
    req.end();
  });
  const proof = verifyRequestResponsePair({ method: 'GET', url, headers: [], body: [], certificate_version: [2] }, reply,
    Principal.fromText(frontend).toUint8Array(), BigInt(Date.now()) * 1_000_000n, 300_000_000_000n, root, 2);
  assert.equal(proof.verificationVersion, 2);
  assert.equal(proof.response.statusCode, 200);
  assert.deepEqual(Buffer.from(proof.response.body), reply.body);
  if (ancestor) assert.ok(new Map(reply.headers).get('content-security-policy').endsWith('frame-ancestors ' + ancestor));
  const digest = createHash('sha256').update(reply.body).digest('hex');
  if (/^(?:\/)(?:app|styles)\.[a-f0-9]{64}\./.test(url)) assert.equal(digest, url.split('.')[1]);
  paths.push([url, digest]);
  return reply.body.toString();
}
const host = 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net';
if (alias === 'nexus') {
  const catalogue = JSON.parse(await verify('/catalogue.json'));
  for (const id of ['activity-review', 'boundary-review', 'firewall-review', 'canister-fleet', 'canister-tracker-demo']) {
    assert.ok(catalogue.dashboard.views.some(view => view.id === id), id);
  }
  assert.equal(catalogue.dashboard.views.some(view => view.id === 'split-review'), phase === 'candidate');
  for (const path of ['/', '/app.js', '/styles.css', '/bridge.js', '/composition.js']) await verify(path);
} else {
  const html = await verify(alias === 'standalone' ? '/' : '/embed', alias === 'standalone' ? "'none'" : host);
  for (const [, asset] of html.matchAll(/(?:src|href)="\.\/((?:app|styles)\.[a-f0-9]{64}\.[a-z]+)"/g)) await verify('/' + asset);
  if (alias === 'standalone') {
    await verify('/firewall', host);
    await verify('/test-cases', "'none'");
  }
}
console.log(JSON.stringify({ alias, phase, paths }));
