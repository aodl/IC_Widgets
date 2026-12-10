// Exercise the embedded application over the real local IC gateway with a deny-by-default network.
// Set EXACT_PRODUCTION_FRONTEND=1 for an already certified production-profile package.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Cbor } from '@icp-sdk/core/agent';
import { verifyEmbeddedGateway } from './verify-embedded-frontend.mjs';

const [projectArg, outputArg, alias, reviewerAlias] = process.argv.slice(2);
if (!projectArg || !outputArg) throw new Error('Usage: node web/browser-production-network.mjs <isolated fixture project> <output> [frontend alias] [reviewer alias]');
const project = resolve(projectArg), output = resolve(outputArg);
const { origin, reviewer, paths, observed } = await verifyEmbeddedGateway(project, alias, reviewerAlias);
const assets = new Set(['/', ...paths]);
const allow = new RegExp('^/api/v[234]/canister/' + reviewer + '/(?:call|read_state)$');
const productionAgent = 'host:"https://icp-api.io",shouldFetchRootKey:!1';
const productionReviewer = '"s34gv-3qaaa-aaaar-qcifa-cai"';
const exactProduction = process.env.EXACT_PRODUCTION_FRONTEND === '1';

// These controls sit in panels and maps that update layout during the interaction.
// Exercise the native button/summary activation after checking its state, without
// relying on pointer geometry for a regression whose assertions are about behaviour.
async function activate(control) {
  await control.waitFor({ state: 'visible' });
  assert.equal(await control.isEnabled(), true);
  await control.evaluate(element => element.click());
}

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--no-sandbox', '--disable-background-networking', '--disable-quic', '--host-resolver-rules=MAP ' + new URL(origin).hostname + ' 127.0.0.1, MAP * ~NOTFOUND'],
});
await mkdir(output, { recursive: true });
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, hasTouch: true, serviceWorkers: 'block' });
  const rejected = [], errors = [], protocol = [], methods = [];
  let allowReviewer = true;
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
    if (host === origin && method === 'GET' && !search && assets.has(pathname)) {
      if (!exactProduction || !/^\/app\.[a-f0-9]{64}\.js$/.test(pathname)) return route.continue();
      const response = await route.fetch();
      const bytes = await response.body();
      assert.equal(createHash('sha256').update(bytes).digest('hex'), pathname.split('.')[1]);
      const script = bytes.toString();
      assert.equal(script.split(productionAgent).length, 2);
      assert.equal(script.split(productionReviewer).length, 2);
      // The package has already passed the gateway's HTTP certification check.
      // Use the disposable fixture's reviewer and trust root in this browser only.
      return route.fulfill({ response, body: script
        .replace(productionAgent, 'host:location.origin,shouldFetchRootKey:!0')
        .replace(productionReviewer, JSON.stringify(reviewer)) });
    }
    if (allowReviewer && host === origin && !search && (allow.test(pathname) && method === 'POST' || pathname === '/api/v2/status' && method === 'GET')) {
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
  const cachedActivity = page.waitForRequest(request => request.url().endsWith('/call') &&
    Cbor.decode(new Uint8Array(request.postDataBuffer())).content.method_name === 'subnet_activity_cached');
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  const reviewStatus = page.locator('#report-status');
  await reviewStatus.getByText('Membership calculation complete', { exact: true }).waitFor({ timeout: 90000 }).catch(async error => {
    throw new Error('Review status: ' + await reviewStatus.textContent(), { cause: error });
  });
  await cachedActivity;
  await page.getByRole('button', { name: 'Sources & details', exact: true }).click();
  await page.getByText('Source receipts and timings', { exact: true }).click();
  const sourceTable = page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Peak cycles reserved' }) });
  const sourceCalls = await sourceTable.locator('tbody tr').evaluateAll(rows =>
    rows.map(row => [row.cells[0].textContent, Number(row.cells[1].textContent)]));
  assert.deepEqual(sourceCalls, [['Membership', 9], ['Acquire pinned evidence, calculate and verify', 119]]);
  await activate(page.getByRole('button', { name: 'Close details', exact: true }));
  await page.getByRole('button', { name: 'Sources & details', exact: true }).waitFor();
  const liveMethods = ['begin_membership_review', 'execute_membership_review', 'subnet_activity_cached'];
  assert.deepEqual(methods, liveMethods);
  const count = protocol.length;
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
  await activate(other.getByText('Other Nodes (39)', { exact: true }));
  assert.equal(await other.locator('tbody tr').count(), 39);
  await activate(other.getByText('Other Nodes (39)', { exact: true }));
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
  await page.getByRole('button', { name: 'Generate review' }).click();
  const preview = page.locator('.markdown-preview');
  await preview.getByText('Subnet membership · 40 nodes.', { exact: true }).waitFor();
  await preview.getByText('The selected comparison would add 1 node and remove 1 node.', { exact: true }).waitFor();
  const additions = preview.getByRole('row').filter({ hasText: 'kaoz3-4okcl-' });
  const removals = preview.getByRole('row').filter({ hasText: 'tg4ec-b2g4p-' });
  assert.deepEqual(await additions.locator('ins').allTextContents(), [
    'Add', 'kaoz3-4okcl-24amq-v5y4k-vim56-4njvo-fwvyk-v4grq-kuqum-7zm3p-4qe', 'sh1', 'Digital Realty',
    'bvcsg-3od6r-jnydw-eysln-aql7w-td5zn-ay5m6-sibd2-jzojt-anwag-mqe',
    'lgp6d-brhlv-35izu-khc6p-rfszo-zdwng-xbtkh-xyvjg-y3due-7ha7t-uae', 'Sweden (SE)',
  ]);
  await removals.locator('del').getByText('Switzerland (CH)', { exact: true }).waitFor();
  assert.equal(await removals.locator('del').first().textContent(), 'Remove');
  const roster = preview.locator('details').filter({ hasText: 'Other Nodes (39)' });
  assert.equal(await roster.evaluate(details => details.open), false);
  await activate(roster.getByText('Other Nodes (39)', { exact: true }));
  assert.equal(await roster.locator('tbody tr:visible').count(), 39);
  const png = await preview.getByRole('img', { name: 'Report map. 41 unique nodes across both states · 41/41 located' }).evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    const pixels = ctx.getImageData(0, 270, canvas.width, canvas.height - 270).data;
    let green = 0, red = 0, borders = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (Math.abs(r - 191) + Math.abs(g - 226) + Math.abs(b - 196) < 6) green++;
      if (Math.abs(r - 237) + Math.abs(g - 201) + Math.abs(b - 200) < 9) red++;
      if (r < 197 && g < 205 && b < 196 && Math.abs(g - r) < 25 && Math.abs(b - r) < 17) borders++;
    }
    return { green, red, borders };
  });
  const capture = page.getByRole('button', { name: 'Capture accepted evidence', exact: true });
  assert.equal(await capture.isEnabled(), true);
  await capture.click();
  await page.getByText('Accepted evidence saved in Saved reviews.', { exact: true }).waitFor();
  assert.equal(protocol.length, count, 'Capturing the accepted comparison issued new source requests.');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download review package' }).click();
  const zip = resolve(output, 'production-review.zip');
  await (await pending).saveAs(zip);
  await writeFile(resolve(output, 'production-map.png'), execFileSync('unzip', ['-p', zip, 'map.png']));
  assert.ok(png.green > 100 && png.red > 10 && png.borders > 100, JSON.stringify(png));
  const markdown = execFileSync('unzip', ['-p', zip, 'review.md'], { encoding: 'utf8' });
  assert.match(markdown, /<ins>Sweden \(SE\)<\/ins>/);
  assert.match(markdown, /<del>Switzerland \(CH\)<\/del>/);
  assert.match(markdown, /\]\(map\.png\)/);
  assert.match(markdown, /Other Nodes \(39\)/);
  assert.match(markdown, /\[sh1\]\(https:\/\/dashboard\.internetcomputer\.org\/network\/centers\/sh1\)/);
  assert.equal(protocol.length, count, 'Display and report actions issued new source requests.');
  allowReviewer = false;
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByRole('button', { name: 'Open historical review', exact: true }).click();
  await page.getByRole('button', { name: 'Return to live review', exact: true }).waitFor();
  const savedPreview = page.locator('.markdown-preview');
  await savedPreview.getByText('Subnet membership · 40 nodes.', { exact: true }).waitFor();
  await savedPreview.locator('ins').getByText('Sweden (SE)', { exact: true }).waitFor();
  await savedPreview.locator('del').getByText('Switzerland (CH)', { exact: true }).waitFor();
  const retainedConclusion = 'I recommend rejection until the required explanation for removing the node is supplied.';
  await page.getByLabel('Reviewer summary', { exact: true }).fill(retainedConclusion);
  await savedPreview.getByText(retainedConclusion, { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Return to live review', exact: true }).click();
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByLabel('Select cases for bulk actions').check();
  await page.getByRole('button', { name: 'Select visible cases', exact: true }).click();
  await page.getByRole('button', { name: 'Prepare selected reviews', exact: true }).click();
  await page.getByText('1 packages saved locally.', { exact: true }).waitFor();
  const bulk = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download completed reviews', exact: true }).click();
  const retainedZip = resolve(output, 'offline-retained-reviews.zip');
  await (await bulk).saveAs(retainedZip);
  const { completed } = JSON.parse(execFileSync('unzip', ['-p', retainedZip, 'batch-index.json']));
  assert.equal(completed.length, 1);
  const retainedMarkdown = execFileSync('unzip', ['-p', retainedZip, completed[0].folder + '/review.md'], { encoding: 'utf8' });
  assert.ok(retainedMarkdown.includes(retainedConclusion));
  assert.match(retainedMarkdown, /\*\*VOTE\*\*: Pending\n\n\*\*TLDR\*\*: I recommend rejection/);
  assert.deepEqual(execFileSync('unzip', ['-p', retainedZip, completed[0].folder + '/map.png']),
    execFileSync('unzip', ['-p', zip, 'map.png']));
  assert.equal(protocol.length, count, 'Reopening or preparing locally retained evidence issued new source requests.');
  allowReviewer = true;
  const previous = methods.length;
  const oracle = JSON.parse(await readFile(new URL('../tests/source-fixture/data/historical/expected.json', import.meta.url), 'utf8'));
  const subnet = Object.keys(oracle.cases['nns-144954-recorded-open'].baselines)[0];
  await page.getByRole('button', { name: 'Subnet overview', exact: true }).click();
  await page.locator('#subnet-search input').fill(subnet);
  await page.getByRole('button', { name: 'Load subnet', exact: true }).click();
  await page.getByText('40 registered members · 40/40 located', { exact: true }).waitFor({ timeout: 90000 });
  assert.deepEqual(methods.slice(previous), ['subnet_snapshot_on_demand']);
  const afterOverview = protocol.length;
  await page.locator('#subnet-result .map-pin').first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('region', { name: 'Map location details' }).waitFor();
  assert.equal(protocol.length, afterOverview);
  assert.deepEqual(rejected, [], 'External network requests were attempted.');
  assert.deepEqual(await page.evaluate(() => window.policyViolations), []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ embeddedGateway: origin, exactProduction, certifiedResponses: observed.length,
    productionNetworkAllowlist: 'certified frontend assets and reviewer IC protocol routes',
    reviewProtocolRequests: count, reviewReviewerMethods: liveMethods, sourceCalls,
    mapAndReportProtocolRequests: 0, overviewReviewerCalls: methods.slice(previous), externalRequests: rejected.length, zoomedSwissFillPixels: screenRed, pixels: png }, null, 2));
} finally {
  await browser.close();
}
