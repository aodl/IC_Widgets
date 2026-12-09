import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { localCanisters, verifyEmbeddedGateway } from './verify-embedded-frontend.mjs';

const [arg, output] = process.argv.slice(2);
const project = resolve(arg);
const [host, activity, inspector] = await Promise.all(['nx_host', 'nx_activity', 'nx_inspector'].map(alias => localCanisters(project, alias)));
const certified = await Promise.all(['nx_activity', 'nx_inspector'].map(alias => verifyEmbeddedGateway(project, alias)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const context = await browser.newContext({ viewport: { width: 1400, height: 920 }, acceptDownloads: true, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    const send = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function(message, ...args) {
      const subject = message?.type === 'outputs.replace' && message.values.subject;
      const proposals = subject?.value?.proposals;
      const mode = window.membershipTestMode;
      if (Array.isArray(proposals) && mode) {
        if (mode === 'oversized') subject.revision = 'x'.repeat(241);
        if (mode === 'duplicate') proposals.push(proposals[0]);
        if (mode === 'invalid') proposals[0] = null;
        if (mode === 'stale') message.generation = 0;
        window.membershipTestCount = (window.membershipTestCount ?? 0) + 1;
      }
      return send.call(this, message, ...args);
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  const errors = [], external = [];
  await context.route('**/*', route => {
    if ([host, activity, inspector].some(endpoint => route.request().url().startsWith(endpoint.origin + '/'))) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(host.origin + '/');
  const source = page.frameLocator('iframe[title="Subnet Activity"]');
  const destination = page.frameLocator('iframe[title="Membership inspector"]');
  const library = destination.locator('.review-library');
  const selectedIDs = async () => (await library.locator('ol > li').allTextContents()).map(row => row.match(/^#(\d+)/)?.[1]).sort();
  const choose = async (count, explicit) => {
    const list = source.locator('details').filter({ has: source.getByText('Select proposals to capture', { exact: true }) });
    if (await list.getAttribute('open') === null) await list.locator('summary').click();
    const boxes = list.getByRole('checkbox');
    await boxes.last().waitFor({ timeout: 90_000 });
    const ids = await boxes.evaluateAll((items, { count, explicit }) => items.flatMap((box, index) => {
      const id = box.parentElement.textContent.match(/#(\d+)/)[1];
      box.checked = explicit ? explicit.includes(id) : index < count;
      return box.checked ? [id] : [];
    }), { count, explicit });
    await list.getByRole('button', { name: 'Add selected to capture queue' }).click();
    return ids.sort();
  };
  const sent = [];
  for (const count of [1, 11, 32]) {
    const ids = await choose(count);
    await library.locator('ol > li').nth(count - 1).waitFor();
    assert.deepEqual(await selectedIDs(), ids);
    sent.push(ids);
    console.log("Exact queue matched " + count + " proposals.");
    if (count === 32) {
      await choose(count);
      assert.deepEqual(await selectedIDs(), ids, 'emitting the same selection does not duplicate jobs');
    }
    await library.getByRole('button', { name: 'Clear queue' }).click();
    await library.locator('ol > li').first().waitFor({ state: 'detached' });
  }
  for (const mode of ['oversized', 'duplicate', 'invalid', 'stale']) {
    await source.locator('body').evaluate((_, mode) => {
      window.membershipTestMode = mode;
      window.membershipTestCount = 0;
    }, mode);
    await choose(1);
    assert.equal(await source.locator('body').evaluate(() => window.membershipTestCount), 1);
    if (mode === 'duplicate' || mode === 'invalid') {
      await destination.getByText(/Invalid observed proposal in the Activity capture selection/).waitFor({ state: 'attached' });
    }
    assert.deepEqual(await selectedIDs(), []);
    console.log("Rejected " + mode + " input.");
  }
  await source.locator('body').evaluate(() => { window.membershipTestMode = undefined; });
  await source.locator('body').evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent === 'Add selected to capture queue');
    const boxes = [...button.parentNode.querySelectorAll('input[type=checkbox]')];
    for (const id of ['880003', '880004']) {
      for (const box of boxes) box.checked = box.parentElement.textContent.includes('#' + id + ' ');
      button.click();
    }
  });
  await library.locator('ol > li').nth(1).waitFor();
  assert.deepEqual(await selectedIDs(), ['880003', '880004']);
  await library.getByRole('button', { name: 'Clear queue' }).click();
  await library.locator('ol > li').first().waitFor({ state: 'detached' });
  const batch = await choose(2, ['880000', '880001']);
  await library.locator('ol > li').nth(1).waitFor();
  assert.deepEqual(await selectedIDs(), batch);
  await page.reload();
  const summary = library.getByText('Capture queue', { exact: true });
  await summary.waitFor();
  if (await library.locator('.capture-operations').getAttribute('open') === null) await summary.click();
  await library.locator('ol > li').nth(1).waitFor();
  assert.deepEqual(await selectedIDs(), batch);
  await library.getByRole('button', { name: 'Capture or resume' }).click();
  await library.getByText('Capture pass finished.', { exact: false }).waitFor({ timeout: 240_000 });
  assert.match(await library.locator('ol > li').filter({ hasText: '#880001' }).textContent(), /Failed modeled precondition/);
  assert.match(await library.locator('ol > li').filter({ hasText: '#880000' }).textContent(), /Comparison verified/);
  await library.getByText('Saved reviews', { exact: true }).click();
  await library.getByLabel('Select cases for bulk actions').check();
  await library.getByRole('button', { name: 'Select visible cases', exact: true }).click();
  await library.getByRole('button', { name: 'Prepare selected reviews' }).click();
  await library.getByText('2 packages saved locally.', { exact: true }).waitFor({ timeout: 90_000 });
  await library.getByRole('button', { name: 'Open historical review', exact: true }).last().click();
  await library.getByText('Reviewer conclusion', { exact: true }).waitFor();
  await page.screenshot({ path: resolve(output, 'membership-desktop.png') });
  await library.getByText('Saved reviews', { exact: true }).click();
  const download = page.waitForEvent('download');
  await library.getByRole('button', { name: 'Download completed reviews' }).click();
  const archive = resolve(output, 'membership-batch.zip');
  await (await download).saveAs(archive);
  const checked = execFileSync('python3', ['-c', `
import hashlib, json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    index=json.loads(z.read('batch-index.json'))
    assert len(index['completed'])==2
    assert all(row['manifest']['checks']['discovery'] in ('complete', 'incomplete') for row in index['completed'])
    for row in index['completed']:
        manifest=json.loads(z.read(row['folder']+'/manifest.json'))
        assert manifest==row['manifest']
        for name, digest in manifest['files'].items():
            assert hashlib.sha256(z.read(row['folder']+'/'+name)).hexdigest()==digest
        if 'baseline.json' in manifest['files']:
            assert 'map.png' not in manifest['files']
            assert b'Requested removal is absent' in z.read(row['folder']+'/review.md')
        else:
            assert z.read(row['folder']+'/map.png').startswith(b'\\x89PNG\\r\\n\\x1a\\n')
    print(json.dumps(index))
`, archive], { encoding: 'utf8' });
  const repeat = page.waitForEvent('download');
  await library.getByRole('button', { name: 'Download completed reviews' }).click();
  const repeated = resolve(output, 'membership-batch-repeat.zip');
  await (await repeat).saveAs(repeated);
  execFileSync('cmp', [archive, repeated]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: resolve(output, 'membership-390.png') });
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  await writeFile(resolve(output, 'membership-browser.json'), JSON.stringify({ sent, reconnectedQueue: batch, archive: JSON.parse(checked), certified, errors, external }, null, 2));
  console.log('Certified composed dashboard delivered 1, 11 and 32 exact IDs. Reload, one comparison, one adverse review and batch ZIP verified.');
} finally {
  await browser.close();
}
