import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { testCatalogue } from './test-cases/catalogue.mjs';

const directory = resolve(process.argv[2] ?? '.local/browser-review-capture');
await mkdir(directory, { recursive: true });
const { cases, assets } = await testCatalogue();
const subnet = cases.find(row => row.proposalIds.includes('145077') && row.asset)
  ?? cases.find(row => row.id === 'nns-144954-recorded-open');
const boundary = cases.find(row => row.boundary);
const bundle = await build({
  stdin: {
    resolveDir: new URL('.', import.meta.url).pathname, loader: 'js', contents: `
      import { openBundledReplay } from './src/bundled-replay.js';
      import { mountReviewLibrary } from './src/review-library.js';
      const fixtures = await Promise.all(${JSON.stringify([subnet, boundary])}.map(openBundledReplay));
      window.calls = [];
      const library = mountReviewLibrary((active, run) => active() ? run(new Proxy({}, {
        get(_, method) {
          return (...args) => {
            window.calls.push(method);
            const ids = args[0];
            if (method === 'api_boundary_review' && window.delayBoundary) {
              return new Promise(() => {});
            }
            if (method === 'subnet_activity_cached' && window.executed) {
              return Promise.resolve({ Ok: { outcome: { Ok: { proposals: [{ id: BigInt(window.executed),
                lifecycle: { Executed: null }, observed_at: BigInt(Date.now()) * 1000000n }] } } } });
            }
            return fixtures[method === 'api_boundary_review' ? 1 : 0][method](...args);
          };
        },
      })) : undefined, () => {}, () => 'subnet', true, true);
      document.body.append(library.section);
      window.ready = true;
    `,
  }, format: 'esm', bundle: true, write: false,
});
const server = createServer(async (req, res) => {
  const path = req.url.slice(1);
  if (path === 'app.js') { res.setHeader('content-type', 'text/javascript'); res.end(bundle.outputFiles[0].contents); }
  else if (path === 'styles.css') { res.setHeader('content-type', 'text/css'); res.end((await readFile(new URL('./styles.css', import.meta.url), 'utf8')) + '\n' + await readFile(new URL('./review-library.css', import.meta.url), 'utf8')); }
  else if (Object.hasOwn(assets, path)) { res.setHeader('content-type', 'application/json'); res.end(assets[path]); }
  else if (path === '') { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"><h1>Disposable capture rehearsal</h1><script type="module" src="/app.js"></script>'); }
  else { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port;
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, ignoreDefaultArgs: ['--disable-dev-shm-usage'], args: ['--no-sandbox', '--disable-gpu', '--disk-cache-size=1048576'] });
try {
  const context = await browser.newContext({ viewport: { width: 1350, height: 930 }, acceptDownloads: true,
    permissions: ['clipboard-read', 'clipboard-write'] });
  const external = [], errors = [], timings = {};
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url + '/')) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  const library = () => page.locator('.review-library');
  const button = name => library().getByRole('button', { name, exact: true });
  const subject = subnet.proposalIds[0];
  await library().getByText('Capture queue', { exact: true }).click();
  await library().getByLabel('Proposal IDs from Activity').fill(subject);
  await button('Add to capture queue').click();
  await page.getByText('Queue saved on this browser.').waitFor();
  const started = performance.now();
  await library().getByLabel('Review domain').selectOption({label:'API Boundary Membership'});
  await library().getByLabel('Proposal IDs from Activity').fill('990430');
  await button('Add to capture queue').click();
  await page.getByText('#990430 · API Boundary · Awaiting capture').waitFor();
  await page.evaluate(() => { window.delayBoundary = true; });
  await library().getByText('Saved reviews', { exact: true }).click();
  await button('Capture or resume').click();
  await library().locator('.saved-reviews').getByRole('button', { name: 'Open historical review', exact: true }).first().waitFor();
  timings.captureMs = Math.round(performance.now() - started);
  await page.getByText('#990430 · API Boundary · Capturing').waitFor();
  await page.waitForFunction(() => window.calls.includes('api_boundary_review'));
  const calls = await page.evaluate(() => window.calls);
  const exportCase = page.waitForEvent('download');
  await button('Export case').click();
  await (await exportCase).saveAs(resolve(directory, 'case.json'));
  const retained = JSON.parse(await readFile(resolve(directory, 'case.json'), 'utf8'));
  const evidence = JSON.parse(retained.body);
  const caseBytes = Buffer.byteLength(retained.body);
  await page.screenshot({ path: resolve(directory, 'capture-desktop.png') });
  await page.reload();
  await library().getByText('Capture queue', { exact: true }).click();
  await library().locator('.capture-operations li').filter({ hasText: /^#990430 · API Boundary · Capturing/ }).waitFor();
  await button('Capture or resume').click();
  await library().locator('.capture-operations li').filter({ hasText: /^#990430 · API Boundary · Comparison verified/ }).waitFor();
  const resumedCalls = await page.evaluate(() => window.calls);
  assert.deepEqual(resumedCalls, ['api_boundary_review']);
  await library().getByText('Saved reviews', { exact: true }).click();
  await library().getByText('Publication template and ledger', { exact: true }).click();
  await page.getByLabel('Review heading', { exact: true }).fill('Sample — reviewer');
  await page.getByLabel(/Labelled neuron links/).fill('Example reviewer | https://dashboard.internetcomputer.org/neuron/123');
  await page.getByLabel('Suggested vote, applied only when requested').fill('Example only');
  await page.getByLabel('Footer Markdown').fill('Local draft – fixture only');
  await page.getByLabel('Forum map link or placeholder').fill('[Map link]');
  await button('Save publication preparation').evaluate(control => control.click());
  await page.getByText('Publication preparation saved locally.').waitFor();
  await library().getByText('Publication template and ledger', { exact: true }).click();
  await library().getByRole('listitem').filter({ hasText: new RegExp('#' + subject + '.*Registry') })
    .filter({ has: page.getByRole('button', { name: 'Open historical review', exact: true }) }).first().getByRole('button', { name: 'Open historical review' }).click();
  await page.getByRole('heading', { name: /Historical capture/ }).waitFor();
  assert.equal(await page.getByLabel('Reviewer vote').inputValue(), 'Pending');
  await page.getByLabel('Reviewer summary', { exact: true }).fill('Original evidence is preserved.');
  await page.evaluate(id => { window.executed = id; }, subject);
  await button('Check current lifecycle').click();
  await page.getByText(/Current observation.*Executed/).waitFor();
  await page.evaluate(() => {
    const render = HTMLCanvasElement.prototype.toBlob;
    let once = true;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...rest) {
      if (once) { once = false; callback(null); }
      else render.call(this, callback, ...rest);
    };
  });
  await button('Download review package').click();
  await page.getByText(/Could not generate the map image/).waitFor();
  await page.screenshot({ path: resolve(directory, 'capture-on-image-failure.png') });
  const download = page.waitForEvent('download');
  await button('Download review package').click();
  await (await download).saveAs(resolve(directory, 'review.zip'));
  const nativeMap = page.waitForEvent('download');
  await button('Download map PNG').click();
  await (await nativeMap).saveAs(resolve(directory, 'direct-map.png'));
  assert.deepEqual(await readFile(resolve(directory, 'direct-map.png')),
    execFileSync('unzip', ['-p', resolve(directory, 'review.zip'), 'map.png']));
  await button('Copy Markdown').click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /Sample - reviewer/);
  assert.doesNotMatch(copied, /[–—]/);
  assert.doesNotMatch(copied, /Example only/);
  await writeFile(resolve(directory, 'clipboard.md'), copied);
  const editor = library().locator('.active-saved-review');
  assert.doesNotMatch(await editor.innerText(), /(?:^|\n)null(?:\n|$)/);
  const oldDownload = await button('Download map PNG').elementHandle();
  await button('Return to live review').click();
  assert.ok(!(await editor.isVisible()));
  const staleDownload = page.waitForEvent('download', { timeout: 700 }).then(() => true, () => false);
  await oldDownload.evaluate(node => node.click());
  assert.equal(await staleDownload, false);
  await library().getByRole('listitem').filter({ hasText: new RegExp('#' + subject + '.*Registry') })
    .filter({ has: page.getByRole('button', { name: 'Open historical review', exact: true }) }).first().getByRole('button', { name: 'Open historical review' }).click();
  assert.equal(await page.getByLabel('Reviewer summary', { exact: true }).inputValue(), 'Original evidence is preserved.');
  await library().getByText('Saved reviews', { exact: true }).click();
  const saved = page.waitForEvent('download');
  await button('Download prepared package').click();
  await (await saved).saveAs(resolve(directory, 'redownload.zip'));
  const zip = await readFile(resolve(directory, 'review.zip'));
  assert.deepEqual(zip, await readFile(resolve(directory, 'redownload.zip')));
  assert.deepEqual(await page.evaluate(() => window.calls), ['api_boundary_review', 'subnet_activity_cached']);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('heading', { name: /Historical capture/ }).scrollIntoViewIfNeeded();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth).slice(0, 10).map(el => el.className))));
  await page.screenshot({ path: resolve(directory, 'capture-mobile.png') });
  await library().getByLabel('Filter by proposal or capture').fill(subject);
  await library().getByLabel('Select cases for bulk actions').check();
  await button('Select visible cases').click();
  const bulk = page.waitForEvent('download');
  await button('Download completed reviews').click();
  await (await bulk).saveAs(resolve(directory, 'bulk.zip'));
  const batchIndex = JSON.parse(execFileSync('unzip', ['-p', resolve(directory, 'bulk.zip'), 'batch-index.json']));
  assert.equal(batchIndex.completed.length, 1);
  assert.deepEqual(await readFile(resolve(directory, 'direct-map.png')),
    execFileSync('unzip', ['-p', resolve(directory, 'bulk.zip'), batchIndex.completed[0].folder + '/map.png']));
  const other = await browser.newContext({ acceptDownloads: true });
  try {
    const fresh = await other.newPage();
    await fresh.goto(url);
    const imported = fresh.locator('.review-library');
    await imported.getByText('Saved reviews', { exact: true }).click();
    const upload = imported.getByLabel('Import portable case JSON');
    await upload.setInputFiles(resolve(directory, 'case.json'));
    await fresh.getByText(/Historical case imported/).waitFor();
    await imported.getByRole('button', { name: 'Open historical review', exact: true }).click();
    await fresh.getByRole('heading', { name: /Imported historical case/ }).waitFor();
    const altered = JSON.stringify({ ...retained, body: retained.body + ' ' });
    await upload.setInputFiles({ name: 'altered.json', mimeType: 'application/json', buffer: Buffer.from(altered) });
    await fresh.getByText(/review case hash does not match/).waitFor();
    assert.deepEqual(await fresh.evaluate(() => window.calls), []);
  } finally { await other.close(); }
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  await writeFile(resolve(directory, 'browser.json'), JSON.stringify({ subject, calls, timings, resumedCalls, caseBytes, packageBytes: zip.length, sourceUsage: evidence.sourceUsage,
    pngMatchesZip: true, imageFailureVisible: true, redownloadMatches: true, portableImport: true, malformedImportRejected: true, external, errors }, null, 2) + '\n');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
