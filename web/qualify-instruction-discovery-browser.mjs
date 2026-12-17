import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const assets = resolve(process.argv[2]);
const output = process.argv[3];
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const host = 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net';
const inspector = 'https://mepoc-vyaaa-aaaas-am2cq-cai.icp.net';
const sandbox = 'allow-scripts allow-same-origin allow-downloads';
const html = (await readFile(new URL('./prepared-overview.html', import.meta.url), 'utf8'))
  .replace('./app.js', '/fixture.js').replace('./styles.css', '/fixture.css');
const embed = await readFile(resolve(assets, 'index.html'), 'utf8');
const css = await readFile(new URL('../prototypes/proposal-overview/style.css', import.meta.url));
const bundle = (await build({
  stdin: { resolveDir: new URL('.', import.meta.url).pathname, contents: `
    import { mountPreparedOverview } from './prepared-spike-page.mjs';
    const row = (id, fn, family) => ({id: BigInt(id), function: [fn], title: ['Fixture instruction'],
      decision: [4], reward_status: [1], deadline: [1797866547n],
      review_kind: family ? [{[family]: null}] : [], observed_at: 1797521124000000000n});
    mountPreparedOverview({catalogue: () => new Promise(() => {})}, {discover: async retained => {
      if (retained.length) throw new Error('The fixture has no retained rows');
      return {coverage: {pagination_complete: true}, voting_pagination_complete: [true],
        proposals: [row(145762, 47, 'Unsupported'), row(145703, 54, 'Unsupported'),
          row(145099, 53, 'Unsupported'), row(900, 999, 'Unsupported'), row(901, 47)]};
    }});
  ` },
  bundle: true, write: false, format: 'esm',
})).outputFiles[0].text;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    const attemptedUpdates = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.context().route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === host) return route.fulfill({ contentType: 'text/html',
        body: '<div style="height:860px"><iframe title="Proposal overview" style="width:100%;height:100%" sandbox="'
          + sandbox + '" src="' + inspector + '/proposals"></iframe></div>' });
      if (url.origin !== inspector) {
        if (route.request().method() === 'POST' && url.pathname.endsWith('/call')) attemptedUpdates.push(url.pathname);
        return route.abort();
      }
      if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'text/javascript', body: bundle });
      if (url.pathname === '/fixture.css') return route.fulfill({ contentType: 'text/css', body: css });
      if (url.pathname === '/embed') return route.fulfill({ contentType: 'text/html', body: embed });
      if (url.pathname === '/proposals') return route.fulfill({ contentType: 'text/html', body: html });
      if (/^\/(app|styles)\.[a-f0-9]{64}\.(js|css)$/.test(url.pathname)) {
        return route.fulfill({ contentType: url.pathname.endsWith('.js') ? 'text/javascript' : 'text/css',
          body: await readFile(resolve(assets, url.pathname.slice(1))) });
      }
      return route.abort();
    });

    await page.goto(host);
    const frame = page.frameLocator('iframe[title="Proposal overview"]');
    const discovery = frame.getByRole('region', { name: 'Current proposal discovery' });
    await discovery.getByRole('button', { name: 'Discover current proposals' }).click();
    for (const id of [145762, 145703, 145099]) {
      const row = discovery.getByRole('listitem').filter({ hasText: new RegExp('^#' + id + ' ·') });
      assert.match(await row.innerText(), /Executed · Accepting votes at observation · Subnet operations · Instruction only/);
      const link = row.getByRole('link');
      assert.equal(await link.getAttribute('href'), '/embed?proposal=' + id);
      assert.equal(await link.getAttribute('target'), null);
    }
    for (const id of [900, 901]) {
      const row = discovery.getByRole('listitem').filter({ hasText: new RegExp('^#' + id + ' ·') });
      assert.equal(await row.getByRole('link').count(), 0);
    }
    if (output) await page.screenshot({ path: resolve(output, 'sandbox-discovery-' + width + '.png') });
    await discovery.getByRole('link', { name: 'Open Subnet operations review for #145762' }).click();
    assert.equal(await frame.getByLabel('Live proposal ID').inputValue(), '145762');
    assert.equal(page.context().pages().length, 1);
    assert.deepEqual(attemptedUpdates, []);
    if (output) await page.screenshot({ path: resolve(output, 'sandbox-inspector-' + width + '.png') });
    await frame.getByRole('button', { name: 'Back to proposal overview' }).click();
    await discovery.getByRole('button', { name: 'Discover current proposals' }).waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(attemptedUpdates, []);
    console.log(width + 'px: instruction links, existing sandbox, prefilled proposal, explicit review, return');
    await page.close();
  }
} finally {
  await browser.close();
}
