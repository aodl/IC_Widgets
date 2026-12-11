// Exercise a retained native Candid reply through the ordinary Inspector and Nexus host.
// Usage: node web/browser-split-native.mjs HOST_PROJECT EARLIER_PREPARED_ZIP OUTPUT_DIRECTORY
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const [host, earlierPackage, out] = process.argv.slice(2).map(path => resolve(path));
const web = dirname(fileURLToPath(import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const entry = (zip, path) => execFileSync('unzip', ['-p', zip, path], { maxBuffer: 5 * 1024 * 1024 });
const oldZip = await readFile(earlierPackage);
assert.equal(hash(oldZip), 'eaab0544729088054a66ff3b5f8a72574c8de0125a22f63fba01f720467b02db');
const record = JSON.parse(entry(earlierPackage, 'split-case.json'));
const priorManifest = entry(earlierPackage, 'manifest.json');
const { comparison, interactions, observedParent, projectedStages } = JSON.parse(entry(earlierPackage, 'technical-evidence.json'));
assert.equal(hash(record.body), record.caseSha256);
assert.equal(record.caseSha256, 'ca2f557ee52a5ac7ac6fb1ef70dbd1dfd2bbfd204654a0d9b736ff35ba80134a');
const { observation, synthetic } = JSON.parse(record.body);
assert.equal(synthetic, false);
assert.equal(observedParent.length, 13);
assert.deepEqual(projectedStages.map(stage => stage.members.length), [16, 20, 26]);
const expectedRosters = ['remaining', 'destination'].map(key => comparison[key].members.map(member => member.id).sort());
assert.deepEqual(expectedRosters.map(ids => ids.length), [13, 13]);
assert.deepEqual(expectedRosters.flat().sort(), [...projectedStages.at(-1).members].sort());
await mkdir(out, { recursive: true });

let hold, release, requests, calls = [];
const catalogue = JSON.parse(await readFile(join(host, 'docs/examples/nns-review.json')));
catalogue.dashboard.views = catalogue.dashboard.views.filter(view => view.id === 'split-review');
catalogue.widgets = catalogue.widgets.filter(widget => ['split-inspector', 'split-map'].includes(widget.definition));
const assets = new Map();
const type = name => name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css'
  : name.endsWith('.json') ? 'application/json' : 'text/html';
const server = createServer(async (req, res) => {
  try {
    const widget = req.headers.host.split('.')[0];
    const path = new URL(req.url, 'http://localhost').pathname;
    requests.push([widget, path]);
    if (widget === 'inspector' && path === '/fixture/split') {
      calls.push('observe_subnet_split');
      if (calls.length === 1) {
        res.writeHead(409).end();
        return;
      }
      await hold;
      res.end(Buffer.from(observation, 'hex'));
      return;
    }
    if (widget === 'inspector' && path === '/fixture/busy') {
      calls.push('boundary_request_busy');
      res.end('false');
      return;
    }
    const name = ['/', '/embed'].includes(path) ? 'index.html' : path.slice(1);
    if (!/^[a-z][a-z0-9.-]*$/.test(name)) throw new Error('Invalid fixture path');
    const bytes = widget === 'host' && name === 'catalogue.json' ? JSON.stringify(catalogue)
      : assets.get(widget + '/' + name) ?? await readFile(join(widget === 'host' ? join(host, 'web') : join(out, widget), name));
    res.writeHead(200, { 'content-type': type(name),
      'content-security-policy': 'frame-ancestors ' + (widget === 'host' ? "'none'" : origin('host')) }).end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = name => 'http://' + name + '.localhost:' + server.address().port;
for (const widget of catalogue.widgets) widget.origin = origin(widget.definition === 'split-inspector' ? 'inspector' : 'map');

let browser;
try {
  execFileSync('node', ['build.mjs', '--embed', join(out, 'map')], { cwd: web, stdio: 'inherit', env: {
    ...process.env, CANISTER_ID_REVIEWER: 's34gv-3qaaa-aaaar-qcifa-cai', DFX_NETWORK: 'local',
    IC_WIDGET_EMBED_VIEW: 'map', IC_WIDGET_HOST_ORIGIN: origin('host'),
  } });
  const originalClient = await readFile(join(web, 'src/client.js'), 'utf8');
  const signature = 'export async function connect() {';
  assert.equal(originalClient.split(signature).length, 2);
  // Replace only the transport for the Inspector. The fixture uses the actual Candid
  // return type and the real app saves and reopens the resulting observation.
  const fixtureClient = originalClient.replace(signature, `export async function connect() {
    return {
      async boundary_request_busy() {
        return (await (await fetch('/fixture/busy')).text()) === 'true';
      },
      async observe_subnet_split(id, preparation) {
        if (id !== 145276n || (preparation.length && preparation.join(',') !== '145273,145274,145275')) throw new Error('Unexpected split selection');
        const response = await fetch('/fixture/split');
        if (response.status === 409) return { Err: 'another on-demand request is running' };
        if (!response.ok) throw new Error('Fixture response failed');
        const { retTypes } = idlFactory({ IDL }).fieldsAsObject().observe_subnet_split;
        const [reply] = IDL.decode(retTypes, await response.arrayBuffer());
        if (!preparation.length) {
          // Derived test response for the observed parent without preparation.
          const observed = reply.Ok.outcome.Ok;
          for (const key of ['initial', 'final_observations', 'executables']) observed[key] = observed[key].slice(0, 1);
          const split = observed.comparison;
          Object.assign(split, { parent: split.observed_parent, remaining: [], destination: [], projected_stages: [],
            partition_findings: split.observed_partition_findings });
        }
        return reply;
      },
    };
  }
  async function unusedNetworkConnection() {`);
  const bundled = await build({
    absWorkingDir: web, entryPoints: ['src/app.js'], bundle: true, write: false, target: 'es2022',
    define: { LOCAL_REPLICA: 'false', FIXTURE_REPLAY: 'null', TEST_CASES: '[]',
      EMBED_WIDGET: JSON.stringify({ view: 'inspector', host: origin('host') }) },
    plugins: [{ name: 'native-split-fixture', setup(plugin) {
      plugin.onLoad({ filter: /\/src\/client\.js$/ }, () => ({ contents: fixtureClient, loader: 'js' }));
    } }],
  });
  assets.set('inspector/app.js', bundled.outputFiles[0].contents);
  assets.set('inspector/store.js', await readFile(join(web, 'src/review-case-store.js')));
  assets.set('inspector/index.html', await readFile(join(web, 'index.html')));
  assets.set('inspector/styles.css', (await Promise.all(['styles.css', 'reviewer-experience.css', 'review-library.css']
    .map(name => readFile(join(web, name), 'utf8')))).join('\n'));

  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-background-networking'] });
  for (const width of [1280, 390]) {
    calls = [];
    requests = [];
    hold = new Promise(done => { release = done; });
    const context = await browser.newContext({ viewport: { width, height: 844 }, acceptDownloads: true });
    const outside = [], errors = [];
    await context.route('**/*', route => {
      if (['host', 'inspector', 'map'].some(name => route.request().url().startsWith(origin(name) + '/'))) return route.continue();
      outside.push(route.request().url());
      return route.abort();
    });
    await context.addInitScript(() => {
      const { fillText, translate, getImageData } = CanvasRenderingContext2D.prototype;
      const exports = window.splitExports = [];
      const headers = new WeakMap();
      const isExport = ctx => ctx.canvas.width === 1600 && ctx.canvas.height === 906;
      CanvasRenderingContext2D.prototype.fillText = function (line, ...args) {
        if (isExport(this)) {
          if (!headers.has(this)) headers.set(this, []);
          headers.get(this).push(line);
        }
        return fillText.call(this, line, ...args);
      };
      CanvasRenderingContext2D.prototype.translate = function (x, y) {
        if (isExport(this) && x === 0 && y === 116) {
          const ctx = this;
          const header = () => getImageData.call(ctx, 0, 0, 1600, 116).data;
          const before = header();
          const lines = [...headers.get(ctx)];
          queueMicrotask(() => exports.push({ lines, intact: header().every((byte, i) => byte === before[i]) }));
        }
        return translate.call(this, x, y);
      };
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(25_000);
    await page.goto(origin('host'));
    await page.getByRole('button', { name: 'Open prepared example' }).click();
    const iframe = page.locator('iframe[title="Subnet Split Review"]');
    const inspector = iframe.contentFrame();
    const remaining = page.frameLocator('iframe[title="Remaining subnet map"]');
    const destination = page.frameLocator('iframe[title="New subnet map"]');
    const maps = [remaining, destination];
    const waitForMaps = async () => {
      for (const [index, name] of ['Remaining subnet', 'New subnet'].entries()) {
        await maps[index].locator('#map-widget-status').getByText(name + ' · projected parent 26 → result 13 · Registry 66,969').waitFor();
        await page.locator('iframe[title="' + name + ' map"]').scrollIntoViewIfNeeded();
        try {
          await maps[index].getByText(/13 registered members · 13\/13 located/).waitFor({ timeout: 4000 });
        } catch (error) {
          console.error(errors, await maps[index].locator('body').evaluate(body => [
            body.innerText, [...body.querySelectorAll('canvas, .map-surface')].map(el => [el.clientWidth, el.clientHeight]),
          ]));
          throw error;
        }
        const plotted = await maps[index].locator('.map-pin[data-nodes]:visible').evaluateAll(pins =>
          pins.flatMap(pin => pin.dataset.nodes.split(' ')).sort());
        assert.deepEqual(plotted, expectedRosters[index]);
      }
    };
    const waiting = () => Promise.all(maps.map(async frame => {
      await frame.getByText('Select an accepted split comparison.', { exact: true }).waitFor();
      assert.equal(await frame.locator('.map-pin').count(), 0);
    }));
    await waiting();
    // Restore the original prepared row in a fresh browser profile.
    const suffix = hash(priorManifest);
    assert.equal(suffix.slice(0, 12), 'a446a8ccc1dc');
    await inspector.locator('body').evaluate(async (_, { key, zip, manifest, caseId, interactions }) => {
      const { writeCaseRows } = await import('/store.js');
      const bytes = Uint8Array.from(atob(zip), c => c.charCodeAt(0));
      await writeCaseRows({ key, zip: new Blob([bytes]), bytes: bytes.length, manifest, preparedAt: 0, caseId, ids: ['145276'] },
        { key: 'split-discovery/' + caseId, value: interactions, bytes: JSON.stringify(interactions).length });
    }, { key: 'split-package/' + record.caseSha256 + '/' + suffix, zip: oldZip.toString('base64'), manifest: priorManifest.toString(), caseId: record.caseSha256, interactions });

    await inspector.getByLabel('Split proposal ID').fill('145276');
    await inspector.getByLabel('Preparatory proposal IDs').fill('145273, 145274, 145275');
    await inspector.getByRole('button', { name: 'Inspect split' }).click();
    await inspector.getByText('Waiting for another review to finish. Your selection is retained.', { exact: true }).waitFor();
    assert.equal(await inspector.getByRole('button', { name: 'Inspect split' }).isDisabled(), true);
    await inspector.getByText(/\d+ s elapsed/).waitFor();
    assert.equal(await inspector.getByLabel('Preparatory proposal IDs').inputValue(), '145273, 145274, 145275');
    assert.equal(await inspector.getByText('Review library and capture queue').evaluate(node => node.parentElement.open), false);
    const frames = () => requests.filter(([widget, path]) => widget !== 'host' && path === '/embed').length;
    const frameCount = frames();
    await page.getByRole('button', { name: 'Focus Subnet Split Review', exact: true }).click();
    await page.waitForRequest(origin('inspector') + '/fixture/split');
    release();
    await inspector.getByText('Accepted split observation · #145276 · Registry 66969', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Return to dashboard' }).click();
    await waitForMaps();
    assert.equal(frames(), frameCount);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    for (const [index, title] of ['Remaining subnet map', 'New subnet map'].entries()) {
      await page.locator('iframe[title="' + title + '"]').screenshot({ path: join(out, width + '-connected-' + index + '.png') });
    }
    if (width === 390) {
      await inspector.getByText('Compare decentralisation and geography', { exact: true }).click();
      const comparison = inspector.getByRole('table').filter({ has: inspector.getByRole('columnheader', { name: 'New subnet' }) });
      assert.ok(await comparison.evaluate(table => {
        const container = table.parentElement;
        container.scrollLeft = container.scrollWidth;
        return container.scrollLeft > 0 && table.querySelector('th:last-child').getBoundingClientRect().right
          <= container.getBoundingClientRect().right + 1;
      }), 'The new subnet column can be reached by scrolling');
      assert.equal(await inspector.getByText(/Scroll the table horizontally/).isVisible(), true);
    }
    await inspector.getByLabel('Vote', { exact: true }).fill('pending');
    await page.reload();
    const chooser = inspector.getByText('Saved split reviews', { exact: true });
    await chooser.click();
    await inspector.getByLabel('Saved split', { exact: true }).selectOption({ value: 'split/' + record.caseSha256 });
    await inspector.getByText('Saved split · #145276 · Registry 66969', { exact: true }).waitFor();
    await waitForMaps();
    assert.equal(await inspector.getByLabel('Vote', { exact: true }).inputValue(), 'pending');
    assert.deepEqual(calls, ['observe_subnet_split', 'boundary_request_busy', 'observe_subnet_split']);
    assert.equal(await inspector.getByLabel('Split proposal ID').isVisible(), false);
    assert.equal(await inspector.getByRole('button', { name: 'Check related open proposals' }).isVisible(), true);
    const markdown = await inspector.getByRole('textbox', { name: 'Generated Markdown' }).inputValue();
    assert.match(markdown, /text search covered all 32 listed/);
    assert.match(markdown, /could not check executable relationships for 28/);
    assert.match(markdown, /<summary>Per-node proposal references<\/summary>/);
    assert.equal((markdown.split('<summary>Per-node proposal references')[0].match(/Proposal #14527[345]/g) ?? []).length, 6);
    assert.match(markdown, /\| Groups over one third \| One-third node thresholds \| Groups at fault-budget threshold \| Fault-budget node thresholds \|/);
    assert.doesNotMatch(markdown, /\| Consensus coefficient \/ maximum \|/);
    assert.ok(markdown.indexOf('| Registered group') < markdown.indexOf('<summary>Remaining subnet roster'));

    const download = async name => {
      const [file] = await Promise.all([page.waitForEvent('download'), inspector.getByRole('button', { name, exact: true }).click()]);
      const path = join(out, width + '-' + file.suggestedFilename());
      await file.saveAs(path);
      return path;
    };
    await inspector.getByText('Prepared revisions', { exact: true }).click();
    const oldPath = await download('Download revision ' + suffix.slice(0, 12));
    assert.deepEqual(await readFile(oldPath), oldZip);
    const archive = await download('Download review package');
    const manifest = JSON.parse(entry(archive, 'manifest.json'));
    await inspector.getByText(/Saved revision .* · Registry 66969 · projected basis/).waitFor();
    assert.deepEqual(await readFile(await download('Re-download review package')), await readFile(archive));
    assert.equal(manifest.caseSha256, record.caseSha256);
    assert.deepEqual(manifest.results, JSON.parse(priorManifest).results);
    for (const [name, digest] of Object.entries(manifest.files)) assert.equal(hash(entry(archive, name)), digest);
    for (const [key, title] of [['remaining', 'remaining subnet'], ['destination', 'new subnet']]) {
      const png = await readFile(await download('Download ' + title + ' PNG'));
      const name = manifest.results[key].map;
      assert.deepEqual(png, entry(archive, name));
      assert.equal(hash(png), manifest.files[name]);
      assert.notEqual(hash(png), JSON.parse(priorManifest).files[name]);
    }
    assert.deepEqual(await inspector.locator('body').evaluate(() => window.splitExports), [
      { intact: true, lines: ['Proposal #145276 · Remaining subnet', 'Registry 66969 · Projected parent 26 → result 13',
        'Blue: result member · 13/13 registered locations · Dotted halo: co-located nodes', 'Case ' + record.caseSha256 + ' · remaining'] },
      { intact: true, lines: ['Proposal #145276 · New subnet · ID assigned on execution', 'Registry 66969 · Projected parent 26 → result 13',
        'Blue: result member · 13/13 registered locations · Dotted halo: co-located nodes', 'Case ' + record.caseSha256 + ' · destination'] },
    ]);
    assert.deepEqual(await readFile(await download('Download revision ' + suffix.slice(0, 12))), oldZip);
    await inspector.getByRole('button', { name: 'Return to live review' }).click();
    await waiting();
    await inspector.getByLabel('Split proposal ID').fill('145276');
    await inspector.getByRole('button', { name: 'Inspect split' }).click();
    await inspector.getByText('The retained evidence does not yield a valid two-result comparison.').waitFor();
    await waiting();
    assert.equal(await inspector.getByText('null', { exact: true }).count(), 0);
    assert.equal(await inspector.getByText('Forum and map links', { exact: true }).count(), 0);
    assert.match(await inspector.getByRole('textbox', { name: 'Generated Markdown' }).inputValue(), /The search for related proposals is still in progress/);
    await inspector.getByLabel('Split proposal ID').fill('0');
    await inspector.getByRole('button', { name: 'Inspect split' }).click();
    await inspector.getByText(/Enter a split and up to three distinct/).waitFor();
    await waiting();
    assert.deepEqual(errors, []);
    assert.deepEqual(outside, []);
    await context.close();
    console.log(width + 'px: focused native capture and reopen, both exact plotted rosters and headers, matching package files, prior ZIP, invalidation');
  }
} finally {
  release?.();
  await browser?.close();
  await new Promise(done => server.close(done));
}
