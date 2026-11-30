import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HttpAgent, Cbor } from '@icp-sdk/core/agent';
import { Principal } from '@icp-sdk/core/principal';
import { verifyRequestResponsePair } from '@dfinity/response-verification';
import { boundaryModeProfile, boundaryPool, boundarySubjectProfile } from './src/boundary-scope.js';
import { activitySubjectPort } from './src/view-inputs.js';

const [id, port, nexus, out] = process.argv.slice(2);
const host = 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net';
const origin = 'https://' + id + '.icp.net';
const gateway = 'http://' + id + '.localhost:' + port;
const fromNexus = name => import(pathToFileURL(join(nexus, 'tools/descriptors', name)).href);
const { inspectPublisher, compareCatalogue, approveCatalogueEntry } = await fromNexus('catalogue-approval.mjs');
const { checkCertificate } = await fromNexus('certification.mjs');
const { indexPath, parsePublisherIndex } = await fromNexus('publisher.js');
const agent = await HttpAgent.create({ host: 'http://127.0.0.1:' + port, shouldFetchRootKey: true });
const canister = Principal.fromText(id).toUint8Array();
const proof = {};
const responseAt = async path => {
  const response = await fetch(gateway + path, { headers: { 'accept-encoding': 'identity' }, redirect: 'error', signal: AbortSignal.timeout(12000) });
  return { status_code: response.status, body: Buffer.from(await response.arrayBuffer()), headers: [...response.headers] };
};
const read = async source => {
  const url = new URL(source);
  assert.equal(url.origin, origin);
  const response = await responseAt(url.pathname);
  const now = Date.now();
  checkCertificate(url, response, { verify: verifyRequestResponsePair, decode: Cbor.decode, rootKey: agent.rootKey, canister, now });
  proof[url.pathname] = { source, capturedAtMs: now, status_code: response.status_code, headers: response.headers, body: response.body.toString('base64') };
  return { body: response.body, verifiedAt: new Date(now).toISOString() };
};
const [index] = parsePublisherIndex((await read(origin + indexPath)).body, origin);
const proposal = await inspectPublisher(origin, index.widgetId, host, read);
assert.equal(proposal.descriptor.qualifiedId, id + '/activity');
assert.equal(proposal.suggestedEntry.path, '/embed');
assert.deepEqual(proposal.embeddingOrigins, [host]);
assert.deepEqual(proposal.requestedCapabilities, []);
assert.deepEqual(proposal.suggestedEntry.outputs, [activitySubjectPort]);
const catalogue = JSON.parse(await readFile(join(nexus, 'docs/examples/nns-review.json')));
const legacy = catalogue.widgets.find(row => row.definition === 'activity');
legacy.origin = origin;
const comparison = compareCatalogue(catalogue, proposal, 'activity');
assert.equal(comparison.compatible, true);
assert.deepEqual(comparison.changes, ['publisherWidgetId']);
const approval = approveCatalogueEntry(catalogue, proposal, 'activity', index.sha256, []);
assert.deepEqual(approval.approvedCapabilities, []);
assert.equal(approval.catalogueEntry.definition, legacy.definition);
const embed = await responseAt(approval.catalogueEntry.path);
const transport = new Set(['access-control-allow-origin', 'access-control-expose-headers', 'alt-svc', 'connection', 'date',
  'keep-alive', 'set-cookie', 'transfer-encoding', 'vary', 'x-cache-ttl', 'x-ic-canister-id', 'x-request-id']);
const embedProof = verifyRequestResponsePair({ method: 'GET', url: '/embed', headers: [], body: [], certificate_version: [2] },
  { ...embed, headers: embed.headers.filter(([name]) => !transport.has(name)) }, canister, BigInt(Date.now()) * 1000000n,
  300000000000n, agent.rootKey, 2);
assert.equal(embedProof.response.statusCode, 200);
assert.match(embedProof.response.headers.find(([key]) => key === 'content-security-policy')[1], /frame-ancestors https:\/\/5i3qr-tyaaa-aaaar-qcjaq-cai\.icp\.net$/);
assert.match(Buffer.from(embedProof.response.body).toString(), /<title>Subnet Activity \| IC Widgets<\/title>/);

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const outside = [];
try {
  const page = await browser.newPage();
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.fulfill({ response: await route.fetch({ url: gateway + url.pathname + url.search, maxRedirects: 0 }) });
    if (url.origin !== host) {
      outside.push(url.href);
      return route.abort();
    }
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<iframe title="Subnet Activity" style="width:95vw;height:94vh"></iframe><script type="module" src="/fixture.js"></script>' });
    if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'text/javascript', body: `
      import { mountFrame } from './bridge.js';
      window.fixtureFrame=mountFrame({iframe:document.querySelector('iframe'),entry:new URL(${JSON.stringify(origin + '/embed')}),
        instance:'activity',connect:()=>({values:{},generation:1}),status:()=>{},change:message=>{window.observed=message;}});
    ` });
    if (!['/bridge.js', '/composition.js'].includes(url.pathname)) return route.abort();
    return route.fulfill({ contentType: 'text/javascript', body: await readFile(join(nexus, 'web', url.pathname.slice(1))) });
  });
  await page.goto(host);
  await page.frameLocator('iframe').getByRole('button', { name: /#144954/ }).first().click({ timeout: 60000 });
  await page.waitForFunction(() => window.observed?.values?.subject?.value?.proposalIds?.[0] === '144954');
  const subject = await page.evaluate(() => window.observed.values.subject);
  assert.equal(subject.kind, 'ready');
  assert.deepEqual(subject.profile, proposal.suggestedEntry.outputs[0].profile);
  await page.frameLocator('iframe').getByText('Select proposals to capture', { exact: true }).waitFor();
  await page.screenshot({ path: join(out, 'activity-disposable.png') });
  await page.evaluate(({ profile, pool }) => window.fixtureFrame.configure({
    generation: 2, values: { boundaryMode: { kind: 'ready', profile, value: pool } },
  }), { profile: boundaryModeProfile, pool: boundaryPool });
  await page.frameLocator('iframe').getByRole('button', { name: 'Inspect registered Boundary pool' }).click();
  await page.waitForFunction(pool => window.observed?.generation === 2 && window.observed.values.subject.value.pool === pool, boundaryPool);
  const boundarySubject = await page.evaluate(() => window.observed.values.subject);
  assert.deepEqual(boundarySubject.profile, boundarySubjectProfile);
  assert.deepEqual(outside, []);
  await writeFile(join(out, 'activity-conformance.json'), JSON.stringify({
    qualification: 'Disposable IC Widgets build with fixture reviewer, canonical test origins mapped to the local gateway',
    localRootKey: Buffer.from(agent.rootKey).toString('base64'), proof, index, proposal, comparison, approval, subject, boundarySubject, outside,
  }, null, 2) + '\n');
} finally { await browser.close(); }
console.log('Verified certified Activity index, descriptor and embed, approved the unchanged alias, and observed typed proposal selection.');
