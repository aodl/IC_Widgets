// Render clearly synthetic native counter observations in Chromium.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const output = resolve(process.argv[2]);
await mkdir(output, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 980, height: 820 } });
  const unexpected = [];
  page.on('request', request => unexpected.push(request.url()));
  await page.setContent('<main class="container"><h1>Node Performance</h1><p>Synthetic counters for chart verification</p><section id="chart"></section></main>');
  for (const file of ['styles.css', 'reviewer-experience.css']) {
    await page.addStyleTag({ content: await readFile(new URL(file, import.meta.url), 'utf8') });
  }
  const bundle = await build({ stdin: {
    resolveDir: new URL('.', import.meta.url).pathname,
    contents: `
      import { blockmakingCharts, dayNanos } from './src/blockmaking.js';
      const id = text => ({toText: () => text});
      const ids = ['Added example node', 'Removed example node', 'Retained example node'];
      const rows = [{ id: ids[0], role: 'Added' }, { id: ids[1], role: 'Removed' }, { id: ids[2], role: 'Retained' }];
      const end = 1795910400000000000n;
      const samples = Array.from({ length: 31 }, (_, day) => ({
        timestamp_nanos: end - BigInt(30 - day) * dayNanos,
        node_metrics: ids.flatMap((name, index) => day === 26 && !index ? [] : [{
          node_id: id(name),
          num_blocks_proposed_total: BigInt(index === 0 && day >= 27
            ? (day - 26) ** 2 * 3 : day ** 2 + (index + 1) * (day % 4) * 3),
          num_block_failures_total: BigInt(index === 0 && day >= 27 ? day - 27 : day * (index + 1)),
        }]),
      }));
      window.showHistory = days => {
        const section = document.querySelector('#chart');
        section.replaceChildren();
        blockmakingCharts({ subnet: id('Synthetic Registry history source'), samples },
          ids, {nodes: rows}, end - BigInt(days) * dayNanos, end, section);
      };
    `,
  }, bundle: true, write: false });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const days of [7, 30]) {
    await page.evaluate(days => window.showHistory(days), days);
    assert.equal(await page.locator('.blockmaking-plot').count(), 3);
    assert.ok(await page.locator('.blocks-failed').count() > days);
    assert.equal(await page.locator('.blockmaking-bar.partial').count(), 1);
    assert.ok(await page.locator('.blockmaking-bar.has-failures').first().isVisible());
    assert.ok(await page.getByText((days === 7 ? '3.69' : '5.70') + '% failed among compatible observed attempts.',
      { exact: true }).isVisible());
    await page.getByText('Observed intervals', { exact: true }).first().click();
    assert.ok(await page.getByText('After counter restart', { exact: true }).first().isVisible());
    await page.getByText('Observed intervals', { exact: true }).first().click();
    await page.locator('#chart').screenshot({ path: resolve(output, 'synthetic-' + days + '-day-history.png') });
  }
  assert.deepEqual(unexpected, []);
} finally {
  await browser.close();
}
