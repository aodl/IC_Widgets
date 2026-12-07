// Use real Reviewer Candid responses from a disposable fixture deployment and the unmodified Nexus host.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const [host, evidence, out] = process.argv.slice(2).map(path => resolve(path));
const web = dirname(fileURLToPath(import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const catalogue = JSON.parse(await readFile(join(host, 'docs/examples/nns-review.json')));
catalogue.dashboard.views = catalogue.dashboard.views.filter(view => view.id === 'activity-review');
const [view] = catalogue.dashboard.views;
view.widgets = view.widgets.filter(widget => ['inspector', 'map'].includes(widget.id));
view.bindings = view.bindings.filter(connection => {
  const endpoint = item => typeof item === 'string' ? item : item?.widget;
  return [endpoint(connection.from), endpoint(connection.to)].every(id => ['inspector', 'map'].includes(id));
});
catalogue.widgets = catalogue.widgets.filter(widget => ['inspector', 'map'].includes(widget.definition));
await mkdir(out, { recursive: true });
const assets = new Map();
const lookup = new Map([
  ['/fixture/observe_administration', await readFile(join(evidence, 'observation.didbin'))],
  ['/fixture/check_administration_relationships', await readFile(join(evidence, 'relationships.didbin'))],
]);
let release, held, blocked, calls;
const server = createServer(async (req, res) => {
  const widget = req.headers.host.split('.')[0];
  const path = new URL(req.url, 'http://localhost').pathname;
  try {
    if (lookup.has(path)) {
      calls.push(path);
      if (blocked) { res.writeHead(503).end(); return; }
      if (held && path.endsWith('/observe_administration')) await held;
      res.setHeader('content-type', 'application/candid');
      res.end(lookup.get(path));
      return;
    }
    const name = ['/', '/embed'].includes(path) ? 'index.html' : path.slice(1);
    assert.match(name, /^[a-z][a-z0-9.-]*$/);
    const definition = widget === 'host' && name === 'catalogue.json' ? JSON.stringify(catalogue) : undefined;
    const bytes = definition ?? assets.get(widget + '/' + name)
      ?? await readFile(join(widget === 'host' ? join(host, 'web') : join(out, widget), name));
    const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css'
      : name.endsWith('.json') ? 'application/json' : 'text/html';
    res.writeHead(200, { 'content-type': type }).end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = name => 'http://' + name + '.localhost:' + server.address().port;
for (const widget of catalogue.widgets) widget.origin = origin(widget.definition);
let browser;
try {
  execFileSync('node', ['build.mjs', '--embed', join(out, 'map')], { cwd: web, stdio: 'inherit', env: {
    ...process.env, CANISTER_ID_REVIEWER: 's34gv-3qaaa-aaaar-qcifa-cai', DFX_NETWORK: 'local',
    IC_WIDGET_EMBED_VIEW: 'map', IC_WIDGET_HOST_ORIGIN: origin('host'),
  } });
  const originalClient = await readFile(join(web, 'src/client.js'), 'utf8');
  const signature = 'export async function connect() {';
  assert.equal(originalClient.split(signature).length, 2);
  const fixtureClient = originalClient.replace(signature, `export async function connect() {
    const call = async method => {
      const response = await fetch('/fixture/' + method);
      if (!response.ok) throw new Error('The controlled source is blocked');
      const { retTypes } = idlFactory({ IDL }).fieldsAsObject()[method];
      return IDL.decode(retTypes, await response.arrayBuffer())[0];
    };
    return { observe_administration: () => call('observe_administration'),
      check_administration_relationships: () => call('check_administration_relationships') };
  }
  async function connectOriginal() {`);
  for (const profile of ['inspector', 'standalone']) {
    const bundle = await build({ entryPoints: [join(web, 'src/app.js')], bundle: true, write: false, target: 'es2022',
      define: { REVIEWER_ID: '"s34gv-3qaaa-aaaar-qcifa-cai"', LOCAL_REPLICA: 'true', FIXTURE_REPLAY: 'null', TEST_CASES: '[]',
        EMBED_WIDGET: JSON.stringify(profile === 'inspector' ? { view: 'inspector', host: origin('host') } : null) },
      plugins: [{ name: 'fixture-client', setup(builder) { builder.onLoad({ filter: /\/src\/client\.js$/ }, () =>
        ({ contents: fixtureClient, loader: 'js', resolveDir: join(web, 'src') })); } }],
    });
    assets.set(profile + '/app.js', bundle.outputFiles[0].contents);
    assets.set(profile + '/index.html', await readFile(join(web, 'index.html')));
    assets.set(profile + '/styles.css', (await Promise.all(['styles.css', 'reviewer-experience.css', 'review-library.css']
      .map(name => readFile(join(web, name), 'utf8')))).join('\n'));
  }
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-background-networking'] });
  for (const profile of ['inspector', 'standalone']) {
    for (const width of [1280, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 875 }, acceptDownloads: true });
      const errors = [], outside = [];
      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { async writeText() {
          throw new DOMException('Clipboard denied in controlled browser', 'NotAllowedError');
        } } });
      });
      await context.route('**/*', route => {
        if (['host', 'inspector', 'map', 'standalone'].some(name => route.request().url().startsWith(origin(name) + '/'))) return route.continue();
        outside.push(route.request().url());
        return route.abort();
      });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(20_000);
      blocked = false;
      calls = [];
      held = new Promise(done => { release = done; });
      const embedded = profile === 'inspector';
      await page.goto(origin(embedded ? 'host' : 'standalone'));
      if (embedded) await page.getByRole('button', { name: 'Open prepared example' }).click();
      const frame = embedded ? page.frameLocator('iframe[title="Membership inspector"]') : page;
      await frame.getByRole('button', { name: 'Provider and operator review', exact: true }).click();
      const editor = frame.locator('.administration-review');
      if (embedded) await page.frameLocator('iframe[title="IC Node Map"]').getByText('Provider and operator review has no map or performance scope.').waitFor();
      await editor.getByLabel('Proposal ID').fill('145280');
      await editor.getByText('Predecessor and selected records').click();
      await editor.getByLabel('Predecessor provider principal').fill('7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe');
      await editor.getByLabel('Operator principals').fill('yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae 5atxd-q4jom-dtpxr-awd3p-e562x-hpavj-godtj-g6vmz-of2c6-ildhh-fae');
      await editor.getByRole('button', { name: 'Inspect proposal' }).click();
      await editor.getByText('Capturing the proposal').waitFor();
      if (embedded) await page.getByRole('button', { name: 'Focus Membership inspector' }).click();
      release();
      held = undefined;
      await editor.getByText(/Accepted before-state/).waitFor();
      await editor.getByText(/Registration leaves the operator records/).waitFor();
      await editor.getByText(/Governance provider register observed/).waitFor();
      assert.equal(await editor.getByLabel('Vote', { exact: true }).inputValue(), '');
      await editor.getByLabel('Vote', { exact: true }).fill('Pending');
      await editor.getByLabel('Conclusion', { exact: true }).fill('The proposal registers the new principal. Separate proposals would be needed to move the two operators.');
      await editor.getByRole('button', { name: 'Copy review Markdown' }).click();
      await editor.getByText('Review Markdown selected for manual copying.').waitFor();
      const generated = editor.getByRole('textbox', { name: 'Generated Markdown' });
      assert.match(await generated.inputValue(), /\*\*VOTE\*\* · Pending/);
      assert.equal(await generated.evaluate(text => text.selectionEnd - text.selectionStart === text.value.length), true);
      await editor.getByRole('button', { name: 'Check selected nodes and related proposals' }).click();
      await editor.getByText('Relationship observation retained.').waitFor();
      await editor.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
      await editor.getByText(/Package prepared and retained/).waitFor();
      const earlier = await download(page, editor.getByRole('button', { name: /Download prepared ZIP/ }), join(out, profile + '-' + width + '.zip'));
      const firstCalls = calls.length;
      blocked = true;
      if (embedded) await page.getByRole('button', { name: 'Return to dashboard' }).click();
      await editor.getByText('Saved provider and operator reviews').click();
      const selection = editor.getByLabel('Saved review');
      await selection.selectOption({ index: 1 });
      await editor.getByText(/Saved review · #145280/).waitFor();
      assert.equal(await editor.getByLabel('Vote', { exact: true }).inputValue(), 'Pending');
      assert.equal(calls.length, firstCalls);
      await editor.getByLabel('Conclusion', { exact: true }).fill('Second draft. Original package remains available.');
      await editor.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
      await editor.getByRole('button', { name: /Download prepared ZIP/ }).nth(1).waitFor();
      const restored = await download(page, editor.getByRole('button', { name: /Download prepared ZIP/ }).nth(1), join(out, profile + '-' + width + '-earlier.zip'));
      assert.equal(restored, earlier);
      assert.equal(calls.length, firstCalls);
      await page.screenshot({ path: join(out, profile + '-' + width + '.png'), fullPage: !embedded });
      await editor.getByRole('button', { name: 'Return to live review' }).click();
      await editor.getByLabel('Proposal ID').waitFor();
      blocked = false;
      held = new Promise(done => { release = done; });
      await editor.getByRole('button', { name: 'Inspect proposal' }).click();
      await editor.getByText('Capturing the proposal').waitFor();
      await editor.getByRole('button', { name: 'Back to reviewing views' }).click();
      release();
      held = undefined;
      await frame.getByRole('button', { name: 'Provider and operator review', exact: true }).click();
      await frame.getByText('Saved provider and operator reviews').click();
      assert.equal(await frame.locator('.administration-review select option').count(), 2);
      assert.deepEqual(errors, []);
      assert.deepEqual(outside, []);
      await context.close();
      console.log(profile, width, 'accepted, focused if composed, prepared, reopened offline, preserved earlier ZIP, cancelled stale work;', earlier);
    }
  }
} finally {
  release?.();
  await browser?.close();
  server.closeAllConnections();
  await new Promise(done => server.close(done));
}

async function download(page, button, target) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  await file.saveAs(target);
  const extract = entry => execFileSync('unzip', ['-p', target, entry]);
  const manifest = JSON.parse(extract('manifest.json'));
  for (const [name, expected] of Object.entries(manifest.files)) assert.equal(digest(extract(name)), expected);
  assert.equal(manifest.proposal, '145280');
  assert.equal(manifest.registry, '67059');
  assert.match(extract('review.md').toString(), /<del>Absent<\/del>.*<ins>Registered<\/ins>/);
  return digest(await readFile(target));
}
