import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { nexusFixtureAsset, nexusFixtureCatalogue } from '../../prototypes/proposal-overview/nexus-fixture.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:18746';
const out = process.argv[3] ?? '.local/composition-design/screens';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
await mkdir(out, { recursive: true });
const measurements = [];

try {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const requests = [];
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      requests.push(url.href);
      return url.origin === base ? route.continue() : route.abort('blockedbyclient');
    });
    const start = performance.now();
    await page.goto(base);
    await page.getByRole('heading', { name: 'Node Details', exact: true }).waitFor();
    const cold = performance.now() - start;
    const sample = requests.length;
    const interactions = [];
    const open = async label => {
      const time = performance.now();
      await page.getByRole('navigation').getByRole('link', { name: label, exact: true }).click();
      return time;
    };
    const shot = name => page.screenshot({ path: join(out, width + '-' + name + '.png') });
    const warmed = performance.now();
    const query = page.getByLabel('Node principal').first();
    const incoming = await query.inputValue();
    await page.getByRole('button', { name: 'Inspect recorded node' }).click();
    const details = page.locator('.node-evidence');
    await details.getByText('Assignment not established by the supplied evidence.').waitFor();
    const alone = await details.locator('dl').innerText();
    interactions.push({ view: 'Node Details', elapsedMs: performance.now() - warmed, actions: 1 });
    await shot('node');
    await query.fill('aaaaa-aa');
    assert.equal(await details.count(), 0);
    await page.getByRole('button', { name: 'Inspect recorded node' }).click();
    await page.getByText('No node evidence for this principal in the recorded case.').waitFor();
    await query.fill('');
    assert.equal(await details.count(), 0);

    let time = await open('Subnet Details');
    await page.getByText('Inspect a node', { exact: true }).click();
    await page.getByLabel('Node', { exact: true }).selectOption({ index: 1 });
    await details.getByText('Observed subnet membership', { exact: false }).waitFor();
    interactions.push({ view: 'Subnet Details', elapsedMs: performance.now() - time, actions: 3 });
    await shot('subnet');
    const topology = page.getByText('Decentralisation of the observed roster', { exact: true });
    await topology.click();
    await topology.scrollIntoViewIfNeeded();
    if (width === 1280) await shot('decentralisation');

    time = await open('Membership');
    await page.getByText('Inspect a node', { exact: true }).click();
    await page.getByLabel('Node', { exact: true }).selectOption(incoming);
    assert.equal(await details.locator('dl').innerText(), alone);
    interactions.push({ view: 'Membership', elapsedMs: performance.now() - time, actions: 3 });
    await page.getByRole('heading', { name: 'Membership #145679' }).scrollIntoViewIfNeeded();
    await shot('membership');

    time = await open('Split');
    await page.getByText(/Observed parent 13 nodes.*Projected parent 26 nodes/).waitFor();
    assert.equal(await page.getByText('13 projected members').count(), 2);
    assert.equal(await page.locator('.map-frame').count(), 2);
    assert.equal(await details.count(), 0);
    interactions.push({ view: 'Split', elapsedMs: performance.now() - time, actions: 1 });
    await shot('split');

    time = await open('Merge');
    await page.getByText(/11 observed source ranges · 10 overlap findings/).waitFor();
    await page.getByText(/13-node committee would host both workloads/).waitFor();
    assert.equal(await page.getByText('13 registered members', { exact: true }).count(), 2);
    assert.equal(await page.locator('.map-frame').count(), 2);
    interactions.push({ view: 'Merge', elapsedMs: performance.now() - time, actions: 1 });
    await shot('merge');

    assert.equal(requests.length, sample);
    assert.ok(requests.every(url => new URL(url).origin === base && !url.includes('/api/')));
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    measurements.push({ width, coldMs: cold, localRequests: requests.map(url => new URL(url).pathname),
      newRequestsAfterLoad: requests.length - sample, nativeSourceCalls: 0, extraFrames: await page.locator('iframe').count(),
      interactions });
    await context.close();
  }
  const nexus = 'http://nexus.localhost:8690';
  const root = process.env.PREPARED_NEXUS_ROOT ?? '../Network_Nexus_Proposal_Overview';
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const routes = [];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    routes.push(url.href);
    if (url.origin === nexus) {
      if (url.pathname === '/catalogue.json') {
        return route.fulfill({ json: nexusFixtureCatalogue({ definition: 'composable-evidence-demo', title: 'Node evidence',
          origin: base, id: 'composable-evidence-demo', dashboardTitle: 'Composable evidence' }) });
      }
      const asset = await nexusFixtureAsset(root, url.pathname);
      return route.fulfill(asset ?? { status: 404 });
    }
    if (url.origin === base && url.pathname === '/embed') {
      return route.fulfill({ body: await readFile(new URL('./demo.html', import.meta.url)), contentType: 'text/html',
        headers: { 'content-security-policy': 'frame-ancestors ' + nexus } });
    }
    return url.origin === base ? route.continue() : route.abort('blockedbyclient');
  });
  await page.goto(nexus);
  const frame = page.frameLocator('iframe[title="Node evidence"]');
  await frame.locator('[data-connected="true"]').waitFor();
  await frame.getByRole('button', { name: 'Inspect recorded node' }).click();
  await frame.getByText('Assignment not established by the supplied evidence.').waitFor();
  await page.getByRole('button', { name: 'Focus Node evidence' }).click();
  await frame.getByText('Assignment not established by the supplied evidence.').waitFor();
  await page.getByRole('button', { name: 'Return to dashboard' }).click();
  await frame.getByText('Assignment not established by the supplied evidence.').waitFor();
  assert.equal(await page.locator('iframe').count(), 1);
  assert.ok(routes.every(url => [base, nexus].includes(new URL(url).origin) && !url.includes('/api/')));
  await page.screenshot({ path: join(out, '1280-nexus.png') });
  await context.close();
  await writeFile(join(out, 'browser.json'), JSON.stringify({ standalone: measurements,
    nexus: { exactOriginHandshake: true, focusReturnPreservedSelection: true, frames: 1, nativeSourceCalls: 0 } },
  null, 2) + '\n');
} finally {
  await browser.close();
}
