import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const [project, output, port] = process.argv.slice(2);
const dfx = (...args) => promisify(execFile)('dfx', [...args, '--network', 'local'], { cwd: project });
const reviewer = (await dfx('canister', 'id', 'reviewer')).stdout.trim();
const gateway = 'http://127.0.0.1:' + port;
const bundle = await build({
  stdin: { resolveDir: new URL('.', import.meta.url).pathname, loader: 'js', contents: `
    import { Actor, HttpAgent } from '@icp-sdk/core/agent';
    import { Ed25519KeyIdentity } from '@icp-sdk/core/identity';
    import { mountActivityNavigator } from './src/activity-navigator.js';
    import { mountReviewLibrary } from './src/review-library.js';
    import { readCases } from './src/review-case-store.js';
    import { idlFactory } from './src/reviewer.did.js';
    import { captureSelection } from './src/capture-selection.js';
    import { inspectionSubjectProfile } from './src/view-inputs.js';
    const agent = await HttpAgent.create({ host: location.origin, shouldFetchRootKey: true, identity: Ed25519KeyIdentity.generate() });
    const actor = Actor.createActor(idlFactory, { agent, canisterId: ${JSON.stringify(reviewer)} });
    window.calls = [];
    window.work = [];
    window.saved = readCases;
    let injected = false;
    const run = (active, invoke) => !active() ? undefined : invoke(new Proxy({}, {
      get(_, method) {
        return async (...args) => {
          if (method === 'capture_membership_baseline' && window.hold && args[0][0] !== 880000n) return new Promise(() => {});
          if (method === 'capture_membership_baseline' && args[0][0] === 880021n && !injected) {
            injected = true;
            if (!(await fetch('/fixture/incomplete', {method:'POST'})).ok) throw new Error('Could not advance fixture.');
          }
          window.calls.push(method);
          const result = await actor[method](...args);
          if (method !== 'captured_membership_baseline' && result.Ok?.usage) {
            const { usage, receipts } = result.Ok;
            const hits = usage.cache[0]?.record_hits ?? 0;
            window.work.push({ method, physical: usage.calls, logical: receipts.length, hits, sourceBytes: String(usage.source_bytes),
              inCallCycles: String(usage.balance_before - usage.balance_after) });
          }
          return result;
        };
      },
    }));
    const library = mountReviewLibrary(run, () => {}, () => 'subnet', true);
    const navigator = mountActivityNavigator(run, { open() {}, inspectSubnet() {},
      capture: proposals => library.addObserved(captureSelection({ kind:'ready', profile:inspectionSubjectProfile,
        value:{ kind:'capture-queue', domain:'subnet', proposals } }, inspectionSubjectProfile, 'subnet')),
    });
    document.body.append(navigator.section, library.section);
    if (!sessionStorage.beforeReload) navigator.show();
  ` }, bundle: true, format: 'esm', write: false,
});
const server = createServer(async (req, res) => {
  try {
    if (req.url === '/fixture/incomplete' && req.method === 'POST') {
      await dfx('canister', 'call', 'fixture', 'transition_capture_batch', '(2:nat8)');
      res.end('advanced'); return;
    }
    if (req.url.startsWith('/api/')) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const reply = await fetch(gateway + req.url, { method: req.method, headers: req.method === 'POST' ? { 'content-type': 'application/cbor' } : {},
        ...(req.method === 'POST' && {body:Buffer.concat(chunks)}) });
      res.writeHead(reply.status, { 'content-type': reply.headers.get('content-type') ?? 'application/octet-stream' });
      res.end(Buffer.from(await reply.arrayBuffer())); return;
    }
    if (req.url === '/app.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(bundle.outputFiles[0].contents); }
    else if (req.url === '/styles.css') { res.writeHead(200, { 'content-type': 'text/css' }); res.end(
      (await readFile(new URL('./styles.css', import.meta.url), 'utf8')) + await readFile(new URL('./review-library.css', import.meta.url), 'utf8')); }
    else if (req.url === '/') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"><h1>23-proposal disposable capture rehearsal</h1><script type="module" src="/app.js"></script>'); }
    else { res.statusCode = 404; res.end(); }
  } catch (error) { res.statusCode = 500; res.end(error.message); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port;
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking'] });
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1350, height: 930 }, acceptDownloads: true });
  const external = [], errors = [];
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url + '/')) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  page = await context.newPage();
  page.on('pageerror', error => { errors.push(error.message); console.log('Browser error: ' + error.message); });
  await page.goto(url);
  const library = page.locator('.review-library');
  const button = name => library.getByRole('button', { name, exact: true });
  const wait = { timeout: 240_000 };
  await page.getByText('Select proposals to capture', { exact: true }).click({ timeout: 45_000 });
  await page.getByRole('button', { name: 'Select up to 32' }).click();
  await page.getByRole('button', { name: 'Add selected to capture queue' }).click();
  await library.getByText('Queue saved on this browser.').waitFor();
  console.log('Observed Activity selection saved.');
  assert.equal(await library.locator('ol li').count(), 23);
  await page.evaluate(() => { window.hold = true; });
  const started = performance.now();
  await button('Capture or resume').click();
  await library.locator('ol li').filter({ hasText: /#880000.*Verified pre-execution baseline/ }).waitFor(wait);
  const prior = await page.evaluate(async () => ({
    calls: window.calls, work: window.work, job: (await window.saved()).find(row => row.key === 'queue').jobs.find(job => job.id === '880000'),
  }));
  console.log('Retained #880000 at Registry ' + prior.job.registry);
  await library.locator('ol li').filter({ hasText: /#880001.*Capturing/ }).waitFor();
  await button('Pause after current request').click();
  await page.evaluate(() => { sessionStorage.beforeReload = 'true'; });
  await dfx('canister', 'call', 'fixture', 'transition_capture_batch', '(1:nat8)');
  const upgraded = await dfx('canister', 'install', '--mode', 'upgrade', '--upgrade-unchanged', '--wasm', 'reviewer.wasm', 'reviewer');
  console.log(upgraded.stdout.trim() || upgraded.stderr.trim());
  await page.reload();
  await library.getByText('Capture queue', { exact: true }).click();
  await library.locator('ol li').filter({ hasText: /#880000.*Verified pre-execution baseline/ }).waitFor();
  const uncertain = library.locator('ol li').filter({ hasText: /#880001.*Capturing/ });
  await uncertain.getByRole('button', { name: 'Start new live capture', exact: true }).click();
  await library.locator('ol li').filter({ hasText: /#880001.*Awaiting new live capture/ }).waitFor();
  await button('Capture or resume').click();
  await library.getByText(/Capture pass finished/).waitFor(wait);
  const captured = await page.evaluate(async () => {
    const rows = await window.saved();
    return {
      calls: window.calls, work: window.work, jobs: rows.find(row => row.key === 'queue').jobs,
      cases: rows.filter(row => row.key.startsWith('case/')).map(row => ({ id: row.id, ids: row.ids, pin: row.registry,
        bytes: row.bytes, sources: JSON.parse(row.body).sourceUsage })),
      assignments: rows.filter(row => row.key.startsWith('assignments/')).map(row => JSON.parse(row.details)),
      storage: rows.reduce((sum, row) => sum + row.bytes, 0),
    };
  });
  assert.equal(captured.cases.length, 22);
  assert.equal(captured.cases.find(row => row.ids[0] === '880000').pin, prior.job.registry);
  assert.equal(captured.jobs.filter(row => row.terminal).length, 1);
  assert.ok(captured.assignments.some(row => row.coverage.checked === 98));
  assert.ok(captured.assignments.some(row => row.coverage.checked === 97));
  assert.ok(captured.assignments.some(row => (row.sourceUsage.cache?.record_hits ?? 0) >= 90));
  console.log('Captured 22 comparisons. Preparing packages.');
  const captureMs = Math.round(performance.now() - started);
  await library.getByText('Saved reviews', { exact: true }).click();
  await library.getByText('Publication template and ledger', { exact: true }).click();
  await library.getByLabel('Review heading', { exact: true }).fill('Review');
  await library.getByLabel(/Labelled neuron links/).fill('Example reviewer | https://dashboard.internetcomputer.org/neuron/1\nExample co-reviewer | https://dashboard.internetcomputer.org/neuron/2');
  await library.getByLabel('Footer Markdown').fill('**Fixture** — [Dashboard](https://dashboard.internetcomputer.org/)\n\n<details>\n<summary>More</summary>\n\nExample only.\n\n</details>');
  await library.getByLabel('Forum map link or placeholder').fill('[Insert verified map link]');
  await button('Save publication preparation').click();
  await library.getByText('Publication preparation saved locally.').waitFor();
  assert.match(await page.evaluate(async () =>
    (await window.saved()).find(row => row.key === 'publication').value.template.neuronLinks), /Example reviewer/);
  await library.getByText('Publication template and ledger', { exact: true }).click();
  const original = library.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Open historical review' }) })
    .filter({ hasText: /#880000 · Registry 104/ }).first();
  const exported = page.waitForEvent('download');
  await original.getByRole('button', { name: 'Export case', exact: true }).click();
  await (await exported).saveAs(resolve(output, 'original-case.json'));

  await page.evaluate(() => {
    let injected = false;
    window.renderMs = [];
    const render = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
      if (!injected) { injected = true; callback(null); return; }
      const start = performance.now();
      render.call(this, blob => { window.renderMs.push(Math.round(performance.now() - start)); callback(blob); }, ...args);
    };
  });
  const packageStart = performance.now();
  await page.getByLabel('Select cases for bulk actions').check();
  await page.getByRole('button', { name: 'Select visible cases', exact: true }).click();
  await button('Prepare selected reviews').click();
  await library.getByText(/21 packages saved locally.*Failed, retry available/).waitFor(wait);
  await button('Prepare selected reviews').click();
  await library.getByText('1 packages saved locally.', { exact: true }).waitFor(wait);
  const packageMs = Math.round(performance.now() - packageStart);
  const download = page.waitForEvent('download');
  await button('Download completed reviews').click();
  await (await download).saveAs(resolve(output, 'complete-batch.zip'));
  const redownload = page.waitForEvent('download');
  await original.getByRole('button', { name: 'Download prepared package', exact: true }).click();
  await (await redownload).saveAs(resolve(output, 'original-package.zip'));
  const final = await page.evaluate(async () => {
    const rows = await window.saved();
    return { calls: window.calls, renderMs: window.renderMs, storage: rows.reduce((sum, row) => sum + row.bytes, 0),
      packages: rows.filter(row => row.key.startsWith('package/')).map(row => ({ ids: row.ids, bytes: row.zip.size })) };
  });
  assert.deepEqual(final.calls, captured.calls);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  await page.screenshot({ path: resolve(output, 'capture-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: resolve(output, 'capture-mobile.png') });
  await context.close();
  const fresh = await browser.newContext({ acceptDownloads: true });
  try {
    const other = await fresh.newPage();
    await other.addInitScript(() => { sessionStorage.beforeReload = 'true'; });
    await other.goto(url);
    const imported = other.locator('.review-library');
    await imported.getByText('Saved reviews', { exact: true }).click();
    await imported.getByLabel('Import portable case JSON').setInputFiles(resolve(output, 'original-case.json'));
    await imported.getByText(/Historical case imported/).waitFor();
    await imported.getByText('Publication template and ledger', { exact: true }).evaluate(node => { node.parentElement.open = true; });
    await imported.getByLabel('Review heading', { exact: true }).fill('Review');
    await imported.getByLabel(/Labelled neuron links/).fill('Example reviewer | https://dashboard.internetcomputer.org/neuron/1');
    await imported.getByLabel('Footer Markdown').fill('**Fixture evidence**');
    await imported.getByRole('button', { name: 'Save publication preparation', exact: true }).evaluate(node => node.click());
    await imported.getByText('Publication preparation saved locally.').waitFor();
    await imported.getByRole('button', { name: 'Open historical review' }).click();
    await imported.getByRole('heading', { name: 'Imported historical case · #880000' }).waitFor();
    await imported.getByText('Record publication for this case', { exact: true }).evaluate(node => { node.parentElement.open = true; });
    await imported.getByLabel('Forum topic URL').fill('https://forum.dfinity.org/t/fixture/42');
    await imported.getByLabel('Forum reply URL').fill('https://forum.dfinity.org/t/fixture/42/5');
    await imported.getByLabel(/^Backlink/).selectOption('missing');
    await imported.getByRole('button', { name: 'Save publication record', exact: true }).evaluate(node => node.click());
    await imported.getByText('Publication record saved with incomplete map association.').waitFor();
    final.publication = await other.evaluate(async () => (await window.saved()).find(row => row.key === 'publication').value.ledger);
    assert.equal(final.publication[0].proposal, '880000');
    assert.equal(final.publication[0].replyId, '5');
    assert.equal(final.publication[0].mapSha256, undefined);
    assert.equal(final.publication[0].backlink, 'missing');
    console.log('Recorded an existing forum reply with no map or backlink.');
    await imported.locator('.markdown-fields input').first().fill('Example vote');
    await imported.locator('.markdown-fields textarea').fill('Fixture evidence at the original Registry pin.');
    const personalized = await imported.locator('textarea[aria-label="Generated Markdown"]').inputValue();
    assert.match(personalized, /\*\*VOTE\*\*: Example vote/);
    assert.match(personalized, /\*\*TLDR\*\*: Fixture evidence at the original Registry pin/);
    await writeFile(resolve(output, 'explicit-vote-review.md'), personalized);
    assert.deepEqual(await other.evaluate(() => window.calls), []);
  } finally { await fresh.close(); }
  console.log('Imported the portable baseline case in a fresh browser context.');
  await writeFile(resolve(output, 'browser.json'), JSON.stringify({ prior, captured, final, captureMs, packageMs, external, errors }, null, 2) + '\n');
} catch (error) {
  if (page) {
    console.log((await page.locator('body').innerText().catch(() => '')).slice(-7000));
    console.log(await page.evaluate(() => window.calls).catch(() => []));
  }
  throw error;
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
