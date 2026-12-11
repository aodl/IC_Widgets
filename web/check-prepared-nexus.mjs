import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { nexusFixtureAsset, nexusFixtureCatalogue } from '../prototypes/proposal-overview/nexus-fixture.mjs';

const title = 'Proposal overview';
const definition = 'certified-proposal-overview';
const id = 'certified-overview-fixture';
const dashboardTitle = 'Prepared proposal dashboard';
const origin = 'http://nexus.localhost:8690';
const policy = "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; ";
const measure = process.env.PREPARED_NEXUS_MEASURE === '1';

export function preparedNexusFixture(root, widgetOrigin) {
  if (!root) throw new Error('Set PREPARED_NEXUS_ROOT to the Nexus checkout.');
  const foreign = [];
  const widgetPolicy = policy + "style-src-attr 'none'; frame-src 'none'; frame-ancestors " + origin;
  const headers = { 'content-security-policy': policy + "frame-ancestors 'none'; frame-src " + widgetOrigin, 'cache-control': 'no-store' };
  return {
    origin, foreign, widgetPolicy,
    async serve(fulfill, path) {
      if (path === '/catalogue.json') {
        return fulfill({ headers, json: nexusFixtureCatalogue({
          definition, title, origin: widgetOrigin, id, dashboardTitle, downloads: true,
        }) });
      }
      const file = await nexusFixtureAsset(root, path);
      return file ? fulfill({ ...file, headers }) : fulfill({ status: 404 });
    },
    embed(path) {
      if (path === '/embed-handshake.js') {
        return { body: 'import { acceptHost } from "./widget-entry.js"; acceptHost(' + JSON.stringify(origin) + ', () => {});',
          contentType: 'text/javascript' };
      }
      if (['/widget-entry.js', '/bridge.js', '/composition.js'].includes(path)) {
        return readFile(resolve(root, 'web', path.slice(1))).then(body => ({ body, contentType: 'text/javascript' }));
      }
    },
  };
}

export async function checkPreparedNexus(page, replica, queryPaths, widgetDocuments, start) {
  const iframe = page.locator('iframe[title="' + title + '"]');
  const frame = page.frameLocator('iframe[title="' + title + '"]');
  const open = frame.getByRole('button', { name: 'Open Membership proposal #90' });
  const registry = frame.locator('#review > p').filter({ hasText: /^Registry \d+ · Checked/ });
  const focus = page.getByRole('button', { name: 'Focus ' + title });
  const returnDashboard = page.getByRole('button', { name: 'Return to dashboard', exact: true });
  await open.waitFor();
  const overviewMs = Math.round(performance.now() - start);
  await page.getByText('Connected', { exact: true }).waitFor({ state: 'attached' });
  assert.equal(await iframe.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-downloads');
  assert.equal(await frame.locator('html').evaluate(html => html.scrollWidth > html.clientWidth), false);
  if (measure) {
    await measureTwenty('Warm certified catalogue', async () => {
      const previous = queryPaths.length;
      const started = performance.now();
      await frame.getByRole('button', { name: 'Refresh proposal list' }).click();
      await frame.locator('#status').filter({ hasText: /Governance scan (?:complete|incomplete)/ }).waitFor();
      assert.ok(queryPaths.slice(previous).some(path => path.endsWith('/query')));
      return performance.now() - started;
    });
  }

  await focus.focus();
  await page.keyboard.press('Enter');
  await returnDashboard.waitFor();
  await open.focus();
  const detailStart = performance.now();
  await page.keyboard.press('Enter');
  await frame.getByText('The proposed result has 50 nodes. 1 join and 1 leave.', { exact: true }).waitFor();
  const detailMs = Math.round(performance.now() - detailStart);
  const pin = await registry.textContent();
  const activeQueries = queryPaths.length;
  const activeDocuments = widgetDocuments.length;
  await returnDashboard.click();
  assert.equal(await focus.evaluate(button => button === document.activeElement), true);
  assert.equal(await registry.textContent(), pin);
  assert.equal(queryPaths.length, activeQueries);
  assert.equal(widgetDocuments.length, activeDocuments);

  await frame.getByRole('button', { name: 'Retain evidence' }).click();
  await frame.getByText('Evidence saved in this browser.', { exact: true }).waitFor();
  await frame.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await open.evaluate(button => button === button.ownerDocument.activeElement), true);
  await frame.getByText('Saved reviews', { exact: true }).click();
  const reopen = frame.getByRole('button', { name: 'Open saved Membership evidence #90' });
  await reopen.click();
  const summary = frame.getByRole('textbox', { name: 'Reviewer summary', exact: true });
  const note = 'Confirm the registered committee changes before proceeding.';
  await summary.fill(note);
  await frame.getByRole('button', { name: 'Prepare and retain review ZIP' }).click();
  await frame.getByText(/Review ZIP prepared and retained/).waitFor();
  async function download(button) {
    const pending = page.waitForEvent('download');
    await button.click();
    return (await pending).path();
  }
  const reviewZip = frame.getByRole('button', { name: /^Download review ZIP / });
  const beforeZip = await download(reviewZip);
  assert.match(execFileSync('unzip', ['-p', beforeZip, 'review.md']).toString(), /\*\*VOTE\*\*: Pending/);
  assert.ok(execFileSync('unzip', ['-p', beforeZip, 'review.md']).toString().includes(note));

  await page.getByRole('button', { name: 'Other workspace', exact: true }).click();
  await page.getByRole('button', { name: title, exact: true }).click();
  assert.equal(await summary.inputValue(), note);
  assert.equal(widgetDocuments.length, activeDocuments);
  await page.getByRole('button', { name: 'Edit dashboard' }).click();
  await page.getByRole('button', { name: 'Save dashboard' }).click();
  await page.getByText('Dashboard saved in this browser.', { exact: true }).waitFor();
  const exported = await download(page.getByRole('button', { name: 'Export dashboard' }));
  const bytes = await readFile(exported, 'utf8');
  const saved = JSON.parse(bytes);
  assert.equal(saved.id, id);
  assert.equal(saved.revision, 1);
  assert.deepEqual(saved.views.map(view => view.id), ['overview', 'independent']);
  assert.deepEqual(saved.views[0].widgets[0].configuration, { version: 1, value: {} });
  assert.ok(!bytes.includes(note));

  replica.unavailable = true;
  await page.reload();
  await page.getByText('Connected', { exact: true }).waitFor({ state: 'attached' });
  await frame.getByText('The proposal list could not be verified.', { exact: true }).waitFor();
  await frame.getByText('Saved reviews', { exact: true }).click();
  await reopen.click();
  assert.equal(await registry.textContent(), pin);
  assert.equal(await summary.inputValue(), note);
  assert.deepEqual(await readFile(await download(reviewZip)), await readFile(beforeZip));
  if (measure) {
    const previous = queryPaths.length;
    await measureTwenty('Locally held certified review', async () => {
      await frame.getByRole('button', { name: 'Back to proposals' }).click();
      const started = performance.now();
      await reopen.click();
      await registry.waitFor();
      await summary.waitFor();
      return performance.now() - started;
    });
    assert.equal(queryPaths.length, previous);
  }
  console.log(`Certified Nexus composition at 390 px: ${overviewMs} ms to the overview, ${detailMs} ms to the cached network result. Focus, saved dashboard and offline ZIP verified.`);
}

async function measureTwenty(label, run) {
  const values = [];
  for (let count = 0; count < 20; count++) values.push(await run());
  values.sort((a, b) => a - b);
  console.log(`${label} at 390 px (n=20): p50 ${Math.round(values[9])} ms, p95 ${Math.round(values[18])} ms, range ${Math.round(values[0])}–${Math.round(values[19])} ms.`);
}
