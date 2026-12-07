// Exercise the embedded application over the real local IC gateway with a deny-by-default network.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Cbor } from '@icp-sdk/core/agent';
import { verifyEmbeddedGateway } from './verify-embedded-frontend.mjs';

const [projectArg, outputArg, alias, reviewerAlias] = process.argv.slice(2);
if (!projectArg || !outputArg) throw new Error('Usage: node web/browser-production-network.mjs <isolated fixture project> <output> [frontend alias] [reviewer alias]');
const project = resolve(projectArg), output = resolve(outputArg);
// The installed local profile uses the ordinary compiled app and native IC certification.
const { origin, reviewer, paths, observed } = await verifyEmbeddedGateway(project, alias, reviewerAlias);
const assets = new Set(['/', ...paths]);
const allow = new RegExp('^/api/v[234]/canister/' + reviewer + '/(?:call|read_state)$');

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--no-sandbox', '--disable-background-networking', '--disable-quic', '--host-resolver-rules=MAP ' + new URL(origin).hostname + ' 127.0.0.1, MAP * ~NOTFOUND'],
});
await mkdir(output, { recursive: true });
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, hasTouch: true, serviceWorkers: 'block' });
  const rejected = [], errors = [], protocol = [], methods = [];
  await context.routeWebSocket('**/*', socket => {
    rejected.push(socket.url());
    socket.close();
  });
  await context.addInitScript(() => {
    window.policyViolations = [];
    addEventListener('securitypolicyviolation', event => window.policyViolations.push(event.blockedURI));
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const { origin: host, pathname, search } = new URL(request.url());
    const method = request.method();
    if (host === origin && method === 'GET' && !search && assets.has(pathname)) return route.continue();
    if (host === origin && !search && (allow.test(pathname) && method === 'POST' || pathname === '/api/v2/status' && method === 'GET')) {
      protocol.push(pathname);
      if (pathname.endsWith('/call')) methods.push(Cbor.decode(new Uint8Array(request.postDataBuffer())).content.method_name);
      return route.continue();
    }
    rejected.push(request.url());
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  assert.equal(await page.getByLabel('Replay scenario').count(), 0);
  await page.locator('[name=first]').fill('144954');
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  const reviewStatus = page.locator('#report-status');
  await reviewStatus.getByText('Membership calculation complete', { exact: true }).waitFor({ timeout: 90000 }).catch(async error => {
    throw new Error('Review status: ' + await reviewStatus.textContent(), { cause: error });
  });
  const count = protocol.length;
  assert.ok(methods.includes('begin_membership_review'), JSON.stringify(methods));
  const flag = page.locator('.node-changes [data-recorded-country=SE] canvas[data-drawn]');
  await flag.waitFor();
  await page.locator('.node-changes').getByText('Sweden', { exact: true }).waitFor();
  await page.locator('.node-changes').getByText('Switzerland', { exact: true }).waitFor();
  assert.equal(await page.locator('.map-card .node-changes tbody tr').count(), 2);
  assert.equal(await page.locator('.node-table tbody details, .node-table tbody button').count(), 0);
  await page.locator('.node-changes').getByRole('button', { name: /^Country/ }).click();
  assert.deepEqual(await page.locator('.node-changes tbody [data-recorded-country]').evaluateAll(rows =>
    rows.map(row => row.dataset.recordedCountry)), ['SE', 'CH']);
  const other = page.locator('.map-card .other-nodes');
  assert.equal(await other.evaluate(node => node.open), false);
  await other.getByText('Other Nodes (39)', { exact: true }).click();
  assert.equal(await other.locator('tbody tr').count(), 39);
  await other.getByText('Other Nodes (39)', { exact: true }).click();
  assert.equal(await page.locator('.map-help, .country-legend').count(), 0);
  assert.equal(await page.locator('.review-header').getByRole('link', { name: '#144954' }).getAttribute('href'),
    'https://dashboard.internetcomputer.org/proposal/144954');
  const map = page.locator('.map-frame');
  await map.scrollIntoViewIfNeeded();
  const sh1 = map.getByRole('button', { name: /^sh1 · Stockholm, Sweden/ });
  await sh1.focus();
  await page.keyboard.press('Enter');
  const popup = page.getByRole('region', { name: 'Map location details' });
  await popup.getByText(/Country members.*Sweden.*2 → 3/).waitFor();
  await popup.getByRole('link', { name: 'sh1', exact: true }).waitFor();
  const linkedProvider = popup.getByRole('link', { name: 'bvcsg…mqe', exact: true });
  const providerId = await linkedProvider.getAttribute('title');
  await popup.getByText('Data center owner: Digital Realty', { exact: true }).waitFor();
  await popup.getByRole('button', { name: /^Add kaoz3/ }).click();
  const fullProvider = popup.getByRole('link', { name: providerId, exact: true });
  assert.equal(await fullProvider.getAttribute('href'), await linkedProvider.getAttribute('href'));
  await page.keyboard.press('Escape');
  await map.focus();
  const before = await sh1.getAttribute('style');
  await page.keyboard.press('+');
  await page.keyboard.press('ArrowLeft');
  assert.notEqual(await sh1.getAttribute('style'), before);
  await map.scrollIntoViewIfNeeded();
  const swiss = map.getByRole('button', { name: /^zh2 · Zurich, Switzerland/ });
  const { x, y, width, height } = await swiss.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  for (let i = 0; i < 3; i++) {
    const old = await map.getAttribute('data-map-scale');
    await page.mouse.wheel(0, -450);
    await page.waitForFunction(scale => document.querySelector('.map-frame').dataset.mapScale !== scale, old);
  }
  const screenRed = await map.locator('.map-surface canvas').evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === 237 && pixels[i + 1] === 201 && pixels[i + 2] === 200) count++;
    }
    return count;
  });
  assert.ok(screenRed > 100, 'Switzerland must show the same pale red fill on the zoomed interactive map.');
  await map.screenshot({ path: resolve(output, 'switzerland-zoom.png') });
  const record = JSON.parse(execFileSync('unzip', ['-p', process.argv[6], 'native/split-case.json'], { encoding: 'utf8' }));
  await page.evaluate(record => new Promise((resolve, reject) => {
    const request = indexedDB.open('ic-widgets-review-cases-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('rows', { keyPath: 'key' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction('rows', 'readwrite');
      tx.oncomplete = () => { request.result.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
      tx.objectStore('rows').put({ key: 'split/' + record.caseSha256, record, acceptedDigest: record.caseSha256,
        proposal: '145276', registry: '66969', basis: 'projected', bytes: new TextEncoder().encode(record.body).length });
    };
  }), record);
  await page.getByRole('button', { name: 'Subnet Split', exact: true }).click();
  await page.getByText('Saved split reviews', { exact: true }).click();
  await page.getByLabel('Saved split', { exact: true }).selectOption({ value: 'split/' + record.caseSha256 });
  await page.getByText('Saved split · #145276 · Registry 66969', { exact: true }).waitFor();
  assert.equal(await page.getByRole('group', { name: /projected result map/ }).count(), 2);
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download review package', exact: true }).click();
  await (await pending).saveAs(resolve(output, 'split-review.zip'));
  assert.equal(protocol.length, count, JSON.stringify(protocol));
  assert.deepEqual(rejected, []);
  assert.deepEqual(await page.evaluate(() => window.policyViolations), []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ certifiedResponses: observed.length, reviewerMethods: methods,
    splitReopenAndReportProtocolRequests: protocol.length - count, rejectedExternalRequests: rejected.length }, null, 2));
} finally {
  await browser.close();
}
