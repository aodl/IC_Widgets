import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { localCanisters } from '../../split-review-workflow/web/verify-embedded-frontend.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const { origin } = await localCanisters(process.argv[2], 'frontend');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
const out = process.argv[3];
await mkdir(out, { recursive: true });
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 840 }, acceptDownloads: true });
    const outside = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      if (route.request().url().startsWith(origin + '/') && !route.request().url().includes('/api/')) return route.continue();
      outside.push(route.request().url());
      return route.abort();
    });
    await page.goto(origin + '/firewall');
    await page.getByRole('button', { name: 'Open recorded #145100' }).click();
    await page.getByText('Expected result hash matches.', { exact: false }).waitFor();
    await page.getByText('New scoped allowance: 2600:c00:2:100::/64 / TCP 9090.', { exact: true }).waitFor();
    assert.equal(await page.getByText(/Repeats listed allowance/).count(), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download evidence ZIP' }).click()]);
    const zip = `${out}/${width}.zip`;
    await file.saveAs(zip);
    const read = name => execFileSync('unzip', ['-p', zip, name]);
    const manifest = JSON.parse(read('manifest.json'));
    assert.equal(String(manifest.proposalId), '145100');
    assert.equal(manifest.matched, true);
    for (const [name, digest] of Object.entries(manifest.files)) assert.equal(createHash('sha256').update(read(name)).digest('hex'), digest);
    assert.deepEqual(outside, []);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: `${out}/${width}.png` });
    await page.close();
    console.log(width, 'exact production-profile Firewall, recorded result and intact ZIP with no runtime source traffic');
  }
} finally { await browser.close(); }
