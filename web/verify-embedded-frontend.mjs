// Verify the actual loopback IC HTTP gateway responses using its replica trust root.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyRequestResponsePair } from '@dfinity/response-verification';
import { Cbor } from '@icp-sdk/core/agent';
import { Principal } from '@icp-sdk/core/principal';

export async function localCanisters(project, alias = 'frontend', reviewerAlias = 'reviewer') {
  const config = JSON.parse(await readFile(resolve(project, 'dfx.json'), 'utf8'));
  const port = config.networks?.local?.bind?.match(/^127\.0\.0\.1:(\d+)$/)?.[1];
  if (!port || config.networks.local.type !== 'ephemeral') {
    throw new Error('Use a disposable project with an ephemeral loopback IC gateway.');
  }
  const id = name => execFileSync('dfx', ['canister', 'id', '--network', 'local', name], {
    cwd: project, env: { ...process.env, DFX_IDENTITY: 'codex_local' }, encoding: 'utf8',
  }).trim();
  const frontend = id(alias);
  return { port, frontend, reviewer: id(reviewerAlias), origin: 'http://' + frontend + '.localhost:' + port };
}

// These headers are added by the local gateway or its HTTP server, outside the canister response.
const transportHeaders = new Set([
  'access-control-allow-origin', 'access-control-expose-headers', 'connection', 'date',
  'keep-alive', 'set-cookie', 'transfer-encoding', 'vary', 'x-ic-canister-id', 'x-request-id',
]);

function gatewayResponse({ port, origin }, method, path) {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1', port, path, method, headers: { host: new URL(origin).host, 'accept-encoding': 'identity' },
    }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        const fields = response.rawHeaders.filter((_, index) => index % 2 === 0)
          .map((name, index) => [name.toLowerCase(), response.rawHeaders[2 * index + 1]]);
        resolve({ code: response.statusCode, headers: fields, body: Buffer.concat(chunks) });
      });
    });
    req.setTimeout(60_000, () => req.destroy(new Error('IC HTTP gateway timed out for ' + method + ' ' + origin + path)));
    req.on('error', reject);
    req.end();
  });
}

export async function verifyPreparedOverviewGateway(canisters, host, time) {
  const { verify, observed, responses } = await verifiedGateway(canisters, { retain: true, time });
  const embed = await verify('GET', '/embed', 200);
  assert.match(embed.toString(), /<title>/);
  const page = await verify('GET', '/proposals', 200);
  assert.match(page.toString(), /<h1>NNS proposals<\/h1>/);
  assert.deepEqual(await verify('GET', '/proposals/', 200), page);
  assert.deepEqual(await verify('GET', '/prepared-overview.html', 200), page);
  await verify('HEAD', '/proposals', 200);
  const response = await gatewayResponse(canisters, 'GET', '/proposals');
  const csp = response.headers.find(([name]) => name === 'content-security-policy')?.[1];
  assert.ok(csp.endsWith('frame-ancestors ' + host));
  const paths = [...page.toString().matchAll(/(?:src|href)="(\/(?:app\.[a-f0-9]{64}\.js|styles\.[a-f0-9]{64}\.css))"/g)]
    .map(match => match[1]);
  const preloaded = [...page.toString().matchAll(/rel="modulepreload" href="(\/app\.[a-f0-9]{64}\.js)"/g)]
    .map(match => match[1]);
  assert.deepEqual(paths.filter(path => !preloaded.includes(path)).map(path => path.split('.').at(-1)).sort(), ['css', 'js']);
  const checked = new Set();
  const deferred = new Set();
  const imports = new Set();
  for (const path of paths) {
    if (checked.has(path)) continue;
    checked.add(path);
    const bytes = await verify('GET', path, 200);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), path.split('.')[1]);
    await verify('HEAD', path, 200);
    if (path.endsWith('.js')) {
      const source = bytes.toString();
      for (const [, name] of source.matchAll(/["']\.\/(app\.[a-f0-9]{64}\.js)["']/g)) {
        paths.push('/' + name);
        imports.add('/' + name);
      }
      for (const [, name] of source.matchAll(/import\(["']\.\/(app\.[a-f0-9]{64}\.js)["']\)/g)) {
        deferred.add('/' + name);
      }
    }
  }
  assert.ok(preloaded.every(path => imports.has(path) && !deferred.has(path)));
  await verify('GET', '/fixture.json', 404);
  return { observed, responses, deferred: [...deferred], preloaded };
}

export async function verifyPreparedHostGateway(canisters, widgetOrigin, time, { previous = false } = {}) {
  const { verify, observed, responses } = await verifiedGateway(canisters, { host: true, retain: true, time });
  for (const path of ['/', '/catalogue.json', '/styles.css', '/app.js', '/bridge.js',
    '/presentation.js', '/composition.js', '/storage.js']) {
    await verify('GET', path, 200);
  }
  const catalogue = JSON.parse(responses.get('/catalogue.json').body.toString());
  if (previous) {
    assert.ok(catalogue.dashboard.views.every(view => view.id !== 'proposal-overview'));
    assert.ok(catalogue.widgets.every(entry => entry.definition !== 'prepared-overview'));
    return { catalogue, observed, responses };
  }
  const first = catalogue.dashboard.views[0];
  assert.equal(first.id, 'proposal-overview');
  assert.deepEqual(first.bindings, []);
  assert.equal(first.widgets.length, 1);
  const entry = catalogue.widgets.find(widget => widget.definition === first.widgets[0].definition);
  assert.equal(entry.origin, widgetOrigin);
  assert.equal(entry.path, '/proposals');
  assert.equal(entry.downloads, true);
  return { catalogue, observed, responses };
}

export async function verifyPreparedOverviewRollback(inspector, host, time) {
  const widget = await verifiedGateway(inspector, { time });
  await widget.verify('GET', '/embed', 200);
  await widget.verify('GET', '/proposals', 404);
  const dashboard = await verifiedGateway(host, { host: true, time });
  await dashboard.verify('GET', '/', 200);
  const catalogue = JSON.parse((await dashboard.verify('GET', '/catalogue.json', 200)).toString());
  assert.ok(catalogue.dashboard.views.length);
  assert.ok(catalogue.dashboard.views.every(view => view.id !== 'proposal-overview'));
  assert.ok(catalogue.widgets.every(entry => entry.definition !== 'prepared-overview'));
  return { inspector: widget.observed, host: dashboard.observed };
}

export async function verifyPreparedTrackerGateway(canisters, hostOrigin, time, assetGraphPath) {
  const { verify, observed, responses } = await verifiedGateway(canisters, { tracker: true, retain: true, time });
  const graph = JSON.parse(await readFile(assetGraphPath, 'utf8')).production;
  assert.ok(graph['/memo-tracker']);
  for (const [path, asset] of Object.entries(graph)) {
    if (path === '/') continue;
    const body = await verify('GET', path, 200);
    assert.equal(createHash('sha256').update(body).digest('hex'), asset.sha256, path);
    assert.equal(body.length, asset.bytes, path);
  }
  const policy = responses.get('/memo-tracker').headers['content-security-policy'];
  assert.equal(policy.split(';').find(row => row.trim().startsWith('frame-ancestors '))?.trim(),
    'frame-ancestors ' + hostOrigin);
  assert.equal(observed.length, 9);
  const metrics = responses.get('/memo-tracker').body.toString().match(/href="(\/metrics\.css\?v=[\w-]+)"/)?.[1];
  assert.ok(metrics, 'The certified Tracker document must name its versioned metrics stylesheet.');
  assert.deepEqual(await verify('GET', metrics, 200), responses.get('/metrics.css').body);
  return { observed, responses };
}

async function verifiedGateway(canisters, { host = false, tracker = false, retain = false, time } = {}) {
  const principal = Principal.fromText(canisters.frontend).toUint8Array();
  const status = await fetch('http://127.0.0.1:' + canisters.port + '/api/v2/status');
  assert.ok(status.ok);
  const root = Cbor.decode(new Uint8Array(await status.arrayBuffer())).root_key;
  const observed = [];
  const responses = new Map();
  async function verify(method, path, expected) {
    const gateway = await gatewayResponse(canisters, method, path);
    assert.equal(gateway.code, expected, method + ' ' + path + ': ' + gateway.body.toString().slice(0, 180));
    const headers = gateway.headers.filter(([name]) => !transportHeaders.has(name));
    const lookup = name => headers.find(([key]) => key === name)?.[1];
    const proof = verifyRequestResponsePair(
      { method, url: path, headers: [], body: [], certificate_version: [2] },
      { status_code: gateway.code, headers, body: gateway.body },
      principal, time ?? BigInt(Date.now()) * 1_000_000n, 300_000_000_000n, root, 2,
    );
    assert.equal(proof.verificationVersion, 2);
    assert.equal(proof.response.statusCode, expected);
    assert.deepEqual(Buffer.from(proof.response.body), gateway.body);
    assert.equal(lookup('x-content-type-options'), 'nosniff');
    const testPage = expected === 200 && path.startsWith('/test-cases');
    const csp = lookup('content-security-policy');
    if (expected === 200 && (path === '/embed' || (host && path === '/') || path === '/proposals')) {
      assert.equal(new Map(proof.response.headers).get('content-security-policy'), csp);
    }
    if (!tracker) {
      assert.match(csp, testPage || host ? /connect-src 'self';/ : /connect-src 'self' https:\/\/icp-api\.io;/);
      assert.equal(lookup('cache-control'), !host && expected === 200 && /^\/(?:app|styles|replay)\.[a-f0-9]{64}\./.test(path)
        ? 'public, max-age=31536000, immutable' : 'public, no-cache, no-store');
    }
    if (method === 'HEAD') assert.equal(gateway.body.length, 0);
    observed.push({ method, path, status: expected, certification: proof.verificationVersion, bytes: gateway.body.length });
    if (retain && method === 'GET' && expected === 200) responses.set(path, { body: gateway.body, status: expected, headers: Object.fromEntries(headers) });
    return gateway.body;
  }

  return { verify, observed, responses };
}

export async function verifyWidgetRoute(canisters, host, path) {
  const { verify, observed, responses } = await verifiedGateway(canisters, { retain: true });
  await verify('GET', path, 200);
  const policy = responses.get(path).headers['content-security-policy'];
  assert.equal(policy.split(';').find(value => value.trim().startsWith('frame-ancestors '))?.trim(),
    'frame-ancestors ' + host);
  return { observed, policy };
}

export async function verifyEmbeddedGateway(project, alias, option) {
  const catalogue = typeof option === 'object' ? option : undefined;
  const canisters = await localCanisters(project, alias, typeof option === 'string' ? option : undefined);
  const { verify, observed } = await verifiedGateway(canisters);

  const html = await verify('GET', '/', 200);
  assert.deepEqual(await verify('GET', '/index.html', 200), html);
  const paths = [...html.toString().matchAll(/(?:src|href)="\.\/(app\.[a-f0-9]{64}\.js|styles\.[a-f0-9]{64}\.css)"/g)]
    .map(match => '/' + match[1]);
  assert.deepEqual(paths.map(path => path.split('.').at(-1)).sort(), ['css', 'js']);
  for (const path of paths) {
    const body = await verify('GET', path, 200);
    assert.equal(createHash('sha256').update(body).digest('hex'), path.split('.')[1]);
    const headers = await gatewayResponse(canisters, 'GET', path);
    const expectedMime = path.endsWith('.js') ? 'text/javascript' : 'text/css';
    assert.equal(headers.headers.find(([name]) => name === 'content-type')?.[1], expectedMime + '; charset=utf-8');
    if (path.endsWith('.js')) assert.doesNotMatch(body.toString(), /Replay scenario|ic-api\.internetcomputer\.org/);
    await verify('HEAD', path, 200);
  }
  await verify('HEAD', '/', 200);
  await verify('GET', '/app.js', 404);
  await verify('GET', '/.ic-assets.json5', 404);
  await verify('GET', '/unmatched/nested/path', 404);
  await verify('HEAD', '/unmatched/nested/path', 404);
  if (catalogue) {
    const tests = await verify('GET', '/test-cases', 200);
    for (const path of paths) assert.ok(tests.toString().includes('"' + path + '"'));
    for (const path of ['/test-cases/', ...catalogue.cases.map(row => '/test-cases/' + row.id)]) {
      assert.deepEqual(await verify('GET', path, 200), tests);
      await verify('HEAD', path, 200);
    }
    await verify('HEAD', '/test-cases', 200);
    await verify('GET', '/test-cases/not-a-recorded-case', 404);
    for (const [name, bytes] of Object.entries(catalogue.assets)) {
      const body = await verify('GET', '/' + name, 200);
      assert.equal(body.toString(), bytes);
      assert.equal(createHash('sha256').update(body).digest('hex'), name.split('.')[1]);
    }
  }
  const rawOrigin = 'http://' + canisters.frontend + '.raw.localhost:' + canisters.port;
  const rawRefusals = [];
  for (const [method, path] of [['GET', '/'], ['HEAD', '/'], ...paths.map(path => ['GET', path]), ...(catalogue ? [['GET', '/test-cases'], ['GET', '/test-cases/' + catalogue.cases[0].id]] : [])]) {
    const response = await gatewayResponse({ ...canisters, origin: rawOrigin }, method, path);
    assert.equal(response.code, 403, method + ' ' + rawOrigin + path);
    assert.equal(response.body.length, 0);
    assert.equal(response.headers.find(([name]) => name === 'cache-control')?.[1], 'public, no-cache, no-store');
    rawRefusals.push({ method, path, status: response.code });
  }
  // Some gateways also route a bare raw hostname with a canisterId parameter.
  const bareOrigin = 'http://raw.localhost:' + canisters.port;
  const barePath = '/?canisterId=' + canisters.frontend;
  const bare = await gatewayResponse({ ...canisters, origin: bareOrigin }, 'GET', barePath);
  if (bare.code === 403) {
    assert.equal(bare.body.length, 0);
  } else {
    // PocketIC routes this alias but still enforces verification on it.
    assert.equal(bare.code, 503, 'GET ' + bareOrigin + barePath);
    assert.match(bare.body.toString(), /<title>Response Verification Error - 503/);
  }
  rawRefusals.push({ method: 'GET', path: barePath, status: bare.code, origin: bareOrigin });
  return { ...canisters, paths, observed, rawOrigin, rawRefusals };
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [project, alias] = process.argv.slice(2);
  if (!project) throw new Error('Usage: node web/verify-embedded-frontend.mjs <local project> [frontend alias]');
  console.log(JSON.stringify(await verifyEmbeddedGateway(resolve(project), alias), null, 2));
}
