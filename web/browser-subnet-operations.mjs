// Controlled Candid replies exercise the normal app, case store and exact-origin bridge.
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { IDL } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';
import { idlFactory } from './src/reviewer.did.js';
import { recordedSubnetOperation } from './src/subnet-operation-review.js';

const output = process.argv[2];
if (!output) throw new Error('Usage: node web/browser-subnet-operations.mjs output-directory');
await mkdir(output, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
const fixture = recordedSubnetOperation();
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const principal = value => Principal.fromText(value);
const src = principal(fixture.source), dst = principal(fixture.destination);
const at = BigInt(Date.parse('2026-12-09T12:47:35.232Z')) * 1000000n;
const callType = idlFactory({ IDL }).fieldsAsObject();
const receipt = id => ({ id, reject: [], method: 'get_proposal_info', reused: [], argument_hash: [], reply_bytes: 0n,
  source: src, item: 'fixture', reply_hash: [], observed_at: at + id * 1000000n });
const usage = { balance_after: 0n, cache: [], calls: 2, balance_before: 0n, instructions: 0n,
  source_bytes: 0n, peak_batch_reservation: 0n, started_at: at, finished_at: at };
const live = outcome => ({ Ok: { registry_version: [67128n], usage, outcome, receipts: [receipt(1n), receipt(2n)] } });
function inspection(id, mode = 'merge') {
  const config = mode === 'config', instruction = mode === 'instruction';
  return live({ Ok: { title: ['Controlled ' + mode], migration_overlap: [[]], function: instruction ? [] : [config ? 7 : 59],
    subnets: instruction ? [] : fixture.subnets.filter(row => !config || row.id === fixture.source).map(row => ({
      subnet: principal(row.id), members: row.members.map(principal), cooling_down: false, halt_at_cup_height: false,
      is_halted: false, kind: 1, topology: [], points: row.points.filter(node => node.point)
        .map(node => [principal(node.id), node.point.lat, node.point.lon, node.dc ?? '']),
    })),
    lifecycle_bracket: true, records: [], kind: instruction ? { InstallCode: null } : { SubnetOperation: null },
    change_discovery: [], final_proposal: [{ receipt: 2n, bytes: [] }], issues: [],
    operation: instruction ? [] : [config ? { Configure: { subnet: src, cooling_down: [true], halt_at_cup_height: [],
      is_halted: [], unreviewed_fields: [] } } : { Merge: { source_subnet: src, destination_subnet: dst } }],
    source_ranges: mode === 'merge' ? [{ start: principal(fixture.sourceRanges.at(-1)[0]), end: principal(fixture.sourceRanges.at(-1)[1]) }] : [],
    proposal: BigInt(id), lifecycle: 1, initial: { receipt: 1n, bytes: [] }, payload_hash: [Buffer.from(fixture.payload, 'hex')],
  } });
}

const widgetOrigin = 'http://review.localhost', hostOrigin = 'http://host.localhost';
const original = await readFile(new URL('./src/client.js', import.meta.url), 'utf8');
const connect = 'export async function connect() {';
assert.equal(original.split(connect).length, 2);
const client = original.replace(connect, `${connect}
  const call = async (method, id) => {
    const response = await fetch('/fixture/' + method + '/' + id);
    if (response.status === 504) throw new Error('Controlled timeout');
    if (response.status === 404) throw Object.assign(new Error('Method absent'), { code: { rejectErrorCode: 'IC0536' } });
    return IDL.decode(idlFactory({ IDL }).fieldsAsObject()[method].retTypes, await response.arrayBuffer())[0];
  };
  return {
    inspect_proposal_operation: id => call('inspect_proposal_operation', id),
    begin_membership_review: ids => call('begin_membership_review', ids[0]),
    observed_proposal_purpose: async () => [],
  };
}
async function originalConnect() {`);
const html = await readFile(new URL('./index.html', import.meta.url), 'utf8');
const styles = (await Promise.all(['styles.css', 'reviewer-experience.css', 'review-library.css']
  .map(name => readFile(new URL('./' + name, import.meta.url), 'utf8')))).join('\n');
const host = `<iframe src="${widgetOrigin}/embed" sandbox="allow-scripts allow-same-origin allow-downloads" style="border:0;width:100%;height:98vh"></iframe>
<script>
const protocol = 'network-nexus/0.1', session = 'browser-test', instance = 'inspector';
const frame = document.querySelector('iframe');
const target = '${widgetOrigin}';
let generation = 0, channel;
frame.onload = () => frame.contentWindow.postMessage({ protocol, session, instance, type: 'hello' }, target);
addEventListener('message', event => {
  if (event.origin !== target || event.data.type !== 'ready') return;
  channel = new MessageChannel();
  frame.contentWindow.postMessage({ protocol, session, instance, type: 'channel' }, target, [channel.port2]);
  window.configure = values => channel.port1.postMessage({ protocol, session, instance, type: 'configure', values, generation: ++generation });
  configure({});
});
</script>`;

try {
  for (const [profile, width] of [['standalone', 1280], ['inspector', 390]]) {
    const { outputFiles: [bundle] } = await build({
      entryPoints: [new URL('./src/app.js', import.meta.url).pathname], bundle: true, write: false, target: 'es2022',
      define: { REVIEWER_ID: '"aaaaa-aa"', LOCAL_REPLICA: 'false', FIXTURE_REPLAY: 'null', TEST_CASES: '[]',
        EMBED_WIDGET: JSON.stringify(profile === 'inspector' ? { view: profile, host: hostOrigin } : null) },
      plugins: [{ name: 'controlled-client', setup(builder) {
        builder.onLoad({ filter: /\/src\/client\.js$/ }, () =>
          ({ contents: client, loader: 'js', resolveDir: new URL('./src', import.meta.url).pathname }));
      } }],
    });
    const context = await browser.newContext({ viewport: { width, height: 870 }, acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const calls = [], outside = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let pending, hold = false, mode = 'merge', reply, membershipFailure;
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === hostOrigin) return route.fulfill({ contentType: 'text/html', body: host });
      if (url.origin !== widgetOrigin) { outside.push(url.href); return route.abort(); }
      if (['/', '/embed'].includes(url.pathname)) return route.fulfill({ contentType: 'text/html', body: html });
      if (url.pathname === '/app.js') return route.fulfill({ contentType: 'text/javascript', body: Buffer.from(bundle.contents) });
      if (url.pathname === '/styles.css') return route.fulfill({ contentType: 'text/css', body: styles });
      if (url.pathname.startsWith('/fixture/')) {
        const [, , method, id] = url.pathname.split('/');
        calls.push([method, id]);
        if (hold) {
          hold = false;
          const deferred = Promise.withResolvers();
          pending = deferred.resolve;
          await deferred.promise;
        }
        if (method === 'begin_membership_review') {
          const body = membershipFailure ?? { Err: 'Unexpected Membership capture' };
          membershipFailure = undefined;
          return route.fulfill({ body: Buffer.from(IDL.encode(callType[method].retTypes, [body])) });
        }
        const body = reply ?? inspection(id, mode);
        reply = undefined;
        if (typeof body === 'number') return route.fulfill({ status: body });
        return route.fulfill({ body: Buffer.from(IDL.encode(callType[method].retTypes, [body])) });
      }
      return route.fulfill({ status: 404 });
    });
    await page.goto(profile === 'inspector' ? hostOrigin : widgetOrigin);
    const frame = profile === 'inspector' ? page.frameLocator('iframe') : page;
    const review = frame.locator('.subnet-operation-review');
    const status = frame.locator('#report > .status');
    const button = name => frame.getByRole('button', { name, exact: typeof name === 'string' });
    const inspect = button('Inspect proposal ID');
    const input = frame.getByLabel('Live proposal ID');
    const heading = review.locator('h2');
    const summary = review.getByLabel('Reviewer summary', { exact: true });
    const maps = review.locator('.subnet-operation-maps > section');
    const recorded = async id => {
      const list = frame.getByText('Recorded subnet operation cases', { exact: true });
      if (!(await list.evaluate(el => el.parentElement.open))) await list.click();
      await button(new RegExp('^#' + id + ' · ')).click();
      await heading.getByText('#' + id, { exact: true }).waitFor();
      await summary.waitFor();
    };
    const openSaved = async id => {
      const details = frame.locator('details.saved-reviews');
      if (!(await details.evaluate(el => el.open))) await details.locator(':scope > summary').click();
      await details.locator('li').filter({ hasText: 'Registry 67096' })
        .getByRole('button', { name: 'Open subnet operation #' + id, exact: true }).click();
      await summary.waitFor();
    };
    const start = async id => { await input.fill(id); await inspect.click(); };
    const release = async () => {
      const response = page.waitForResponse(row => row.url().includes('/fixture/'));
      const barrier = pending;
      assert.ok(barrier);
      pending = undefined;
      barrier();
      await response;
      // Enqueue a succeeding live inspection or assert the already-rendered selection below.
    };
    const returnLive = () => button('Return to live review').click();
    const packageBytes = async () => {
      const downloaded = page.waitForEvent('download');
      await button(/Download prepared ZIP/).first().click();
      return readFile(await (await downloaded).path());
    };
    const holdInspection = async id => {
      hold = true;
      const requested = page.waitForRequest(row => row.url().endsWith('/inspect_proposal_operation/' + id));
      await start(id);
      await requested;
      assert.ok(pending);
    };
    async function assertCase(state, id, draft, report) {
      assert.match(await heading.innerText(), new RegExp('#' + id + '.*' + state + '.*Registry 67096'));
      assert.equal(await summary.inputValue(), draft);
      assert.equal(await maps.count(), 2);
      assert.equal(await review.locator(':scope > div').innerText(), report);
      assert.equal(await heading.evaluate(el => el.ownerDocument.activeElement === el), true);
    }
    await button('Subnet operations review').click();
    await holdInspection('145487');
    assert.equal(await inspect.isDisabled(), true);
    await input.press('Enter');
    assert.equal(calls.length, 1);
    await recorded('145487');
    await summary.fill('Recorded Pending summary ' + profile);
    await button('Prepare and retain ZIP').click();
    await button(/Download prepared ZIP/).first().waitFor();
    const firstPackage = await packageBytes();
    const report = await review.locator(':scope > div').innerText();
    assert.match(report, /11 distinct source ranges/);
    assert.match(report, /10 observed source ranges overlap 10 migration entries/);
    await heading.evaluate(el => el.focus());
    await release();
    await assertCase('Recorded', '145487', 'Recorded Pending summary ' + profile, report);
    assert.equal(await status.innerText(), 'Package prepared and retained · ' + (await button(/Download prepared ZIP/).first().innerText()).split(' ').at(-1));

    for (const failure of [null, 504, { Err: 'another on-demand request is running' },
      live({ Err: { InvalidEvidence: { MalformedPayload: { id: 145483n, observation: 1n } } } })]) {
      await returnLive();
      assert.equal(await input.inputValue(), failure === null ? '145487' : '145483');
      await holdInspection('145483');
      reply = failure ?? inspection('145483', 'config');
      await openSaved('145487');
      const draft = 'Saved Pending summary ' + JSON.stringify(failure, (_, value) => typeof value === 'bigint' ? String(value) : value);
      await summary.fill(draft);
      const savedReport = await review.locator(':scope > div').innerText();
      await heading.evaluate(el => el.focus());
      await release();
      await assertCase('Saved', '145487', draft, savedReport);
      assert.equal(await status.innerText(), 'Saved case opened.');
      assert.equal(digest(await packageBytes()), digest(firstPackage));
    }
    assert.equal(calls.filter(([method]) => method === 'begin_membership_review').length, 0);

    await returnLive();
    await holdInspection('145487');
    mode = 'instruction';
    await start('145488');
    await release();
    await heading.getByText('#145488', { exact: true }).waitFor();
    assert.match(await status.innerText(), /Inspection complete/);
    assert.equal(await maps.count(), 0);
    const noNull = () => review.evaluate(el => !Array.from(el.querySelectorAll('*')).some(child => child.textContent.trim() === 'null'));
    assert.equal(await noNull(), true);
    mode = 'config';
    await start('145483');
    await heading.getByText('#145483', { exact: true }).waitFor();
    assert.equal(await noNull(), true);
    mode = 'zero';
    await start('145487');
    await heading.getByText('#145487', { exact: true }).waitFor();
    assert.equal(await noNull(), true);
    assert.match(await review.innerText(), /0 distinct source ranges/);
    assert.match(await review.innerText(), /Historical context · Registry 67096/);
    for (const failure of [504, { Err: 'another on-demand request is running' }, live({ Err: { PublicBudget: null } })]) {
      reply = failure;
      await start('145487');
      await frame.getByText(/Inspection failed/).waitFor();
      assert.equal(await inspect.isEnabled(), true);
    }
    assert.equal(calls.filter(([method]) => method === 'begin_membership_review').length, 0);
    await page.screenshot({ path: output + '/' + profile + '.png' });
    assert.deepEqual(errors, []);
    assert.deepEqual(outside, []);
    await context.close();
    console.log(profile + ' ' + width + 'px · delayed selection, settled progress and retained ZIP verified');
  }
} finally {
  await browser.close();
}
