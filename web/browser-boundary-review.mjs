// Test the certified API Boundary composition with synthetic source evidence.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { request } from 'node:http';
import { Actor, Cbor, HttpAgent } from '@icp-sdk/core/agent';
import { IDL } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';
import { verifyRequestResponsePair } from '@dfinity/response-verification';
import { localCanisters } from './verify-embedded-frontend.mjs';
import { idlFactory } from './src/reviewer.did.js';

const [project, output, scope] = process.argv.slice(2);
if (!project || !output) throw new Error('Usage: node web/browser-boundary-review.mjs <disposable project> <output>');
const directory = resolve(output);
await mkdir(directory, { recursive: true });
const aliases = ['nx_host', 'nx_activity', 'nx_inspector', 'nx_map'];
const [host, ...widgets] = await Promise.all(aliases.map(alias => localCanisters(resolve(project), alias)));
const local = 'http://127.0.0.1:' + host.port;
const root = Cbor.decode(new Uint8Array(await (await fetch(local + '/api/v2/status')).arrayBuffer())).root_key;
const transport = new Set(['access-control-allow-origin', 'access-control-expose-headers', 'connection', 'date',
  'keep-alive', 'set-cookie', 'transfer-encoding', 'vary', 'x-ic-canister-id', 'x-request-id']);
const allowed = new Set(), certified = [];

async function verify(canister, path) {
  const origin = new URL(canister.origin);
  const reply = await new Promise((resolve, reject) => {
    const req = request(local + path, { headers: { host: origin.host, 'accept-encoding': 'identity' } }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => resolve({
        status_code: response.statusCode, body: Buffer.concat(chunks),
        headers: response.rawHeaders.filter((_, index) => index % 2 === 0)
          .map((name, index) => [name.toLowerCase(), response.rawHeaders[2 * index + 1]])
          .filter(([name]) => !transport.has(name)),
      }));
    });
    req.setTimeout(60_000, () => req.destroy(new Error('Gateway response timed out for ' + origin.origin + path)));
    req.on('error', reject);
    req.end();
  });
  let proof;
  try {
    proof = verifyRequestResponsePair({ method: 'GET', url: path, headers: [], body: [], certificate_version: [2] },
      reply, Principal.fromText(canister.frontend).toUint8Array(), BigInt(Date.now()) * 1_000_000n,
      300_000_000_000n, root, 2);
  } catch (error) {
    throw new Error(origin.origin + path + ' returned ' + reply.status_code + '. Certificate verification '
      + error.code + ' ' + error.message + '. Headers: ' + reply.headers.map(([key]) => key).join(', '));
  }
  assert.equal(proof.verificationVersion, 2);
  assert.equal(proof.response.statusCode, 200);
  assert.deepEqual(Buffer.from(proof.response.body), reply.body);
  allowed.add(origin.origin + path);
  const csp = new Map(reply.headers).get('content-security-policy');
  certified.push({ url: origin.origin + path, status: proof.response.statusCode, csp });
  return reply.body.toString();
}

for (const path of ['/', '/app.js', '/styles.css', '/bridge.js', '/composition.js', '/storage.js', '/presentation.js', '/catalogue.json']) {
  await verify(host, path);
}
for (const widget of widgets) {
  const html = await verify(widget, '/embed');
  assert.ok(certified.at(-1).csp.endsWith('frame-ancestors ' + host.origin));
  const assets = [...html.matchAll(/(?:src|href)="\.\/((?:app|styles)\.[a-f0-9]{64}\.[a-z]+)"/g)];
  assert.equal(assets.length, 2);
  for (const [, name] of assets) await verify(widget, '/' + name);
}

if (scope !== 'source-only') {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
  const timings = {};
  const calls = [];
  const blocked = [];
  const errors = [];
  let copied, recovered;
  try {
    const page = await browser.newPage({ viewport: { width: 1348, height: 926 }, serviceWorkers: 'block', acceptDownloads: true });
    page.setDefaultTimeout(45_000);
    page.on('pageerror', error => errors.push(error.message));
    const origins = new Set(widgets.map(widget => widget.origin));
    let rejectBoundary = false;
    await page.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (allowed.has(req.url()) && req.method() === 'GET') return route.continue();
      const protocol = /^\/api\/v[234]\/canister\/([-a-z0-9]+)\/(call|query|read_state)$/.exec(url.pathname);
      if (origins.has(url.origin) && ((protocol?.[1] === host.reviewer && req.method() === 'POST')
          || (url.pathname === '/api/v2/status' && req.method() === 'GET'))) {
        if (protocol?.[2] === 'call' || protocol?.[2] === 'query') {
          const method = Cbor.decode(new Uint8Array(req.postDataBuffer())).content.method_name;
          if (rejectBoundary && method === 'api_boundary_review') {
            return route.fulfill({ status: 403, body: 'Injected review transport failure' });
          }
          calls.push({ transport: protocol[2], method });
        }
        return route.continue();
      }
      if (url.pathname === '/favicon.ico' && origins.has(url.origin) || url.origin === host.origin && url.pathname === '/favicon.ico') {
        return route.fulfill({ status: 404 });
      }
      blocked.push(req.url());
      return route.abort();
    });
    const start = () => performance.now();
    const elapsed = at => Math.round(performance.now() - at);
    let at = start();
    await page.goto(host.origin);
    const widget = title => page.frameLocator('iframe[title="' + title + '"]');
    const activity = widget('API Boundary Activity');
    const inspector = widget('API Boundary Membership');
    const map = widget('IC Node Map');
    const live = inspector.locator('.boundary-review');
    const generate = live.getByRole('button', { name: 'Generate review', exact: true });
    const openProposal = id => activity.getByRole('button', { name: new RegExp('#' + id) }).click();
    const screenshot = file => page.screenshot({ path: resolve(directory, file + '.png') });
    await activity.getByText('2 Boundary membership proposals', { exact: true }).waitFor();
    timings.activity = elapsed(at);
    await screenshot('desktop-activity');
    at = start();
    await activity.getByRole('button', { name: 'Inspect registered Boundary pool' }).click();
    await inspector.getByText('Registered role roster checked', { exact: false }).waitFor();
    timings.pool = elapsed(at);
    await map.getByText(/Current registered pool/).first().waitFor();
    at = start();
    await openProposal('990430');
    await inspector.getByText('Selected proposals verified after calculation', { exact: false }).waitFor();
    timings.first = elapsed(at);
    await map.getByText(/After proposal #990430/).first().waitFor();
    await screenshot('desktop-review');
    await page.getByRole('button', { name: 'IC Node Map', exact: true }).click();
    await screenshot('desktop-map');
    await page.getByRole('button', { name: 'API Boundary Membership', exact: true }).click();
    await generate.click();
    const summary = live.getByRole('textbox', { name: 'Reviewer summary' });
    const wording = 'Verify the registered Boundary role and domain before executing this fixture.';
    await summary.fill(wording);
    await inspector.getByRole('textbox', { name: 'Reviewer vote' }).fill('Abstain in rehearsal');
    await inspector.getByRole('textbox', { name: 'Reviewer attribution' }).fill('Rehearsal reviewer');
    const source = inspector.locator('textarea[aria-label="Generated Markdown"]');
    await inspector.getByRole('button', { name: 'Copy Markdown' }).click();
    const success = inspector.getByText('Review Markdown copied.');
    const fallback = inspector.getByText('Select and copy the generated Markdown from the field.');
    await success.or(fallback).waitFor();
    let markdown;
    if (await success.count()) {
      await page.context().grantPermissions(['clipboard-read'], { origin: host.origin });
      markdown = await page.evaluate(() => navigator.clipboard.readText());
      copied = 'Clipboard read back';
    } else {
      markdown = await source.evaluate(field => field.value.slice(field.selectionStart, field.selectionEnd));
      copied = 'Manual copy selection matched';
    }
    assert.match(markdown, /Verify the registered Boundary role/);
    assert.match(markdown, /<ins>Add<\/ins>/);
    assert.doesNotMatch(markdown, /additional faults tolerable|## Evidence scope|## Proposer’s stated purpose/);
    assert.equal(markdown, await source.inputValue());
    await screenshot('desktop-publication');
    const save = async (button, name) => {
      const download = page.waitForEvent('download');
      await inspector.getByRole('button', { name, exact: true }).click();
      const path = resolve(directory, button);
      await (await download).saveAs(path);
      return path;
    };
    const archive = await save('boundary-review.zip', 'Download review package');
    assert.equal(markdown, execFileSync('unzip', ['-p', archive, 'review.md'], { encoding: 'utf8' }));
    assert.equal(execFileSync('unzip', ['-p', archive, 'map.png']).subarray(1, 4).toString(), 'PNG');
    await writeFile(resolve(directory, 'boundary-review.md'), markdown);
    const technical = await save('boundary-evidence.md', 'Technical evidence');
    assert.match(await readFile(technical, 'utf8'), /Governance|Registry/);
    at = start();
    await activity.getByRole('button', { name: 'Next proposal' }).click();
    await inspector.getByRole('heading', { name: 'After proposal #990440', exact: true }).waitFor();
    timings.next = elapsed(at);
    at = start();
    await activity.getByRole('button', { name: 'Previous proposal' }).click();
    await inspector.getByRole('heading', { name: 'After proposal #990430', exact: true }).waitFor();
    await generate.click();
    assert.equal(await summary.inputValue(), wording);
    timings.revisit = elapsed(at);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'API Boundary Activity', exact: true }).click();
    await activity.getByText('2 Boundary membership proposals', { exact: true }).waitFor();
    await screenshot('mobile-activity');
    await page.getByRole('button', { name: 'API Boundary Membership', exact: true }).click();
    await generate.scrollIntoViewIfNeeded();
    await screenshot('mobile-review');
    await page.getByRole('button', { name: 'IC Node Map', exact: true }).click();
    await screenshot('mobile-map');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 1348, height: 926 });
    await openProposal('990440');
    await inspector.getByRole('heading', { name: 'After proposal #990440', exact: true }).waitFor();
    await activity.getByLabel('Combine with').selectOption('990431');
    const order = inspector.getByLabel('Hypothetical order');
    const comparison = inspector.getByLabel('Comparison state');
    await order.waitFor();
    await comparison.selectOption('1');
    await inspector.getByRole('heading', { name: 'After proposal #990431', exact: true }).waitFor();
    await order.selectOption('1');
    await inspector.getByText(/already holds a Boundary role/).waitFor();
    await comparison.selectOption('1');
    await inspector.getByText(/earlier operation in this hypothetical order/).waitFor();
    if (process.env.NEXUS_BOUNDARY_RETAINED_CASE) {
      const library = inspector.locator('.review-library');
      await library.getByText('Capture queue and saved reviews', { exact: true }).click();
      await library.getByLabel('Import historical review case').setInputFiles(process.env.NEXUS_BOUNDARY_RETAINED_CASE);
      await library.getByRole('button', { name: 'Open historical review', exact: true }).click();
      await library.getByRole('heading', { name: /Imported historical case.*145096/ }).waitFor();
      await map.getByText(/Historical API Boundary pool.*145096.*66,565/).waitFor();
      await openProposal('990430');
      await map.getByText(/Historical API Boundary pool.*145096.*66,565/).waitFor();
      await inspector.getByRole('button', { name: 'Return to live Boundary review' }).click();
      await map.getByText(/API Boundary pool.*990430.*70,000/).waitFor();
      await openProposal('990440');
      await inspector.getByRole('heading', { name: 'After proposal #990440', exact: true }).waitFor();
    }
    rejectBoundary = true;
    await openProposal('990430');
    const retry = inspector.getByRole('button', { name: 'Retry Boundary evidence' });
    await retry.waitFor();
    assert.equal(await generate.count(), 0);
    assert.equal(await live.getByRole('button', { name: 'Download review package', exact: true }).count(), 0);
    rejectBoundary = false;
    await retry.click();
    await generate.click();
    assert.equal(await summary.inputValue(), wording);
    recovered = true;
    assert.deepEqual(blocked, []);
    assert.deepEqual(errors, []);
  } catch (error) {
    const page = browser.contexts()[0]?.pages()[0];
    if (page) {
      await writeFile(resolve(directory, 'browser-failure.json'), JSON.stringify(await Promise.all(page.frames().map(async frame =>
        ({ url: frame.url(), text: await frame.locator('body').innerText({ timeout: 1000 }).catch(() => '') }))), null, 2));
      await page.screenshot({ path: resolve(directory, 'failure.png') }).catch(() => {});
    }
    throw error;
  } finally {
    await browser.close();
    await writeFile(resolve(directory, 'browser.json'), JSON.stringify({ certified, timings, calls, copied, recovered, blocked, errors }, null, 2));
  }

}
const agent = await HttpAgent.create({ host: local, shouldFetchRootKey: true, verifyQuerySignatures: false });
const actor = Actor.createActor(idlFactory, { agent, canisterId: host.reviewer });
const reply = id => actor.api_boundary_review(id.map(BigInt));
const mode = value => {
  const dfx = args => execFileSync('dfx', ['canister', 'call', '--network', 'local', ...args], {
    cwd: resolve(project), env: { ...process.env, DFX_IDENTITY: 'codex_local' }, encoding: 'utf8',
  });
  dfx(['--candid', 'fixture.did', 'fixture', 'load_boundary_fixture', '(' + value + ':nat8)']);
  dfx(['reviewer', 'reset_fixture_evidence_cache']);
};
mode(0);
const acquired = await actor.capture_boundary_baseline([990430n]);
const checkpoint = acquired.Ok?.outcome.Ok?.[0];
assert.ok(checkpoint, 'The pre-enrichment reference must be retained');
assert.equal(checkpoint.registry_version, 70000n);
assert.equal(acquired.Ok.usage.calls, 4);
mode(1);
const resumed = await actor.resume_boundary_review(checkpoint.id);
assert.equal(resumed.Ok?.outcome.Ok?.pool[0]?.registry_version, checkpoint.registry_version);
assert.ok(resumed.Ok.outcome.Ok.final_verification[0]?.Ok);
assert.ok(resumed.Ok.receipts.filter(row => row.method === 'get_api_boundary_node_ids')
  .every(row => row.reused?.[0] === true));
assert.equal(resumed.Ok.receipts.filter(row => row.method === 'get_api_boundary_node_ids').length, 1);
mode(5);
const changedPayload = await actor.resume_boundary_review(checkpoint.id);
assert.ok(changedPayload.Ok?.outcome.Ok?.final_verification[0]?.Err, 'Changed instruction must fail the final check');
assert.ok((await actor.resume_boundary_review(new Uint8Array(32))).Err);
await writeFile(resolve(directory, 'checkpoint.json'), JSON.stringify({
  pin: String(checkpoint.registry_version), physicalCheckpointCalls: acquired.Ok.usage.calls,
  physicalResumeCalls: resumed.Ok.usage.calls, reusedRoster: true, scopeVerified: true, changedPayloadRejected: true,
}, null, 2));
mode(0);
const results = [];
const service = idlFactory({ IDL }).fieldsAsObject();
const bundle = { version: 1, replies: {} };
async function capture(method, args, result) {
  const types = service[method];
  const key = createHash('sha256').update(Buffer.from(IDL.encode(types.argTypes, args))).digest('hex');
  const value = result ?? await actor[method](...args);
  (bundle.replies[method] ??= {})[key] = Buffer.from(IDL.encode(types.retTypes, [value])).toString('base64');
}
await capture('subnet_activity_cached', [[], []]);
await capture('subnet_activity', [[], []]);

for (const ids of [[], [990430], [990440], [990440, 990431]]) {
  const value = await reply(ids);
  assert.ok(value.Ok, JSON.stringify(value, (_, item) => typeof item === 'bigint' ? String(item) : item));
  results.push(value);
  await capture('api_boundary_review', [ids.map(BigInt)], value);
  if (ids.length === 1) await capture('observed_proposal_purpose', [BigInt(ids[0])]);
  const refs = value.Ok.outcome.Ok.proposals.flatMap(row => row.nodes.map(node =>
    [row.evidence.id, node, row.evidence.function === 43 ? { BoundaryAddition: null } : { BoundaryRemoval: null }]));
  if (refs.length) await capture('subnet_activity_cached', [ids.map(BigInt), [refs]]);
}
await writeFile(resolve(directory, 'boundary-capture.json'), JSON.stringify(bundle));
for (const modeId of [1, 2, 3, 4]) {
  mode(modeId);
  const failed = await reply([]);
  assert.ok(failed.Ok?.outcome.Err, 'Invalid roster mode ' + modeId + ' must fail closed');

}
for (const modeId of [5, 6, 7, 8, 9, 10, 11, 13]) {
  mode(modeId);
  const value = await reply([990430]);
  assert.ok(value.Ok, 'Controlled evidence mode ' + modeId + ' should explain the failure');
  const evidence = value.Ok.outcome.Ok;
  if (modeId === 8) assert.ok(evidence.final_verification[0]?.Err);
  else assert.ok(evidence.scenarios[0].steps[0].issues.length);
}
mode(12);
const duplicateRemoval = await reply([990440]);
assert.deepEqual(duplicateRemoval.Ok.outcome.Ok.scenarios[0].steps[0].issues, []);
assert.equal(results[3].Ok.outcome.Ok.scenarios[0].steps[1].issues.length, 0);
assert.ok(results[3].Ok.outcome.Ok.scenarios[1].steps[0].issues.some(issue => 'AlreadyBoundary' in issue));
await writeFile(resolve(directory, 'source-tests.json'), JSON.stringify(results, (_, item) =>
  typeof item === 'bigint' ? String(item) : item, 2));
