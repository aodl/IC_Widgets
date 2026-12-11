import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [project, directory] = process.argv.slice(2).map(name => resolve(name));
const config = JSON.parse(await readFile(join(project, 'dfx.json'), 'utf8'));
const port = config.networks.local.bind.match(/^127\.0\.0\.1:(\d+)$/)?.[1];
assert.ok(port && config.networks.local.type === 'ephemeral');
const canister = execFileSync('dfx', ['canister', 'id', '--network', 'local', 'frontend'],
  { cwd: project, env: { ...process.env, DFX_IDENTITY: 'codex_local' }, encoding: 'utf8' }).trim();
const origin = 'http://' + canister + '.localhost:' + port;
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
await mkdir(directory, { recursive: true });
try {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.addInitScript(() => {
    if (navigator.clipboard) {
      const writeText = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = async text => { await writeText(text); window.reviewCopy = text; };
    }
    const execute = document.execCommand.bind(document);
    document.execCommand = (...args) => {
      const field = document.activeElement;
      const copied = execute(...args);
      if (copied && args[0] === 'copy' && field instanceof HTMLTextAreaElement) {
        window.reviewCopy = field.value.slice(field.selectionStart, field.selectionEnd);
      }
      return copied;
    };
  });
  const foreign = [];
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    foreign.push(route.request().url());
    return route.abort();
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(origin);
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.locator('#report-status').getByText('Membership calculation complete', { exact: true }).waitFor({ timeout: 120000 });
  await page.getByText('40 members · Add 1 · Remove 1 · Unchanged 39', { exact: true }).waitFor();
  await page.getByText(/Target subnet checked; assignments in the other 95 listed subnets were not checked/).waitFor();
  await page.getByText('41 unique nodes across both states · 41/41 located', { exact: true }).waitFor();
  assert.equal(await page.locator('.map-pin').count(), 39);
  for (const [width, suffix] of [[1280, 'desktop'], [390, 'mobile']]) {
    await page.setViewportSize({ width, height: 850 });
    await page.locator('.map-frame').scrollIntoViewIfNeeded();
    assert.equal(await page.locator('html').evaluate(html => html.scrollWidth > html.clientWidth), false);
    await page.screenshot({ path: join(directory, suffix + '.png') });
  }
  await page.getByRole('button', { name: 'Sources & details' }).click();
  await page.getByText('Recorded distributions and maximum ties', { exact: true }).click();
  await page.locator('.inspector summary').filter({ hasText: /^Country$/ }).click();
  const country = token => page.locator('.inspector tr').filter({ has: page.locator('[data-recorded-country=' + token + ']') });
  await country('SE').getByText('2 → 3', { exact: true }).waitFor();
  await country('CH').getByText('3 → 2', { exact: true }).waitFor();
  await country('SE').scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(directory, 'country-distribution.png') });
  await page.getByRole('button', { name: 'Close details' }).click();
  await page.getByRole('button', { name: 'Generate review', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download review package', exact: true }).click();
  const archive = join(directory, 'review.zip');
  await (await pending).saveAs(archive);
  const markdown = execFileSync('unzip', ['-p', archive, 'review.md']).toString();
  const map = execFileSync('unzip', ['-p', archive, 'map.png']);
  assert.match(markdown, /Registry (?:66,013|66013)/);
  assert.match(markdown, /Other Nodes \(39\)/);
  await page.getByRole('button', { name: 'Copy Markdown', exact: true }).click();
  await page.getByText('Review Markdown copied.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.reviewCopy), markdown);
  await writeFile(join(directory, 'review.md'), markdown);
  await writeFile(join(directory, 'map.png'), map);
  assert.deepEqual(foreign, []);
  console.log('Retained Membership: Registry 66013, 39 registered locations, 41 located identities, matching copy and ZIP, desktop and 390 px.');
} finally {
  await browser.close();
}
