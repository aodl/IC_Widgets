// Exercise the actual editor against the disposable Reviewer gateway.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [gateway, reviewer, proposal, evidenceDir] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const scratch = await mkdtemp(join(resolve(evidenceDir), 'membership-capture-'));
const assets = join(scratch, 'assets');
execFileSync('node', ['build.mjs', '--embed', assets], {
  cwd: new URL('.', import.meta.url),
  env: { ...process.env, DFX_NETWORK: 'local', CANISTER_ID_REVIEWER: reviewer },
});
const backend = new URL(gateway);
assert.equal(backend.protocol, 'http:');
assert.ok(['127.0.0.1', 'localhost'].includes(backend.hostname));
const updates = new Set();
const requests = [];
const server = createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://127.0.0.1');
    if (pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const reply = await fetch(new URL(request.url, backend), { method: request.method,
        headers: { 'content-type': 'application/cbor' },
        body: request.method === 'GET' ? undefined : Buffer.concat(chunks) });
      requests.push({ path: pathname, status: reply.status });
      response.writeHead(reply.status, { 'content-type': reply.headers.get('content-type') ?? 'application/cbor' });
      response.end(Buffer.from(await reply.arrayBuffer()));
      return;
    }
    const filename = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (!/^[a-z0-9.-]+$/.test(filename)) throw new Error('Unexpected fixture URL');
    const type = filename.endsWith('.js') ? 'text/javascript' : filename.endsWith('.css') ? 'text/css' : 'text/html';
    response.writeHead(200, { 'content-type': type });
    response.end(await readFile(join(assets, filename)));
  } catch (error) {
    response.writeHead(500);
    response.end(String(error));
  }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-gpu'] });
try {
  const page = await browser.newPage({ acceptDownloads: true });
  page.on('request', request => {
    if (/\/call$/.test(new URL(request.url()).pathname)) {
      const raw = request.postDataBuffer()?.toString('latin1') ?? '';
      for (const method of ['begin_membership_review', 'execute_membership_review']) {
        if (raw.includes(method)) updates.add(method);
      }
    }
  });
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.getByLabel('Proposal ID', { exact: true }).fill(proposal);
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByRole('button', { name: 'Capture accepted evidence', exact: true }).click({ timeout: 90000 });
  await page.getByText('Accepted evidence saved in Saved reviews.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Generate review', exact: true }).click();
  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download review package', exact: true }).click()]);
  const path = join(scratch, 'review.zip');
  await zip.saveAs(path);
  const manifest = JSON.parse(execFileSync('unzip', ['-p', path, 'manifest.json']));
  const [map] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download map PNG', exact: true }).click()]);
  assert.match(map.suggestedFilename(), new RegExp('^proposal-' + proposal + '-subnet-registry-[0-9]+\\.png$'));
  assert.deepEqual(await readFile(await map.path()), execFileSync('unzip', ['-p', path, 'map.png'], { maxBuffer: 4 * 1024 * 1024 }));
  assert.ok(updates.has('begin_membership_review'));
  assert.ok(updates.has('execute_membership_review'), JSON.stringify(requests));
  const count = requests.length;
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByRole('button', { name: 'Open historical review', exact: true }).click();
  await page.getByRole('button', { name: 'Download review package', exact: true }).last().waitFor();
  const [reopened] = await Promise.all([page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download review package', exact: true }).last().click()]);
  assert.deepEqual(await readFile(await reopened.path()), await readFile(path));
  assert.equal(requests.length, count);
  console.log(JSON.stringify({ proposal, caseSha256: manifest.caseSha256, verifiedExecutionUpdate: true,
    directPng: map.suggestedFilename(), offlineReopenSourceCalls: requests.length - count, exactReopenedPackage: true }));
} finally {
  await browser.close();
  server.close();
}
