// Browser replay of the accepted #145276 evidence through the actual shared app and host.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [hostProject, evidence, output] = process.argv.slice(2).map(path => resolve(path));
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
await mkdir(output, { recursive: true });
const generated = name => join(output, name);
const profile = view => ({ ...process.env, DFX_NETWORK: 'local',
  CANISTER_ID_REVIEWER: 's34gv-3qaaa-aaaar-qcifa-cai', ...(view && {
    IC_WIDGET_EMBED_VIEW: view, IC_WIDGET_HOST_ORIGIN: hostOrigin,
  }) });
const requests = [];
const content = path => path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css'
  : path.endsWith('.json') ? 'application/json' : 'text/html';
const server = createServer(async (req, res) => {
  const hostname = req.headers.host.split(':')[0];
  const path = new URL(req.url, 'http://localhost').pathname;
  try {
    const name = ['/', '/embed'].includes(path) ? 'index.html' : path.slice(1);
    if (!/^[a-z][a-z0-9.-]*$/.test(name)) throw new Error('Invalid fixture path');
    const host = hostname === 'host.localhost';
    const files = host ? join(hostProject, 'web') : generated(hostname.split('.')[0]);
    const bytes = host && name === 'catalogue.json' ? JSON.stringify(catalogue) : await readFile(join(files, name));
    requests.push({ hostname, path });
    res.writeHead(200, { 'content-type': content(name),
      'content-security-policy': 'frame-ancestors ' + (['inspector.localhost', 'map.localhost'].includes(hostname)
        ? hostOrigin : "'none'") });
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = name => 'http://' + name + '.localhost:' + server.address().port;
const hostOrigin = origin('host');
const catalogue = JSON.parse(await readFile(join(hostProject, 'docs/examples/nns-review.json')));
catalogue.dashboard.views = catalogue.dashboard.views.filter(view => view.id === 'split-review');
catalogue.widgets = catalogue.widgets.filter(widget => widget.definition === 'split-inspector' || widget.definition === 'split-map');
for (const widget of catalogue.widgets) widget.origin = origin(widget.definition === 'split-inspector' ? 'inspector' : 'map');
for (const [dir, view] of [['standalone'], ['inspector', 'inspector'], ['map', 'map']]) {
  execFileSync('node', ['build.mjs', '--embed', generated(dir)], { cwd: new URL('.', import.meta.url), env: profile(view), stdio: 'inherit' });
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-gpu'] });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const out = {};
try {
  for (const width of (process.env.SPLIT_BROWSER_WIDTHS?.split(',').map(Number) ?? [1280, 390])) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, acceptDownloads: true });
    const outside = [], sourceRequests = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/')) sourceRequests.push(url.pathname);
      if (url.hostname.endsWith('.localhost') && url.port === String(server.address().port)) return route.continue();
      outside.push(url.origin);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    page.on('pageerror', error => console.error(error.message));
    await page.goto(origin('standalone'));
    await page.getByRole('button', { name: 'Subnet Split', exact: true }).click();
    await page.getByText('Saved split reviews', { exact: true }).click();
    await page.locator('.split-review').getByLabel('Import portable case JSON').setInputFiles(evidence);
    await page.getByText(/Saved split · #145276 · Registry 66961/).waitFor();
    const manuscript = page.getByRole('textbox', { name: 'Generated Markdown' });
    assert.match(await manuscript.inputValue(), /projected 26-node parent/);
    assert.match(await manuscript.inputValue(), /New subnet · ID assigned on execution/);
    assert.equal(await page.getByRole('group', { name: /projected result map/ }).count(), 2);
    if (width === 1280) {
      const [neutral] = await Promise.all([page.waitForEvent('download'),
        page.getByRole('button', { name: 'Download review package', exact: true }).click()]);
      await neutral.saveAs(generated('neutral-review.zip'));
      const markdown = await manuscript.inputValue();
      assert.match(markdown, /\*\*VOTE\*\*: Pending/);
      assert.doesNotMatch(markdown, /\*\*TLDR\*\*/);
      await writeFile(generated('neutral-review.md'), markdown);
    }
    await page.getByLabel('Reviewer summary', { exact: true }).fill('I recommend rejection until the required preparation order and synchronisation are established.');
    const [pkg] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download review package', exact: true }).click()]);
    const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download remaining subnet PNG' }).click()]);
    const [destination] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download new subnet PNG' }).click()]);
    for (const download of [pkg, png, destination]) await download.saveAs(generated(width + '-' + download.suggestedFilename()));
    const archive = generated(width + '-' + pkg.suggestedFilename());
    const manifest = JSON.parse(execFileSync('unzip', ['-p', archive, 'manifest.json']));
    assert.equal(manifest.caseSha256, '59fe59f20a9951264a1d66c54e37618bdd05c7be51710e5a7c1de661a71b2b76');
    assert.equal(await manuscript.inputValue(), execFileSync('unzip', ['-p', archive, 'review.md']).toString());
    for (const image of [png, destination]) {
      const name = image.suggestedFilename();
      const written = await readFile(generated(width + '-' + name));
      assert.deepEqual(written, execFileSync('unzip', ['-p', archive, name], { maxBuffer: 2 * 1024 * 1024 }));
      assert.equal(sha(written), manifest.files[name]);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth
      ? [...document.querySelectorAll('body *')].map(node => [node.tagName, node.className, Math.round(node.getBoundingClientRect().right)])
        .filter(([, , right]) => right > innerWidth).slice(0, 16) : []);
    assert.equal(overflow.length, 0, JSON.stringify(overflow));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.screenshot({ path: generated('standalone-' + width + '.png'), fullPage: true });
    await page.reload();
    await page.getByRole('button', { name: 'Subnet Split', exact: true }).click();
    await page.getByText('Saved split reviews', { exact: true }).click();
    await page.getByLabel('Saved split', { exact: true }).selectOption({ index: 1 });
    await page.getByText(/Saved split · #145276/).waitFor();
    assert.match(await page.getByLabel('Reviewer summary', { exact: true }).inputValue(), /I recommend rejection/);
    const [revision] = await Promise.all([page.waitForEvent('download'), page.getByText('Prepared revisions', { exact: true })
      .click().then(() => page.getByRole('button', { name: 'Download revision ' + sha(execFileSync('unzip',
        ['-p', archive, 'manifest.json'])).slice(0, 12), exact: true }).click())]);
    assert.deepEqual(await readFile(await revision.path()), await readFile(archive));
    await page.getByText('Review library and capture queue', { exact: true }).click();
    const savedLibrary = page.locator('.saved-reviews');
    await savedLibrary.getByText('Saved reviews', { exact: true }).click();
    await savedLibrary.getByText(/Split #145276 · Registry/).waitFor();
    await savedLibrary.getByLabel('Select cases for bulk actions').check();
    await savedLibrary.getByRole('button', { name: 'Select visible cases', exact: true }).click();
    await savedLibrary.getByRole('button', { name: 'Prepare selected reviews', exact: true }).click();
    await page.getByText(/packages saved locally/).waitFor();
    const [bulk] = await Promise.all([page.waitForEvent('download'),
      savedLibrary.getByRole('button', { name: 'Download completed reviews', exact: true }).click()]);
    const batch = await bulk.path();
    const nested = execFileSync('unzip', ['-p', batch, 'proposal-145276/' + manifest.caseSha256 + '/split-review.zip'],
      { maxBuffer: 3 * 1024 * 1024 });
    assert.deepEqual(nested, await readFile(archive));
    page.on('dialog', dialog => void dialog.accept());
    const deleteName = 'Delete revision ' + sha(execFileSync('unzip', ['-p', archive, 'manifest.json'])).slice(0, 12);
    await page.getByRole('button', { name: deleteName, exact: true }).click();
    await page.getByRole('button', { name: deleteName, exact: true }).waitFor({ state: 'detached' });
    await page.getByText('Technical evidence', { exact: true }).click();
    await page.getByRole('button', { name: /Delete local split case/ }).click();
    await page.getByText('Local split case and its packages were deleted.', { exact: true }).waitFor();


    await page.goto(hostOrigin);
    await page.getByRole('button', { name: 'Open prepared example' }).click();
    const inspector = page.frameLocator('iframe[title="Subnet Split Review"]');
    await inspector.getByText('Review library and capture queue', { exact: true }).click();
    const library = inspector.locator('.saved-reviews');
    await library.getByText('Saved reviews', { exact: true }).click();
    await library.getByLabel('Import portable case JSON').setInputFiles(evidence);
    const remaining = page.frameLocator('iframe[title="Remaining subnet map"]');
    const moved = page.frameLocator('iframe[title="New subnet map"]');
    await remaining.locator('#map-widget-status').getByText(/Remaining subnet · projected parent 26 → result 13/).waitFor();
    await moved.locator('#map-widget-status').getByText(/New subnet · projected parent 26 → result 13/).waitFor();
    const pages = () => requests.filter(row => ['inspector.localhost', 'map.localhost'].includes(row.hostname) && row.path === '/embed').length;
    const framesBefore = pages();
    await page.locator('iframe[title="Subnet Split Review"]').evaluate(node => { node.dataset.retainedFrame = 'true'; });
    await page.getByRole('button', { name: 'Focus Subnet Split Review', exact: true }).click();
    assert.equal(await inspector.getByRole('group', { name: /projected result map/ }).count(), 0);
    await page.getByRole('button', { name: 'Return to dashboard' }).click();
    assert.equal(await page.locator('iframe[title="Subnet Split Review"]').getAttribute('data-retained-frame'), 'true');
    assert.equal(pages(), framesBefore);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.screenshot({ path: generated('composed-' + width + '.png'), fullPage: true });
    for (const [key, title, frame] of [
      ['remaining', 'Remaining subnet map', remaining], ['destination', 'New subnet map', moved],
    ]) {
      const iframe = page.locator('iframe[title="' + title + '"]');
      await iframe.scrollIntoViewIfNeeded();
      await frame.getByText(/13 registered members · 13\/13 located/).waitFor();
      await iframe.screenshot({ path: generated('composed-' + key + '-' + width + '.png') });
    }
    await inspector.getByRole('button', { name: 'Return to live review', exact: true }).click();
    await inspector.getByLabel('Split proposal ID').fill('0');
    await inspector.getByRole('button', { name: 'Inspect split' }).click();
    await inspector.getByText(/Enter a split and up to three distinct/).waitFor();
    try {
      await remaining.getByText('Select an accepted split comparison.', { exact: true }).waitFor();
      await moved.getByText('Select an accepted split comparison.', { exact: true }).waitFor();
    } catch (error) {
      console.log('Consumer statuses', await remaining.locator('#map-widget-status').textContent(),
        await moved.locator('#map-widget-status').textContent());
      throw error;
    }
    assert.deepEqual(outside, []);
    assert.deepEqual(sourceRequests, []);
    out[width] = { independentMaps: 2, frameReloadsOnFocusAndReturn: 0, sourceRequests: sourceRequests.length,
      matchingMaps: 2, preservedRevision: true, originalRegistryPin: manifest.registry };
    await context.close();
  }
  console.log(JSON.stringify(out, null, 2));
} finally {
  await browser.close();
  server.close();
}
