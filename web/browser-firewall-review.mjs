import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { request } from 'node:http';
import { Principal } from '@icp-sdk/core/principal';
import { verifyRequestResponsePair } from '@dfinity/response-verification';
import { IDL } from '@icp-sdk/core/candid';
import { Cbor } from '@icp-sdk/core/agent';
import { localCanisters, verifyEmbeddedGateway } from './verify-embedded-frontend.mjs';

const [path, output, gate] = process.argv.slice(2);
const dependencyGate = gate === "dependency-gate";
const project = resolve(path);
const [host, firewall] = await Promise.all(['nx_host', 'nx_firewall'].map(alias => localCanisters(project, alias)));
const verified = await verifyEmbeddedGateway(project, 'nx_firewall');
const checkedRoutes = [];
const gateway = 'http://127.0.0.1:' + firewall.port;
const root = Cbor.decode(new Uint8Array(await (await fetch(gateway + '/api/v2/status')).arrayBuffer())).root_key;
async function certify(path, frameAncestors) {
  const response = await new Promise((resolve, reject) => {
    const req = request(gateway + path, { headers: { host: new URL(firewall.origin).host, 'accept-encoding': 'identity' } }, reply => {
      const body = [];
      reply.on('data', bytes => body.push(bytes));
      reply.on('error', reject);
      reply.on('end', () => resolve({ status_code: reply.statusCode, body: Buffer.concat(body),
        headers: reply.rawHeaders.filter((_, index) => index % 2 === 0).map((name, index) => [name.toLowerCase(), reply.rawHeaders[index * 2 + 1]])
          .filter(([name]) => !['access-control-allow-origin', 'access-control-expose-headers', 'connection', 'date', 'keep-alive',
            'set-cookie', 'transfer-encoding', 'vary', 'x-ic-canister-id', 'x-request-id'].includes(name)) }));
    });
    req.on('error', reject);
    req.end();
  });
  const proof = verifyRequestResponsePair({ method: 'GET', url: path, headers: [], body: [], certificate_version: [2] },
    response, Principal.fromText(firewall.frontend).toUint8Array(), BigInt(Date.now()) * 1_000_000n, 300_000_000_000n, root, 2);
  assert.equal(proof.verificationVersion, 2);
  assert.equal(proof.response.statusCode, 200);
  const headers = new Map(response.headers);
  assert.ok(headers.get('content-security-policy').endsWith('frame-ancestors ' + frameAncestors));
  checkedRoutes.push({ path, frameAncestors, bytes: response.body.length, certified: proof.verificationVersion });
  return response.body;
}
await certify('/', "'none'");
const document = await certify('/firewall', host.origin);
for (const [, path] of document.toString().matchAll(/(?:href|src)="(\/(?:app|styles)\.[a-f0-9]{64}\.(?:js|css))"/g)) {
  assert.equal(createHash('sha256').update(await certify(path, "'none'")).digest('hex'), path.split('.')[1]);
}
assert.equal(checkedRoutes.length, 4);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const context = await browser.newContext({ viewport: { width: 1350, height: 920 }, acceptDownloads: true });
  const errors = [], external = [], methods = [], captures = [];
  if (dependencyGate) await context.addInitScript(() => {
    if (location.hostname.endsWith('.localhost')) localStorage.setItem('network-nexus.last-view.nns-review', 'firewall-review');
  });
  await context.route('**/*', route => {
    const request = route.request();
    if (request.url().startsWith(firewall.origin + '/') || request.url().startsWith(host.origin + '/')) {
      if (request.method() === 'POST' && request.url().endsWith('/call')) {
        const content = Cbor.decode(new Uint8Array(request.postDataBuffer())).content;
        methods.push(content.method_name);
        if (content.method_name === 'capture_firewall_review') captures.push(String(IDL.decode([IDL.Nat64], content.arg)[0]));
      }
      return route.continue();
    }
    external.push(request.url());
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(firewall.origin + '/firewall');
  await page.getByRole('button', { name: 'Open recorded #145100' }).click();
  await page.getByText('Expected result hash matches.', { exact: false }).waitFor();
  await page.getByText('New scoped allowance: 2600:c00:2:100::/64 / TCP 9090.', { exact: true }).waitFor();
  assert.equal(await page.getByText(/Repeats listed allowance/).count(), 2);
  assert.deepEqual(methods, []);
  const standalone = resolve(output, 'firewall-standalone.png');
  await page.screenshot({ path: standalone });
  const portableEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export portable case' }).click();
  const portable = resolve(output, 'firewall-case-145100.json');
  await (await portableEvent).saveAs(portable);

  await page.goto(host.origin + '/');
  const widget = page.frameLocator('iframe[title="Firewall Review"]');
  const id = dependencyGate ? '990505' : '145100';
  let dependencies;
  if (dependencyGate) {
    const frame = page.locator('iframe[title="Firewall Review"]');
    assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-downloads');
    await widget.getByLabel('Proposal ID').waitFor();
    await widget.getByLabel('Proposal ID').evaluate(input => {
      if (input.value !== '145100') return new Promise((resolve, reject) => {
        const timer = setInterval(() => { if (input.value === '145100') { clearInterval(timer); resolve(); } }, 50);
        setTimeout(() => { clearInterval(timer); reject(new Error('Typed proposal binding unavailable.')); }, 5000);
      });
    });
    await widget.getByRole('button', { name: 'Discover firewall proposals' }).click();
    await widget.getByText(/5 observed firewall proposals.*Shared discovery was incomplete/).waitFor();
    assert.ok(methods.includes('subnet_activity_cached'));
    await widget.getByRole('button', { name: /^#990505/ }).click();
    await widget.getByText(/Expected result hash matches/).waitFor();
    await widget.getByText(/New scoped allowance: 2001:db8:10::\/48/).waitFor();
    await widget.getByText(/Repeats listed allowance: 2001:db8:1:1::\/64/).waitFor();
    await widget.getByText(/Partial, differently qualified or conflicting overlap: 2001:db8:2:1::\/64.*deny/).waitFor();
    await widget.getByRole('button', { name: /Check up to three/ }).click();
    const dependency = widget.getByText(/Proposal #990504 changes the same scope/);
    await dependency.waitFor();
    assert.match(await dependency.textContent(), /Other first: the first expected hash differs.*Selected first: both expected hashes match/);
    await widget.getByText(/Same-scope discovery was incomplete.*Checked 3 candidates/).waitFor();
    assert.deepEqual(captures, ['990505', '990504', '990503', '990502']);
    assert.equal(await widget.getByText(/Proposal #990503 changes the same scope/).count(), 0);
    await page.screenshot({ path: resolve(output, 'firewall-dependencies.png') });
    dependencies = await dependency.textContent();
    await widget.getByRole('button', { name: /^#990503/ }).click();
    await widget.getByText('Add firewall rules - firewall_rules_global', { exact: true }).waitFor();
    await widget.getByText(/Expected result hash matches/).waitFor();
    await widget.getByRole('status').filter({ hasText: 'Retained evidence for #990503 on this browser.' }).waitFor();
    await widget.getByText('Saved firewall reviews', { exact: true }).click();
    await widget.getByRole('listitem').filter({ hasText: '#990505' })
      .filter({ has: widget.getByRole('button', { name: 'Open saved review' }) }).getByRole('button', { name: 'Open saved review' }).click();
    await widget.getByText(/Proposal #990504 changes the same scope/).waitFor();
    assert.deepEqual(captures, ['990505', '990504', '990503', '990502', '990503']);
  } else {
    await widget.getByLabel('Proposal ID').fill(id);
    await widget.getByRole('button', { name: 'Capture proposal' }).click();
  }
  try {
    await widget.getByText(/Expected result hash matches/).waitFor({ timeout: 60_000 });
  } catch (error) {
    console.log('Widget text:', await widget.locator('main').innerText());
    console.log('Methods:', methods, 'Errors:', errors);
    throw error;
  }
  assert.ok(methods.includes('capture_firewall_review'));
  await context.grantPermissions(['clipboard-read'], { origin: host.origin });
  await widget.getByRole('button', { name: 'Copy Markdown' }).click();
  await widget.getByRole('status').filter({ hasText: /Review Markdown copied|Copy the selected review Markdown/ }).waitFor();
  const copyStatus = await widget.getByRole('status').textContent();
  const markdown = await widget.locator('textarea[readonly]').last().inputValue();
  if (copyStatus === 'Review Markdown copied.') {
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), markdown);
  } else {
    assert.equal(await widget.locator('textarea[readonly]').last().evaluate(field =>
      field.value.slice(field.selectionStart, field.selectionEnd)), markdown);
  }
  const zipEvent = page.waitForEvent('download');
  await widget.getByRole('button', { name: 'Download evidence ZIP' }).click();
  const archive = resolve(output, 'firewall-review-' + id + '.zip');
  await (await zipEvent).saveAs(archive);
  const manifest = JSON.parse(execFileSync('python3', ['-c', `
import hashlib, json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    m=json.loads(z.read('manifest.json'))
    assert m['proposalId']==sys.argv[3] and m['matched']
    for name, digest in m['files'].items():
        assert hashlib.sha256(z.read(name)).hexdigest()==digest
    assert hashlib.sha256(z.read('review.md')).hexdigest()==sys.argv[2]
    assert b'New scoped allowance:' in z.read('review.md')
    print(json.dumps(m))
`, archive, createHash('sha256').update(markdown).digest('hex'), id], { encoding: 'utf8' }));
  await page.screenshot({ path: resolve(output, 'firewall-composed.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: resolve(output, 'firewall-390.png') });
  await page.reload();
  await widget.getByText('Saved firewall reviews', { exact: true }).click();
  await widget.getByRole('listitem').filter({ hasText: '#' + id }).filter({ has: widget.getByRole('button', { name: 'Open saved review' }) }).first().getByRole('button', { name: 'Open saved review' }).click();
  await widget.getByText(/Expected result hash matches/).waitFor();
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  await writeFile(resolve(output, 'firewall-browser.json'), JSON.stringify({ verified, checkedRoutes, methods, captures, dependencies, manifest, copyStatus, external, errors }, null, 2));
  console.log('Certified standalone and composed firewall review, exact ZIP hashes and browser-local reopen verified.');
} finally { await browser.close(); }
