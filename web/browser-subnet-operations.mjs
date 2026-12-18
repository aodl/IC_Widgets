// Controlled Candid replies exercise the normal app, case store and exact-origin bridge.
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { IDL } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';
import { idlFactory } from './src/reviewer.did.js';
import { recordedSubnetOperation } from './src/subnet-operation-review.js';

const [output, legacyZip] = process.argv.slice(2);
// Chromium may defer each of the three full-size PNG encoding callbacks.
const publicationTimeout = 25000;
if (!output) throw new Error('Usage: node web/browser-subnet-operations.mjs output-directory [predecessor-zip]');
await mkdir(output, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
const fixture = recordedSubnetOperation();
const unzip = (path, name) => execFileSync('unzip', ['-p', path, name]);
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
// Constructed distributions for rendering qualification. The historical case
// has no full topology distributions and continues to use its original bytes.
function fixtureTopology(row) {
  const members = row.members.map(principal);
  const source = row.id === fixture.source;
  const counts = source ? [7, 3] : [4, 3, 3, 3];
  const unknown = members.length - counts.reduce((total, count) => total + count, 0);
  assert.equal(members.length, 13);
  return {
    members, added: [], removed: [], retained: members, baseline_count: members.length,
    member_count: members.length, net_change: 0n,
    distances: { known_nodes: 2, unknown_nodes: 11, valid_pairs: 1n, total_pairs: 78n,
      minimum_metres: [12000], mean_metres: [12000], maximum_metres: [12000] },
    distributions: [[{ Provider: null }, {
      groups: counts.map((count, index) => [{ Principal: members[index] }, count]),
      largest: [counts[0]], smallest: [counts.at(-1)], mean_ratio: [], unknown,
      greater_than_one_third: [{ nodes_required: 5, groups_to_reach: unknown ? [] : [2] }],
      fault_budget_plus_one: [{ nodes_required: 5, groups_to_reach: unknown ? [] : [2] }],
    }]],
  };
}
function inspection(id, mode = 'merge') {
  const config = mode === 'config', instruction = mode === 'instruction';
  return live({ Ok: { title: ['Controlled ' + mode], migration_overlap: [[]], function: instruction ? [] : [config ? 7 : 59],
    subnets: instruction ? [] : fixture.subnets.filter(row => !config || row.id === fixture.source).map(row => ({
      subnet: principal(row.id), members: row.members.map(principal), cooling_down: false, halt_at_cup_height: false,
      is_halted: false, kind: 1, topology: mode === 'topology' ? [fixtureTopology(row)] : [],
      points: row.points.filter(node => node.point)
        .map(node => [principal(node.id), node.point.lat, node.point.lon, node.dc ?? '']),
    })),
    lifecycle_bracket: true, records: [], kind: instruction ? { InstallCode: null } : { SubnetOperation: null },
    change_discovery: [], final_proposal: [{ receipt: 2n, bytes: [] }], issues: [], creation: [],
    operation: instruction ? [] : [config ? { Configure: { subnet: src, cooling_down: [true], halt_at_cup_height: [],
      is_halted: [], unreviewed_fields: [] } } : { Merge: { source_subnet: src, destination_subnet: dst } }],
    source_ranges: mode === 'merge' ? [{ start: principal(fixture.sourceRanges.at(-1)[0]), end: principal(fixture.sourceRanges.at(-1)[1]) }] : [],
    proposal: BigInt(id), lifecycle: 1, initial: { receipt: 1n, bytes: [] }, payload_hash: [Buffer.from(fixture.payload, 'hex')],
  } });
}

function creation(id, kind, bracket = true) {
  const body = inspection(id, 'config');
  const row = body.Ok.outcome.Ok;
  const members = fixture.subnets[0].members.map(principal);
  const located = fixture.subnets[0].points.filter(row => row.point && row.dc).slice(0, 2)
    .map(row => [principal(row.id), row.point.lat, row.point.lon, row.dc]);
  assert.equal(located.length, 2);
  const unlocated = members.find(member => located.every(([node]) => node.toText() !== member.toText()));
  Object.assign(row, { operation: [], function: [1], lifecycle_bracket: bracket, subnets: [],
    creation: [{ instruction: { members, subnet_type: kind, requested_subnet_id: [], initial_dkg_subnet_id: [] },
      evidence: [{ topology: fixtureTopology(fixture.subnets[0]), listed_subnets: [129], checked_subnets: 2,
        points: [[...located, [src, 1, 2, 'outside-roster'], [unlocated, 91, 2, 'invalid-location']]],
        nodes: members.map((node, index) => ({ node, registered: [true], api_boundary: [index === 1],
          observed_subnets: index === 0 ? [src] : [] })) }],
    }],
  });
  return body;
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
    let pending, hold, mode = 'merge', reply, membershipFailure;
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
        if (hold && method === hold.method && id === hold.id) {
          const reached = hold.reached;
          hold = undefined;
          const deferred = Promise.withResolvers();
          pending = deferred.resolve;
          reached();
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
    const waitForPreparation = () => frame.getByText(/^Package prepared and retained/)
      .waitFor({ timeout: publicationTimeout });
    const button = name => frame.getByRole('button', { name, exact: typeof name === 'string' });
    const inspect = button('Inspect proposal ID');
    const input = frame.getByLabel('Live proposal ID');
    const heading = review.getByRole('heading', { name: /^#\d+ ·/ });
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
    async function download(name) {
      const downloaded = page.waitForEvent('download', { timeout: publicationTimeout });
      await button(name).first().click();
      const file = await downloaded;
      return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
    }
    const packageBytes = async (name = /Download prepared ZIP/) => (await download(name)).bytes;
    const delayReply = (method, id) => {
      const requested = Promise.withResolvers();
      hold = { method, id, reached: requested.resolve };
      return Promise.race([requested.promise, page.waitForTimeout(8000).then(() => {
        throw new Error(method + ' never reached the delayed reply barrier for #' + id);
      })]);
    };
    const holdInspection = async id => {
      await Promise.all([delayReply('inspect_proposal_operation', id), start(id)]);
      assert.ok(pending);
    };
    async function assertCase(state, id, draft, report) {
      assert.match(await heading.innerText(), new RegExp('#' + id + '.*' + state + '.*Registry 67096'));
      assert.equal(await summary.inputValue(), draft);
      assert.equal(await maps.count(), 3);
      assert.equal(await review.locator(':scope > div').innerText(), report);
      assert.equal(await heading.evaluate(el => el.ownerDocument.activeElement === el), true);
    }
    await button('Subnet operations review').click();
    await holdInspection('145487');
    assert.equal(await inspect.isDisabled(), true);
    await input.press('Enter');
    assert.equal(calls.length, 1);
    await recorded('145487');
    if (legacyZip) {
      const bytes = await readFile(legacyZip);
      const manifest = unzip(legacyZip, 'manifest.json');
      const { caseSha256 } = JSON.parse(manifest);
      const revision = digest(manifest);
      await heading.evaluate((el, record) => new Promise((resolve, reject) => {
        const open = el.ownerDocument.defaultView.indexedDB.open('ic-widgets-review-cases-v1', 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('rows', 'readwrite');
          const store = tx.objectStore('rows');
          const row = store.get('subnet-operation/' + record.caseSha256);
          row.onsuccess = () => {
            if (!row.result) { reject(new Error('The production case identity changed')); tx.abort(); return; }
            store.put({ key: 'subnet-operation-package/' + record.caseSha256 + '/' + record.revision,
              revision: record.revision, zip: new Blob([new Uint8Array(record.bytes)], { type: 'application/zip' }),
              bytes: record.bytes.length });
          };
          tx.oncomplete = () => { open.result.close(); resolve(); };
          tx.onabort = () => reject(tx.error);
        };
      }), { caseSha256, revision, bytes: Array.from(bytes) });
    }
    const attribution = review.getByLabel('Attribution setting');
    const footer = review.getByLabel('Footer setting');
    assert.equal(await attribution.inputValue(), 'default');
    await attribution.selectOption('custom');
    await review.getByLabel('Reviewer attribution', { exact: true }).fill('Local test attribution');
    await footer.selectOption('custom');
    await review.getByLabel('Footer Markdown', { exact: true }).fill('Optional local footer');
    await summary.fill('Recorded Pending summary ' + profile);
    await button('Prepare and retain ZIP').click();
    try {
      await button(/Download prepared ZIP/).first().waitFor({ timeout: publicationTimeout });
    } catch (error) {
      throw new Error('Recorded Merge ZIP did not become available. ' + (await review.locator('.status').allTextContents()).join(' '),
        { cause: error });
    }
    const firstPackage = await packageBytes();
    const firstPath = output + '/' + profile + '-prepared.zip';
    await writeFile(firstPath, firstPackage);
    const manifest = JSON.parse(unzip(firstPath, 'manifest.json'));
    assert.equal(manifest.registry, '67096');
    assert.equal(manifest.caseSha256, digest(unzip(firstPath, 'evidence.json')));
    assert.match(await review.getByRole('heading', { name: /Projected hosting committee/ }).innerText(), /pae4o/);
    await review.getByText('Registered input roster maps', { exact: true }).click();
    assert.deepEqual(Object.keys(manifest.rosters).sort(), ['destination', 'result', 'source']);
    const rosterRoles = [
      ['result', fixture.destination, 'Download projected hosting committee PNG'],
      ['source', fixture.source, 'Download source subnet registered roster PNG'],
      ['destination', fixture.destination, 'Download destination subnet registered roster PNG'],
    ];
    for (const [role, subnet, downloadLabel] of rosterRoles) {
      const { name, bytes } = await download(downloadLabel);
      const { members } = fixture.subnets.find(row => row.id === subnet);
      assert.equal(manifest.rosters[role].subnet, subnet);
      assert.equal(manifest.rosters[role].members, 13);
      assert.equal(manifest.rosters[role].rosterSha256, digest(JSON.stringify(members)));
      assert.equal(manifest.rosters[role].image, name);
      assert.equal(manifest.files[name], digest(bytes));
      assert.deepEqual(bytes, unzip(firstPath, name));
    }
    assert.equal(manifest.rosters.result.basis, 'projected hosting from observed destination roster');
    assert.equal(manifest.rosters.destination.basis, 'observed registered roster');
    assert.notEqual(manifest.rosters.result.image, manifest.rosters.destination.image);
    await button('Copy review Markdown').click();
    await review.locator('.status').filter({ hasText: /^Review Markdown (copied|selected for manual copying)/ }).waitFor();
    if (profile === 'inspector') {
      const generated = review.getByLabel('Generated Markdown');
      await generated.waitFor();
      assert.equal(await generated.inputValue(), unzip(firstPath, 'review.md').toString());
      assert.equal(await generated.evaluate(input => input.selectionEnd - input.selectionStart), (await generated.inputValue()).length);
    }
    assert.match(unzip(firstPath, 'review.md').toString(), /Pending[\s\S]*Local test attribution|Local test attribution[\s\S]*Pending/);
    assert.match(unzip(firstPath, 'review.md').toString(), /Optional local footer/);
    if (legacyZip) assert.deepEqual(await packageBytes(/Download earlier ZIP/), await readFile(legacyZip));
    const report = await review.locator(':scope > div').innerText();
    assert.match(report, /11 distinct source ranges/);
    assert.match(report, /10 observed source ranges overlap 10 migration entries/);
    assert.match(report, /Both Registry subnet records and their node rosters remain in place/);
    await heading.evaluate(el => el.focus());
    await release();
    await assertCase('Recorded', '145487', 'Recorded Pending summary ' + profile, report);
    assert.equal(await status.innerText(), 'Recorded case opened.');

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
    await attribution.selectOption('omit');
    await footer.selectOption('omit');
    await summary.fill('');
    await button('Prepare and retain ZIP').click();
    await waitForPreparation();
    const revision = await packageBytes();
    assert.notEqual(digest(revision), digest(firstPackage));
    const finalPath = output + '/' + profile + '-current.zip';
    await writeFile(finalPath, revision);
    assert.doesNotMatch(unzip(finalPath, 'review.md').toString(), /Local test attribution|Optional local footer/);
    assert.deepEqual(await packageBytes(/Download earlier ZIP/), firstPackage);
    await openSaved('145487');
    assert.deepEqual(await packageBytes(), revision);
    await heading.scrollIntoViewIfNeeded();
    await page.screenshot({ path: output + '/' + profile + '-recorded-merge.png' });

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
    const intake = (id, fn, payload) => {
      const body = inspection(id, 'instruction');
      body.Ok.registry_version = [];
      Object.assign(body.Ok.outcome.Ok, { kind: { Unsupported: null }, function: [fn], lifecycle: 4,
        lifecycle_bracket: false, final_proposal: [], migration_overlap: [], payload_hash: payload });
      return body;
    };
    const unitHash = [Buffer.from(digest(IDL.encode([IDL.Null], [null])), 'hex')];
    for (const [id, fn, verb] of [['145099', 53, 'pause'], ['145703', 54, 'resume']]) {
      const before = calls.length;
      reply = intake(id, fn, unitHash);
      await start(id);
      await heading.getByText('#' + id, { exact: true }).waitFor();
      assert.match(await heading.innerText(), /Canister migration intake.*Instruction only/);
      assert.match(await review.innerText(), new RegExp(`Executed[\\s\\S]*${verb} intake[\\s\\S]*require separate evidence`));
      assert.equal(await maps.count(), 0);
      assert.deepEqual(calls.slice(before), [['inspect_proposal_operation', id]]);
    }
    await heading.scrollIntoViewIfNeeded();
    await page.screenshot({ path: output + '/' + profile + '-migration-intake.png' });
    await button('Prepare and retain ZIP').click();
    await waitForPreparation();
    const intakeZip = output + '/' + profile + '-migration-intake.zip';
    const intakeBytes = await packageBytes();
    await writeFile(intakeZip, intakeBytes);
    const intakeReview = unzip(intakeZip, 'review.md').toString();
    assert.match(intakeReview, /Pending[\s\S]*resume intake/);
    assert.doesNotMatch(intakeReview, /TLDR/i);
    assert.equal(JSON.parse(unzip(intakeZip, 'manifest.json')).registry, '');
    const library = frame.locator('details.saved-reviews');
    if (!(await library.evaluate(el => el.open))) await library.locator(':scope > summary').click();
    await library.getByRole('button', { name: 'Open subnet operation #145703', exact: true }).click();
    assert.match(await heading.innerText(), /Canister migration intake.*Saved/);
    assert.deepEqual(await packageBytes(), intakeBytes);
    await returnLive();
    for (const [id, payload] of [['145704', []], ['145705', [Buffer.alloc(32)]]]) {
      reply = intake(id, 54, payload);
      await start(id);
      await heading.getByText('#' + id, { exact: true }).waitFor();
      await review.getByText(/observed payload could not be verified/).first().waitFor();
      assert.doesNotMatch(await review.innerText(), /asks the migration canister to resume/);
    }
    const rolloutVersion = '9d7a33f0c51d4e5a6d2cc6832e20944fd85abc24';
    const rolloutNode = principal('hqakm-buvkm-5onrb-4ja5j-pne2h-mnlgv-ei4sf-nqn7l-3ir4g-z6xq5-zqe');
    const rolloutTypes = {
      payload: IDL.Record({ node_ids: IDL.Vec(IDL.Principal), version: IDL.Text }),
      observation: IDL.Opt(IDL.Record({
        id: IDL.Opt(IDL.Record({ id: IDL.Nat64 })),
        status: IDL.Int32,
        topic: IDL.Int32,
        reward_status: IDL.Int32,
        deadline_timestamp_seconds: IDL.Opt(IDL.Nat64),
        proposal: IDL.Opt(IDL.Record({
          title: IDL.Opt(IDL.Text), summary: IDL.Text,
          action: IDL.Opt(IDL.Variant({ Motion: IDL.Record({ motion_text: IDL.Text }),
            ExecuteNnsFunction: IDL.Record({ nns_function: IDL.Int32, payload: IDL.Vec(IDL.Nat8) }) })),
        })),
      })),
    };
    const rollout = (id, nodes, { observedId = id, rewardStatus = 1, invalidPayload = false, invalidHash = false } = {}) => {
      const payload = id === '145747'
        ? Buffer.from('4449444c026c0298cec7e70771bbf8fded0f016d680100283964376133336630633531643465356136643263633638333265323039343466643835616263323401011d95533ae6c43c483a97b49a3b1ab35488e48ad837ebda23c367d7877302', 'hex')
        : Buffer.from(invalidPayload ? [0] : IDL.encode([rolloutTypes.payload], [{ node_ids: nodes, version: rolloutVersion }]));
      if (id === '145747') assert.equal(digest(payload), '400f7b508ff06b7110e7457e0e59d33f3935ee34cd2616fc863bb489d740f8b1');
      const body = intake(id, 47, [invalidHash ? Buffer.alloc(32) : Buffer.from(digest(payload), 'hex')]);
      const bytes = Buffer.from(IDL.encode([rolloutTypes.observation], [[{
        id: [{ id: BigInt(observedId) }], status: 4, topic: 17, reward_status: rewardStatus, deadline_timestamp_seconds: [1797774541n],
        proposal: [{ title: ['Controlled version rollout'], summary: '', action: [{ ExecuteNnsFunction: { nns_function: 47, payload } }] }],
      }]]));
      body.Ok.outcome.Ok.initial.bytes = bytes;
      body.Ok.receipts[0].observed_at = BigInt(Date.parse('2026-12-17T14:56:25Z')) * 1000000n;
      body.Ok.receipts[0].reply_bytes = BigInt(bytes.length);
      body.Ok.receipts[0].reply_hash = [Buffer.from(digest(bytes), 'hex')];
      return body;
    };
    const beforeRollout = calls.length;
    reply = rollout('145747', [rolloutNode]);
    await start('145747');
    await heading.getByText('#145747', { exact: true }).waitFor();
    assert.match(await heading.innerText(), /API Boundary version rollout.*Instruction only/);
    assert.match(await review.innerText(), /Executed[\s\S]*1 existing API Boundary Node/);
    assert.match(await review.innerText(), /Accepting votes[\s\S]*2026-12-20 13:49:01 UTC/);
    assert.match(await review.innerText(), /has no Registry observations/);
    await review.locator('p').filter({ hasText: 'Target node ' }).getByRole('link', { name: rolloutNode.toText(), exact: true }).waitFor();
    assert.equal(await maps.count(), 0);
    assert.deepEqual(calls.slice(beforeRollout), [['inspect_proposal_operation', '145747']]);
    const versionFinding = review.locator('p').filter({ hasText: /^The instruction sets the registered GuestOS version/ });
    assert.equal(await versionFinding.evaluateAll(rows => rows.length === 2 && rows.every(el => el.scrollWidth <= el.clientWidth)), true);
    await heading.evaluate(el => el.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: output + '/' + profile + '-boundary-rollout.png' });
    await button('Prepare and retain ZIP').click();
    await waitForPreparation();
    const rolloutZip = output + '/' + profile + '-boundary-rollout.zip';
    const rolloutBytes = await packageBytes();
    await writeFile(rolloutZip, rolloutBytes);
    const rolloutReview = unzip(rolloutZip, 'review.md').toString();
    assert.match(rolloutReview, /Pending[\s\S]*Accepting votes/);
    assert.ok(rolloutReview.includes(rolloutVersion));
    assert.ok(rolloutReview.includes(rolloutNode.toText()));
    assert.doesNotMatch(rolloutReview, /TLDR/i);
    if (!(await library.evaluate(el => el.open))) await library.locator(':scope > summary').click();
    await library.getByRole('button', { name: 'Open subnet operation #145747', exact: true }).click();
    assert.match(await heading.innerText(), /API Boundary version rollout.*Saved/);
    assert.deepEqual(await packageBytes(), rolloutBytes);
    await returnLive();
    reply = rollout('145748', [rolloutNode, src], { rewardStatus: 2 });
    await start('145748');
    await heading.getByText('#145748', { exact: true }).waitFor();
    assert.match(await review.innerText(), /2 existing API Boundary Nodes[\s\S]*Voting closed/);
    const targetNodes = review.locator('details').filter({ has: frame.locator('summary', { hasText: /^Target nodes$/ }) });
    await targetNodes.locator('summary').click();
    await targetNodes.getByRole('link', { name: src.toText(), exact: true }).waitFor();
    for (const [id, replyFor] of [
      ['145749', id => rollout(id, [rolloutNode], { observedId: '145747' })],
      ['145750', id => rollout(id, [rolloutNode], { invalidPayload: true })],
      ['145751', id => rollout(id, [rolloutNode], { invalidHash: true })],
      ['145752', id => intake(id, 47, [])],
    ]) {
      reply = replyFor(id);
      await start(id);
      await heading.getByText('#' + id, { exact: true }).waitFor();
      await review.getByText(/available executable could not verify/).first().waitFor();
      assert.doesNotMatch(await review.innerText(), /sets the registered GuestOS version/);
    }
    mode = 'topology';
    await start('145487');
    await heading.getByText('#145487', { exact: true }).waitFor();
    const comparison = review.getByText('Registered topology comparison', { exact: true });
    const beforeDisclosure = calls.length;
    await comparison.click();
    const providers = review.locator('.topology-dimension').filter({ has: frame.getByRole('heading', { name: 'Providers', exact: true }) });
    assert.match(await providers.innerText(), /Largest share\s+≥53\.8% \/ 30\.8%/);
    assert.match(await providers.innerText(), /Groups over one third\s+2 · Source before unavailable/);
    assert.equal(await review.locator('.topology-dimension').count(), 1);
    await review.getByText(/Registered distributions unavailable for .*countries/).waitFor();
    assert.equal(await providers.evaluate(element => element.scrollWidth <= element.clientWidth), true);
    assert.equal(calls.length, beforeDisclosure);
    await providers.scrollIntoViewIfNeeded();
    await page.screenshot({ path: output + '/' + profile + '-merge-topology.png' });
    reply = creation('900001', 5);
    await start('900001');
    await heading.getByText('#900001', { exact: true }).waitFor();
    await review.getByText(/proposes a Cloud Engine subnet with 13 nodes/).first().waitFor();
    assert.match(await review.innerText(), /2 of 129 listed consensus subnets/);
    assert.match(await review.innerText(), /API Boundary role was observed for 1/);
    assert.match(await review.innerText(), /Unchecked consensus memberships prevent a complete unassigned finding/);
    await review.getByText('Proposed roster topology', { exact: true }).click();
    assert.equal(await review.locator('.topology-dimension').getByText('Groups over one third').count(), 0);
    await review.getByText('Proposed roster topology', { exact: true }).evaluate(el => el.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: output + '/' + profile + '-creation-topology.png' });
    const mapCalls = calls.length;
    const map = review.getByText('Proposed roster map', { exact: true });
    await map.click();
    await review.getByText('13 proposed nodes · 2/13 located', { exact: true }).waitFor();
    await map.evaluate(el => el.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: output + '/' + profile + '-creation-map.png' });
    const png = await download('Download proposed roster map PNG');
    await button('Prepare and retain ZIP').click();
    await waitForPreparation();
    const creationPath = output + '/' + profile + '-creation.zip';
    await writeFile(creationPath, await packageBytes());
    const createdReview = unzip(creationPath, 'review.md').toString();
    assert.match(createdReview, /proposes a Cloud Engine subnet with 13 nodes/);
    assert.match(createdReview, /These are proposed nodes/);
    assert.doesNotMatch(createdReview, /Groups over one third/);
    const creationManifest = JSON.parse(unzip(creationPath, 'manifest.json'));
    const creationMap = creationManifest.rosters.creation;
    assert.equal(creationMap.subnet, undefined);
    assert.equal(creationMap.basis, 'proposed roster from the executable');
    assert.equal(creationMap.members, 13);
    assert.equal(creationMap.located, 2);
    assert.equal(creationMap.rosterSha256, digest(JSON.stringify(fixture.subnets[0].members)));
    assert.equal(creationMap.image, png.name);
    assert.equal(creationManifest.files[png.name], digest(png.bytes));
    assert.deepEqual(unzip(creationPath, png.name), png.bytes);
    assert.match(createdReview, /13 proposed nodes · 2\/13 located/);
    assert.equal(calls.length, mapCalls);
    reply = creation('900002', 1, false);
    await start('900002');
    await heading.getByText('#900002', { exact: true }).waitFor();
    await review.getByText(/No bracketed Registry evidence establishes/).first().waitFor();
    assert.equal(await review.getByText('Proposed roster topology', { exact: true }).count(), 0);
    assert.equal(await review.getByText('Proposed roster map', { exact: true }).count(), 0);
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
    const interpreted = inspection('145487');
    interpreted.Ok.outcome.Ok.operation = [];
    interpreted.Ok.outcome.Ok.issues = ['Executable instruction could not be decoded.'];
    for (const failure of [504, { Err: 'another on-demand request is running' }, live({ Err: { PublicBudget: null } }), interpreted]) {
      reply = failure;
      await start('145487');
      await frame.getByText(/Inspection failed/).waitFor();
      assert.equal(await inspect.isEnabled(), true);
    }
    assert.equal(calls.filter(([method]) => method === 'begin_membership_review').length, 0);
    if (profile === 'inspector') {
      await page.reload();
      await page.waitForFunction(() => typeof window.configure === 'function');
      const configure = id => page.evaluate(id => window.configure({ subject: { kind: 'ready',
        profile: { id: 'urn:ic-widgets:inspection-subject', major: 1 }, value: { kind: 'proposals', proposalIds: [id] },
      } }), id);
      const unsupported = id => live({ Err: { InvalidEvidence: { UnsupportedAction:
        { id: BigInt(id), function: [7], observation: 1n } } } });
      mode = 'config';
      membershipFailure = unsupported('145483');
      await Promise.all([delayReply('begin_membership_review', '145483'), configure('145483')]);
      assert.match(await frame.locator('#report-status').innerText(), /Identifying proposal/);
      const specialist = delayReply('inspect_proposal_operation', '145483');
      const firstReply = pending;
      pending = undefined;
      firstReply();
      await specialist;
      await openSaved('145487');
      await configure('145484');
      await release();
      assert.match(await heading.innerText(), /#145487.*Saved.*Registry 67096/);
      assert.equal(await heading.evaluate(el => el.ownerDocument.activeElement === el), true);
      membershipFailure = unsupported('145484');
      await returnLive();
      await heading.getByText('#145484', { exact: true }).waitFor();
      assert.match(await heading.innerText(), /Subnet configuration.*Live/);
    }
    await page.screenshot({ path: output + '/' + profile + '.png' });
    assert.deepEqual(errors, []);
    assert.deepEqual(outside, []);
    await context.close();
    console.log(profile + ' ' + width + 'px · version rollout, migration intake, delayed selection and retained ZIP verified');
  }
} finally {
  await browser.close();
}
