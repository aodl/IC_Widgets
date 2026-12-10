// Use real Reviewer Candid responses from a disposable fixture deployment and the unmodified Nexus host.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { IDL } from '@icp-sdk/core/candid';
import { Actor, HttpAgent } from '@icp-sdk/core/agent';
import { idlFactory } from './src/reviewer.did.js';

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
const captureType = idlFactory({ IDL }).fieldsAsObject().observe_administration.retTypes;
const validationType = idlFactory({ IDL }).fieldsAsObject().validate_administration_observation.retTypes;
const captures = new Map(await Promise.all(['145280', '145281', '145284', '145285', '145286'].map(async id => [
  id, await readFile(join(evidence, id === '145280' ? 'observation.didbin' : id + '.didbin')),
])));
const relationships = new Map(await Promise.all(['initial', 'terminal', 'changed', 'removal'].map(async key => [
  key, await readFile(join(evidence, key === 'initial' ? 'relationships.didbin' : 'relationships-' + key + '.didbin')),
])));
const validationHashes = new Set([...captures.values()].flatMap(bytes => [digest(bytes), digest(IDL.encode(captureType, IDL.decode(captureType, bytes)))]));
const authenticRecord = await readFile(join(evidence, '145280-recorded-original.json'));
validationHashes.add(digest(Buffer.from(JSON.parse(JSON.parse(authenticRecord).body).observation, 'hex')));
const actualValidator = process.env.ADMINISTRATION_VALIDATOR_CANISTER && Actor.createActor(idlFactory, {
  agent: await HttpAgent.create({ host: process.env.ADMINISTRATION_VALIDATOR_ORIGIN ?? 'http://127.0.0.1:4987', shouldFetchRootKey: true }),
  canisterId: process.env.ADMINISTRATION_VALIDATOR_CANISTER,
});
let release, held, heldMethod, blocked, calls, relationshipReply, oldBackend;
const server = createServer(async (req, res) => {
  const widget = req.headers.host.split('.')[0];
  const path = new URL(req.url, 'http://localhost').pathname;
  try {
    if (path.startsWith('/fixture/')) {
      calls.push(path);
      if (blocked) { res.writeHead(503).end(); return; }
      if (oldBackend) { res.writeHead(404).end(); return; }
      if (held && path.includes(heldMethod)) await held;
      const method = path.split('/')[2];
      let bytes;
      if (method === 'observe_administration') bytes = captures.get(path.split('/')[3]);
      if (method === 'check_administration_relationships') bytes = relationships.get(relationshipReply);
      if (method === 'validate_administration_observation') {
        const chunks = [];
        for await (const part of req) chunks.push(part);
        const input = Buffer.concat(chunks);
        const validation = actualValidator ? await actualValidator.validate_administration_observation(input)
          : validationHashes.has(digest(input)) ? { Ok: Buffer.from(digest(input), 'hex') }
            : { Err: 'The interpreted observation does not agree with the retained replies.' };
        bytes = IDL.encode(validationType, [validation]);
      }
      if (!bytes) { res.writeHead(404).end(); return; }
      res.setHeader('content-type', 'application/candid');
      res.end(Buffer.from(bytes));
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
    const call = async (method, suffix = '', options) => {
      const response = await fetch('/fixture/' + method + suffix, options);
      if (!response.ok) throw new Error('The controlled source is blocked');
      const { retTypes } = idlFactory({ IDL }).fieldsAsObject()[method];
      return IDL.decode(retTypes, await response.arrayBuffer())[0];
    };
    return { observe_administration: selection => call('observe_administration', '/' + selection.proposal),
      check_administration_relationships: () => call('check_administration_relationships'),
      subnet_snapshot_on_demand: principal => call('subnet_snapshot_on_demand', '/' + principal.toText()),
      validate_administration_observation: bytes => call('validate_administration_observation', '', { method: 'POST', body: bytes }) };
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
        if (window.top === window) {
          const post = MessagePort.prototype.postMessage;
          MessagePort.prototype.postMessage = function (message, ...transfer) {
            if (message?.type === 'configure' && message.instance === 'inspector') {
              window.sendInspectorSubject = (value, offset) => post.call(this, {
                ...message, generation: message.generation + offset, values: { ...message.values, subject: value },
              });
            }
            return post.call(this, message, ...transfer);
          };
        }
        const computeDigest = SubtleCrypto.prototype.digest;
        SubtleCrypto.prototype.digest = async function (algorithm, data) {
          if (window.pauseAdministrationPackage && new TextDecoder().decode(data).includes('ic-widgets-administration-package/1')) {
            window.pauseAdministrationPackage = false;
            await new Promise(resolve => { window.releaseAdministrationPackage = resolve; });
          }
          return computeDigest.call(this, algorithm, data);
        };
        Object.defineProperty(navigator, 'clipboard', { value: { async writeText(value) {
          if (window.allowAdministrationCopy) { window.copiedAdministrationMarkdown = value; return; }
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
      oldBackend = false;
      relationshipReply = 'initial';
      heldMethod = 'observe_administration';
      calls = [];
      held = new Promise(done => { release = done; });
      const embedded = profile === 'inspector';
      await page.goto(origin(embedded ? 'host' : 'standalone'));
      if (embedded) await page.getByRole('button', { name: 'Open prepared example' }).click();
      const frame = embedded ? page.frameLocator('iframe[title="Membership inspector"]') : page;
      await frame.getByRole('button', { name: 'Provider and operator review', exact: true }).click();
      const editor = frame.locator('.administration-review');
      if (embedded) await page.frameLocator('iframe[title="IC Node Map"]').getByText('Provider and operator review has no map or performance scope.').waitFor();
      if (profile === 'standalone' && width === 1280) {
        oldBackend = true;
        await editor.getByLabel('Proposal ID').fill('145280');
        await editor.getByRole('button', { name: 'Inspect proposal' }).click();
        await editor.getByText(/You can retry using the selected proposal/).waitFor();
        assert.equal(await editor.getByLabel('Proposal ID').inputValue(), '145280');
        oldBackend = false;
      }
      await editor.getByLabel('Proposal ID').fill('145280');
      await editor.getByText('Predecessor and selected records').click();
      await editor.getByLabel('Predecessor provider principal').fill('7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe');
      await editor.getByLabel('Operator principals').fill('yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae 5atxd-q4jom-dtpxr-awd3p-e562x-hpavj-godtj-g6vmz-of2c6-ildhh-fae');
      await editor.getByRole('button', { name: 'Inspect proposal' }).click();
      await editor.getByText('Capturing the proposal').waitFor();
      if (embedded) await page.getByRole('button', { name: 'Focus Membership inspector' }).click();
      release();
      held = undefined;
      await editor.getByText(/Source observation retained.*Accepted before-state/).waitFor();
      await editor.getByText(/Registration leaves operator assignments/).first().waitFor();
      await editor.getByText(/Governance register replies replayed/).first().waitFor().catch(async error => {
        console.error(await editor.innerText(), errors);
        throw error;
      });
      assert.equal(await editor.getByLabel('Vote', { exact: true }).inputValue(), 'Pending');
      await editor.getByLabel('Vote', { exact: true }).fill('Pending');
      await editor.getByLabel('Reviewer summary', { exact: true }).fill('I recommend rejection until the provider explains why the principal needs replacing.');
      if (!embedded && width === 1280) {
        await frame.locator('.saved-reviews > summary').click();
        const preferences = frame.locator('.saved-reviews').locator('details').filter({ has: frame.getByText('Publication template and ledger', { exact: true }) }).first();
        await preferences.getByText('Publication template and ledger', { exact: true }).click();
        await preferences.getByLabel('Reviewer attribution', { exact: true }).fill('Saved smoke attribution');
        await preferences.getByLabel('Labelled neuron links, one Label | URL per line').fill('Fixture link | https://dashboard.internetcomputer.org/neuron/123');
        await preferences.getByLabel('Footer Markdown', { exact: true }).fill('Saved smoke footer');
        await preferences.getByRole('button', { name: 'Save publication preparation' }).click();
        await editor.locator('.markdown-preview').last().getByText('Saved smoke attribution').waitFor();
        await editor.locator('.markdown-preview').last().getByRole('link', { name: 'Fixture link' }).waitFor();
        await editor.getByLabel('Attribution setting').selectOption('omit');
        await editor.getByLabel('Footer setting').selectOption('omit');
        assert.doesNotMatch(await editor.locator('.markdown-preview').last().innerText(), /Saved smoke|Fixture link/);
        await frame.locator('.saved-reviews > summary').click();
      }
      await editor.getByRole('button', { name: 'Copy review Markdown' }).click();
      await editor.getByText('Review Markdown selected for manual copying.').waitFor();
      const generated = editor.getByRole('textbox', { name: 'Generated Markdown' });
      assert.match(await generated.inputValue(), /\*\*VOTE\*\*: Pending\n\n\*\*TLDR\*\*: I recommend rejection/);
      assert.equal(await generated.evaluate(text => text.selectionEnd - text.selectionStart === text.value.length), true);
      await editor.getByRole('button', { name: 'Check selected nodes and related proposals' }).click();
      await editor.getByText('Relationship observation retained.').waitFor();
      assert.equal(await generated.count(), 0);
      await editor.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
      await editor.getByText(/Package prepared and retained/).waitFor();
      const earlier = await download(page, editor.getByRole('button', { name: /Download prepared ZIP/ }), join(out, profile + '-' + width + '.zip'));
      await editor.evaluate(() => { window.allowAdministrationCopy = true; });
      await editor.getByRole('button', { name: 'Copy review Markdown' }).click();
      await editor.getByText('Review Markdown copied.', { exact: true }).waitFor();
      const copied = await editor.evaluate(() => window.copiedAdministrationMarkdown);
      assert.equal(copied, execFileSync('unzip', ['-p', join(out, profile + '-' + width + '.zip'), 'review.md']).toString());
      await editor.evaluate(() => { window.allowAdministrationCopy = false; });
      relationshipReply = 'terminal';
      const check = editor.getByRole('button', { name: 'Check selected nodes and related proposals' });
      await check.click();
      await editor.getByText('Lifecycle at the later relationship observation · Executed').waitFor();
      relationshipReply = 'changed';
      await check.click();
      await editor.getByText(/instruction changed/i).waitFor();
      await editor.getByText('Lifecycle at the later relationship observation · Executed').waitFor();
      blocked = true;
      await check.click();
      await editor.getByText(/controlled source is blocked/).waitFor();
      await editor.getByText('Lifecycle at the later relationship observation · Executed').waitFor();
      const firstCalls = calls.length;
      if (embedded) await page.getByRole('button', { name: 'Return to dashboard' }).click();
      await editor.getByText('Saved provider and operator reviews').click();
      const selection = editor.getByLabel('Saved review');
      await selection.selectOption({ index: 1 });
      await editor.getByText(/Saved review · #145280/).waitFor();
      assert.equal(await editor.getByLabel('Vote', { exact: true }).inputValue(), 'Pending');
      assert.equal(calls.length, firstCalls);
      await editor.getByLabel('Reviewer summary', { exact: true }).fill('Second draft. Original package remains available.');
      await editor.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
      await editor.getByRole('button', { name: /Download prepared ZIP/ }).nth(1).waitFor();
      const restored = await download(page, editor.getByRole('button', { name: /Download prepared ZIP/ }).nth(1), join(out, profile + '-' + width + '-earlier.zip'));
      assert.equal(restored, earlier);
      assert.equal(calls.length, firstCalls);
      await page.screenshot({ path: join(out, profile + '-' + width + '.png'), fullPage: !embedded });
      await editor.getByLabel('Reviewer summary', { exact: true }).fill('This aborted preparation must never be saved.');
      await editor.evaluate(() => { window.pauseAdministrationPackage = true; });
      await editor.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
      await expectPoll(() => editor.evaluate(() => typeof window.releaseAdministrationPackage === 'function'));
      await editor.getByRole('button', { name: 'Return to live review' }).click();
      await editor.evaluate(() => window.releaseAdministrationPackage());
      await selection.selectOption({ index: 1 });
      await editor.getByText(/Saved review · #145280/).waitFor();
      assert.equal(await editor.getByRole('button', { name: /Download prepared ZIP/ }).count(), 2);
      blocked = false;
      relationshipReply = 'initial';
      heldMethod = 'check_administration_relationships';
      held = new Promise(done => { release = done; });
      const refreshRequest = page.waitForRequest(request => request.url().includes('/fixture/check_administration_relationships'));
      await check.click();
      await refreshRequest;
      await editor.getByRole('button', { name: 'Return to live review' }).click();
      release();
      held = undefined;
      await selection.selectOption({ index: 1 });
      await editor.getByText('Lifecycle at the later relationship observation · Executed').waitFor();
      await editor.getByRole('button', { name: 'Return to live review' }).click();
      await editor.getByLabel('Proposal ID').waitFor();
      blocked = false;
      heldMethod = 'observe_administration';
      held = new Promise(done => { release = done; });
      await editor.getByRole('button', { name: 'Inspect proposal' }).click();
      await editor.getByText('Capturing the proposal').waitFor();
      await editor.getByRole('button', { name: 'Back to reviewing views' }).click();
      release();
      held = undefined;
      await frame.getByRole('button', { name: 'Provider and operator review', exact: true }).click();
      await frame.getByText('Saved provider and operator reviews').click();
      await editor.getByText('Predecessor and selected records').click();
      assert.equal(await frame.locator('.administration-review select option').count(), 2);
      const openFile = editor.getByLabel('Import portable case JSON');
      const upload = async (id, alter, relationshipEvidence) => {
        const [payload] = IDL.decode(captureType, captures.get(id));
        alter?.(payload.Ok.outcome.Ok, payload.Ok);
        const observation = Buffer.from(IDL.encode(captureType, [payload])).toString('hex');
        const body = JSON.stringify({ schema: 'ic-widgets-administration-case/1', fixture: true, observation });
        await openFile.setInputFiles({ name: 'administration.json', mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify({ body, caseSha256: digest(body), relationshipEvidence })) });
      };
      const validationCount = () => calls.filter(path => path === '/fixture/validate_administration_observation').length;
      for (const [id, tamper] of [
        ['145280', row => { row.initial.action.AddProvider.reward_account[0][0] ^= 1; }],
        ['145281', row => { row.original_operators[0][1].state.Registered.node_allowance += 1n; }],
        ['145280', row => { row.initial_providers[0].providers[0].splice(0); }],
        ['145281', row => { row.effective_operator[0].node_allowance += 1n; }],
        ['145281', row => { row.accepted = false; }],
        ['145281', (_, response) => { response.registry_version[0] += 1n; }],
      ]) {
        const previous = validationCount();
        await upload(id, tamper);
        await editor.getByText(/Portable administration validation failed/).waitFor();
        assert.equal(validationCount(), previous + 1);
      }
      const previous = validationCount();
      await upload('145281', undefined, Buffer.from(relationships.get('initial')).toString('hex'));
      await editor.getByText(/different case, action or Registry pin/).waitFor();
      assert.equal(validationCount(), previous);
      await upload('145281');
      await editor.getByText(/Saved review · #145281.*Accepted before-state/).waitFor();
      await editor.getByText(/The provider reference is the only change/).first().waitFor();
      await editor.getByText(/The proposed provider was registered/).first().waitFor();
      assert.equal(await editor.getByText(/Imported evidence passed internal validation/).first().isVisible(), true);
      const verified = calls.length;
      blocked = true;
      await editor.getByLabel('Saved review').selectOption({ label: await editor.getByLabel('Saved review').locator('option').filter({ hasText: '#145281' }).textContent() });
      await editor.getByText(/Saved review · #145281/).waitFor();
      assert.equal(calls.length, verified);
      blocked = false;
      await editor.getByRole('button', { name: 'Return to live review' }).click();
      for (const [id, text] of [['145284', /did not contain the proposed provider/], ['145285', /references this provider in the pinned Registry record/],
        ['145286', /Incomplete or invalid before-state/]]) {
        await editor.getByLabel('Proposal ID').fill(id);
        await editor.getByLabel('Predecessor provider principal').fill('');
        await editor.getByLabel('Operator principals').fill(id === '145285' ? 'yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae' : '');
        await editor.getByLabel('Node principals').fill(id === '145285' ? 'bxtlc-zjvai' : '');
        await editor.getByRole('button', { name: 'Inspect proposal' }).click();
        await editor.getByText(text).first().waitFor();
        if (id === '145284') {
          await editor.getByText('The proposed data-centre record was verified at the Registry pin.').first().waitFor();
          await editor.getByRole('button', { name: 'Copy review Markdown' }).click();
          const markdown = await editor.getByRole('textbox', { name: 'Generated Markdown' }).inputValue();
          assert.match(markdown, /<ins>17<\/ins>/);
          assert.match(markdown, /legacy node allowance.*does not establish registration capacity/);
          assert.match(markdown, /Comparison scope and qualifications[\s\S]*audited Registry mutation/);
        }
        if (id === '145285') {
          relationshipReply = 'removal';
          await editor.getByRole('button', { name: 'Check selected nodes and related proposals' }).click();
          await editor.getByText(/1 registered node was observed/).first().waitFor();
          await editor.getByRole('button', { name: 'Copy review Markdown' }).click();
          assert.match(await editor.getByRole('textbox', { name: 'Generated Markdown' }).inputValue(), /Registered.*Consensus/s);
        }
        if (id === '145286') {
          await editor.getByRole('heading', { name: 'Proposed instruction', exact: true }).waitFor();
          assert.equal(await editor.getByRole('button', { name: 'Check selected nodes and related proposals' }).count(), 0);
          assert.doesNotMatch(await editor.innerText(), /\[object HTML|\bnull\b/);
        }
        await editor.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
        const target = join(out, `${profile}-${width}-${id}.zip`);
        const result = await downloadPackage(page, editor.getByRole('button', { name: /Download prepared ZIP/ }), target);
        assert.equal(result.manifest.proposal, id);
        assert.equal(result.manifest.accepted, id !== '145286');
        assert.match(result.markdown, text);
        const [record] = IDL.decode(captureType, Buffer.from(JSON.parse(result.technical.body).observation, 'hex'));
        assert.equal(record.Ok.outcome.Ok.accepted, result.manifest.accepted);
        if (id === '145284') assert.equal(record.Ok.outcome.Ok.effective_operator[0].node_allowance, 17n);
        if (id === '145285') assert.ok(result.technical.relationshipEvidence);
        if (id !== '145286') await page.screenshot({ path: join(out, `${profile}-${width}-${id}.png`) });
      }
      if (embedded) {
        await editor.getByLabel('Saved review').selectOption({ label: await editor.getByLabel('Saved review').locator('option')
          .filter({ hasText: '#145280' }).textContent() });
        await editor.getByText(/Saved review · #145280/).waitFor();
        const before = calls.length;
        const value = subnet => ({kind:'ready', profile:{id:'urn:ic-widgets:inspection-subject',major:1},
          revision:subnet, value:{kind:'subnet',subnet}});
        const subnets = ['qj5wi-pyua5-sua37-74fbc-yr3we-tgfdp-evua6-7e5ky-sv6r5-ofbti-oae',
          'pae4o-o6dxf-xki7q-ezclx-znyd6-fnk6w-vkv5z-5lfwh-xym2i-otrrw-fqe'];
        await page.evaluate(values => values.forEach((value, index) => window.sendInspectorSubject(value, index + 1)), subnets.map(value));
        await editor.getByText(/Saved review · #145280/).waitFor();
        assert.equal(await editor.getByLabel('Vote', { exact: true }).inputValue(), 'Pending');
        assert.equal(calls.length, before);
        await editor.getByRole('button', { name: 'Return to live review' }).click();
        await expectPoll(() => calls.some(path => path.includes(subnets[1])));
        assert.equal(calls.some(path => path.includes(subnets[0])), false);
      }
      if (profile === 'standalone' && width === 1280) {
        await editor.getByRole('button', { name: 'Back to reviewing views' }).click();
        await frame.locator('.saved-reviews > summary').click();
        const library = frame.locator('.saved-reviews');
        await library.getByRole('button', { name: 'Open administration review #145280' }).click();
        await editor.getByText(/Saved review · #145280/).waitFor();
        assert.equal(await editor.getByLabel('Vote', { exact: true }).inputValue(), 'Pending');
        await editor.getByRole('button', { name: 'Back to reviewing views' }).click();
        await frame.locator('.saved-reviews > summary').click();
        await library.getByLabel('Select cases for bulk actions').check();
        await library.getByRole('button', { name: 'Select visible cases', exact: true }).click();
        await library.getByRole('button', { name: 'Prepare selected reviews' }).click();
        await frame.getByText(/^\d+ packages saved locally\.$/).waitFor();
        const bulk = library.getByRole('button', { name: 'Download completed reviews' });
        const saveBulk = async name => {
          const [file] = await Promise.all([page.waitForEvent('download'), bulk.click()]);
          const path = join(out, name);
          await file.saveAs(path);
          return JSON.parse(execFileSync('unzip', ['-p', path, 'batch-index.json']));
        };
        const before = await saveBulk('administration-bulk.zip');
        assert.equal(before.completed.length, 5);
        await library.getByRole('listitem').filter({ hasText: 'Provider and operator review #145280' }).getByText('Case actions', { exact: true }).click();
        page.once('dialog', dialog => dialog.accept());
        await library.getByRole('listitem').filter({ hasText: 'Provider and operator review #145280' })
          .getByRole('button', { name: 'Delete local administration case' }).click();
        await library.getByRole('button', { name: 'Open administration review #145280' }).waitFor({ state: 'detached' });
        const after = await saveBulk('administration-bulk-after-deletion.zip');
        assert.deepEqual(after.completed, before.completed);
        const originalFile = library.getByLabel('Import portable case JSON');
        await originalFile.setInputFiles({ name: 'recorded-145280.json', mimeType: 'application/json', buffer: authenticRecord });
        await editor.getByText(/Saved review · #145280.*67059/).waitFor();
        assert.equal(await editor.evaluate(node => node.ownerDocument.activeElement.tagName), 'H3');
        const preview = editor.locator('.markdown-preview').last();
        await preview.getByText('Source observations', { exact: true }).click();
        assert.match(await preview.innerText(), /21:10:18Z/);
        assert.match(await preview.innerText(), /Disposable verification replay began/);
        const offline = calls.length;
        blocked = true;
        await editor.getByLabel('Saved review').selectOption({ index: 1 });
        await editor.getByText(/Saved review · #145280/).waitFor();
        const [exported] = await Promise.all([page.waitForEvent('download'),
          editor.getByRole('button', { name: 'Download portable case', exact: true }).click()]);
        const reopened = JSON.parse(await readFile(await exported.path()));
        assert.deepEqual(reopened.recordedSource, JSON.parse(authenticRecord).recordedSource);
        assert.equal(calls.length, offline);
        await editor.getByLabel('Reviewer summary', { exact: true }).fill('Capacity recovery smoke.');
        const database = async operation => editor.evaluate((_, operation) => new Promise((resolve, reject) => {
          const open = indexedDB.open('ic-widgets-review-cases-v1', 1);
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('rows', 'readwrite');
            const rows = tx.objectStore('rows');
            const keys = rows.getAllKeys();
            keys.onsuccess = () => {
              if (operation === 'fill') {
                for (let index = keys.result.length; index < 192; index++) rows.put({key:'test-capacity/' + index, bytes:0});
              }
            };
            tx.oncomplete = () => { db.close(); resolve(keys.result); };
            tx.onerror = () => { db.close(); reject(tx.error); };
          };
        }), operation);
        const originalKeys = await database('fill');
        await editor.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
        await editor.getByText(/Capture storage is full/).waitFor();
        await editor.getByRole('button', { name: 'Back to reviewing views' }).click();
        await frame.locator('.saved-reviews > summary').click();
        const orphan = library.getByRole('listitem').filter({ hasText: 'Administration packages without a saved case · #145280' });
        await orphan.getByText(/Prepared administration revisions/).click();
        const remove = orphan.getByRole('button', { name: /Delete revision/ }).first();
        const removed = (await remove.textContent()).split(' ').at(-1);
        page.once('dialog', dialog => dialog.accept());
        await remove.click();
        await orphan.getByRole('button', { name: 'Delete revision ' + removed, exact:true }).waitFor({ state:'detached' });
        await library.getByRole('button', { name: 'Open administration review #145280' }).click();
        await editor.getByText(/Saved review · #145280/).waitFor();
        await editor.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
        await editor.getByText(/Package prepared and retained/).waitFor();
        await expectPoll(async () => (await database('read')).length === 192);
        const retainedKeys = new Set(await database('read'));
        assert.deepEqual(originalKeys.filter(key => !retainedKeys.has(key)).map(key => key.split('/').at(-1).slice(0, 12)), [removed]);
        blocked = false;
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(outside, []);
      await context.close();
      console.log(profile, width, 'registration, operator updates, removal, rejected before-state, lifecycle, offline reopen and portable checks;', earlier);
    }
  }
} finally {
  release?.();
  await browser?.close();
  server.closeAllConnections();
  await new Promise(done => server.close(done));
}

async function download(page, button, target) {
  const { manifest, markdown } = await downloadPackage(page, button, target);
  assert.equal(manifest.proposal, '145280');
  assert.equal(manifest.registry, '67059');
  assert.match(markdown, /<del>Absent<\/del>.*<ins>Registered<\/ins>/);
  return digest(await readFile(target));
}

async function downloadPackage(page, button, target) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  await file.saveAs(target);
  const extract = entry => execFileSync('unzip', ['-p', target, entry]);
  const manifest = JSON.parse(extract('manifest.json'));
  for (const [name, expected] of Object.entries(manifest.files)) assert.equal(digest(extract(name)), expected);
  return { manifest, markdown: extract('review.md').toString(), technical: JSON.parse(extract('case.json')) };
}

async function expectPoll(ready) {
  for (let trial = 0; trial < 60; trial++) {
    if (await ready()) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('Package preparation did not reach its controlled wait point.');
}
