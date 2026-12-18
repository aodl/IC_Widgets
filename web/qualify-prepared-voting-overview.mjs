import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const output = process.argv[2];
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = 'http://nexus.localhost';
const inspector = 'http://inspector.localhost';
const html = (await readFile(new URL('./prepared-overview.html', import.meta.url), 'utf8'))
  .replace('./app.js', '/fixture.js').replace('./styles.css', '/fixture.css');
const css = (await Promise.all(['./styles.css', './reviewer-experience.css', './review-library.css',
  '../prototypes/proposal-overview/style.css'].map(path => readFile(new URL(path, import.meta.url), 'utf8')))).join('\n');
const bundle = (await build({
  stdin: { resolveDir: new URL('.', import.meta.url).pathname, contents: `
    import { mountPreparedOverview } from './prepared-spike-page.mjs';
    const now = Math.floor(Date.now() / 1000);
    const nanos = seconds => BigInt(seconds) * 1_000_000_000n;
    const retained = id => ({ id: BigInt(id), title: ['Retained case'], family: ['Membership'],
      observed: [{ decision_status: 1, reward_status: [1], deadline_seconds: [BigInt(now + 60)],
        received_at_ns: nanos(now - 60) }],
      result_sha256: [new Uint8Array(32).fill(id)], evidence_basis: [], state: 'Prepared' });
    const discovered = (id, reward, deadline) => ({ id: BigInt(id), title: ['Discovery fixture'],
      decision: [4], reward_status: [reward], deadline: [BigInt(deadline)], observed_at: nanos(now),
      review_kind: [{ Membership: null }] });
    mountPreparedOverview({
      catalogue: async () => ({ complete_discovery: true, scanned_at_ns: [nanos(now - 60)],
        service: [{ enabled: false }], rows: [retained(11), retained(12), retained(13)] }),
    }, { discover: async retained => {
      if (retained.map(String).join(',') !== '11,12,13') throw new Error('Unexpected retained scope');
      return { coverage: { pagination_complete: true }, voting_pagination_complete: [true],
        proposals: [discovered(99, 1, now + 90)],
        retained_lifecycle: [[discovered(11, 1, now + 10), discovered(12, 2, now - 1)]] };
    } });
  ` },
  // This fixture isolates the presentation after catalogue verification. The
  // real Candid and certificate verification paths have separate qualification.
  plugins: [{ name: 'catalogue-presentation-fixture', setup(builder) {
    builder.onResolve({ filter: /^\.\/prepared-spike-catalogue\.mjs$/ }, args =>
      args.importer.endsWith('/prepared-spike-page.mjs') ? { path: args.path, namespace: 'fixture' } : null);
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const readPreparedCatalogue = value => value;' }));
  } }],
  bundle: true, write: false, format: 'esm',
})).outputFiles[0].text;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
const results = [];
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    const unexpected = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === host) return route.fulfill({ contentType: 'text/html',
        body: '<iframe title="Proposal overview" style="width:100%;height:860px" '
          + 'sandbox="allow-scripts allow-same-origin allow-downloads" src="' + inspector + '/proposals"></iframe>' });
      if (url.origin === inspector && url.pathname === '/proposals') return route.fulfill({ contentType: 'text/html', body: html });
      if (url.origin === inspector && url.pathname === '/fixture.js') return route.fulfill({ contentType: 'text/javascript', body: bundle });
      if (url.origin === inspector && url.pathname === '/fixture.css') return route.fulfill({ contentType: 'text/css', body: css });
      unexpected.push(url.href);
      return route.abort();
    });
    await page.clock.install({ time: new Date('2026-12-18T01:00:00Z') });
    await page.goto(host);
    const frame = page.frameLocator('iframe[title="Proposal overview"]');
    const list = frame.getByRole('list', { name: 'Prepared proposals' });
    const count = frame.locator('#accepting-count');
    const unverified = frame.locator('#unverified-count');
    await list.waitFor();
    assert.equal(await count.textContent(), '0');
    assert.equal(await unverified.textContent(), '3 unverified');
    await frame.getByRole('button', { name: 'Discover current proposals' }).click();
    await frame.getByText(/^Discovery complete for the searched/).waitFor();
    assert.equal(await count.textContent(), '1', 'Fresh votes must still be counted in the preparation list');
    assert.equal(await unverified.textContent(), '1 unverified');
    const accepted = list.getByRole('listitem').filter({ hasText: '#11 ·' });
    const closed = list.getByRole('listitem').filter({ hasText: '#12 ·' });
    await accepted.getByText('Accepting votes at the last Governance observation.').waitFor();
    await closed.getByText('Voting closed at the last Governance observation.').waitFor();
    await frame.getByText('Accepting votes in preparation list', { exact: true }).waitFor();
    if (output) await page.screenshot({ path: resolve(output, `voting-overview-${width}.png`) });
    await page.clock.fastForward(11_000);
    await accepted.getByText('The last observed deadline has passed. Voting status is unverified.').waitFor();
    assert.equal(await count.textContent(), '0');
    assert.equal(await unverified.textContent(), '2 unverified');
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    results.push({ width, initial: [0, 3], afterDiscovery: [1, 1], afterDeadline: [0, 2], requestsOutsideFixture: 0 });
    await page.close();
  }
  if (output) await writeFile(resolve(output, 'browser.json'), JSON.stringify(results, null, 2) + '\n');
  console.log('The desktop and mobile preparation counts stayed aligned with discovery and voting expiry.');
} finally {
  await browser.close();
}
