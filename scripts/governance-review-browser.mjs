import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { retainReviewMaps } from './governance-review-maps.mjs';

const started = performance.now();
const [proposal, directory] = process.argv.slice(2);
assert.match(proposal, /^[1-9][0-9]{0,19}$/);
assert.ok(directory);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const { Cbor } = await import(process.env.IC_AGENT_MODULE ?? '@icp-sdk/core/agent');
const nexus = 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net';
const inspector = 'https://mepoc-vyaaa-aaaas-am2cq-cai.icp.net';
const reviewer = 's34gv-3qaaa-aaaar-qcifa-cai';
const reviewCalls = new Set([
  'subnet_activity_overview', 'subnet_activity_cached', 'inspect_proposal_operation',
  'begin_membership_review', 'execute_membership_review', 'observe_administration',
  'api_boundary_review', 'observe_subnet_split', 'capture_firewall_review',
]);
const updates = [];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--disable-background-networking', '--disable-quic'],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 900 }, serviceWorkers: 'block', acceptDownloads: true,
  });
  await context.routeWebSocket('**/*', socket => socket.close());
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'blob:' && url.origin === inspector && request.method() === 'GET') return route.continue();
    if ([nexus, inspector].includes(url.origin) && request.method() === 'GET') return route.continue();
    if (url.origin !== 'https://icp-api.io') return route.abort();
    if (request.method() === 'GET' && url.pathname === '/api/v2/status') return route.continue();
    const prefix = '/api/v[234]/canister/' + reviewer + '/';
    if (!new RegExp('^' + prefix + '(?:query|read_state|call)$').test(url.pathname)) {
      return route.abort();
    }
    if (request.method() === 'OPTIONS') return route.continue();
    if (request.method() !== 'POST') return route.abort();
    if (url.pathname.endsWith('/call')) {
      try {
        const envelope = Cbor.decode(new Uint8Array(request.postDataBuffer()));
        const call = envelope.content;
        const sender = Buffer.from(call.sender);
        const key = Buffer.from(envelope.sender_pubkey ?? []);
        const pageIdentity = key.length === 44 && !envelope.sender_delegation
          && sender.equals(Buffer.concat([createHash('sha224').update(key).digest(), Buffer.from([2])]));
        if (!pageIdentity || !reviewCalls.has(call.method_name)
            || updates.length >= 5) {
          console.error('Blocked Reviewer method', call.method_name);
          return route.abort();
        }
        updates.push(call.method_name);
      } catch (error) {
        console.error('Could not decode the Reviewer request', error.message);
        return route.abort();
      }
    }
    return route.continue();
  });
  const page = await context.newPage();
  await page.goto(nexus, { waitUntil: 'domcontentloaded', timeout: 20000 });
  const overview = page.frameLocator('iframe[src^="' + inspector + '/proposals"]');
  const section = overview.getByRole('region', { name: 'Current proposal discovery' });
  await section.getByRole('button', { name: 'Discover current proposals', exact: true }).click({ timeout: 20000 });
  const status = section.getByRole('status');
  await status.locator('xpath=self::*[starts-with(normalize-space(.), "Discovery ")]').waitFor({ timeout: 60000 });
  const discovery = await status.innerText();
  if (discovery.startsWith('Discovery failed')) throw new Error(discovery);
  const row = section.getByRole('listitem').filter({ hasText: new RegExp('^#' + proposal + ' ·') });
  const discovered = await row.count() === 1 ? (await row.innerText()).slice(0, 3000) : null;
  const link = row.getByRole('link', { name: new RegExp('^Open .+ review for #' + proposal + '$') });
  let review = null;
  let reviewRoute = null;
  let reviewView;
  let reviewPage = page;
  if (await link.count() === 1) {
    const target = new URL(await link.getAttribute('href'), inspector);
    assert.equal(target.origin, inspector);
    assert.equal(target.pathname, '/embed');
    assert.equal(target.searchParams.get('proposal'), proposal);
    if (await link.getAttribute('target') !== '_blank') {
      await link.click();
      const input = overview.getByLabel('Live proposal ID', { exact: true });
      assert.equal(await input.inputValue({ timeout: 12000 }), proposal);
      await overview.getByRole('button', { name: 'Inspect proposal ID', exact: true }).click();
      await overview.getByRole('link', { name: '#' + proposal, exact: true }).first().waitFor({ timeout: 35000 });
      review = (await overview.locator('body').innerText()).slice(0, 18000);
      reviewView = overview;
      reviewRoute = 'overview review link in the existing frame';
    } else {
      const [opened] = await Promise.all([context.waitForEvent('page', { timeout: 10000 }), link.click()]);
      await opened.waitForLoadState('domcontentloaded', { timeout: 15000 });
      const progress = opened.getByText(/^(?:Observing the proposal|Identifying proposal|Preparing Membership|Loading review)/).first();
      await opened.waitForTimeout(1200);
      if (await progress.isVisible()) await progress.waitFor({ state: 'hidden', timeout: 40000 });
      review = (await opened.locator('body').innerText()).slice(0, 18000);
      reviewView = reviewPage = opened;
      reviewRoute = 'overview review link';
    }
  } else if (discovered && [47, 53, 54].includes(Number(process.argv[4]))) {
    await page.getByRole('button', { name: 'Workspace', exact: true }).click();
    await page.getByRole('button', { name: 'Subnet operations review', exact: true }).click();
    const panel = page.frameLocator('iframe[title="Subnet operations review"][src^="' + inspector + '/"]');
    await panel.getByLabel('Live proposal ID', { exact: true }).fill(proposal, { timeout: 12000 });
    await panel.getByRole('button', { name: 'Inspect proposal ID', exact: true }).click();
    await panel.getByRole('link', { name: '#' + proposal, exact: true }).first().waitFor({ timeout: 35000 });
    review = (await panel.locator('body').innerText()).slice(0, 18000);
    reviewView = panel;
    reviewRoute = 'Workspace, Subnet operations review, entered proposal ID';
  }
  const maps = reviewView ? await retainReviewMaps(reviewPage, reviewView, inspector, proposal,
    directory, 145000 - (performance.now() - started)) : [];
  const forumThreads = reviewView ? [...new Set(await reviewView.locator('a[href^="https://forum.dfinity.org/t/"]').evaluateAll(
    links => links.map(link => link.getAttribute('href')).filter(
      href => /^https:\/\/forum\.dfinity\.org\/t\/[a-z0-9-]+\/\d+(?:\/\d+)?$/i.test(href))))].slice(0, 4) : [];
  await page.screenshot({ path: directory + '/nexus.png', timeout: 10000 });
  await writeFile(directory + '/browser.json', JSON.stringify({
    proposal, checkedAt: new Date().toISOString(), nexus, discovery, discovered, reviewRoute, review, updates, maps, forumThreads,
  }, null, 2) + '\n');
} finally {
  await browser.close();
}
