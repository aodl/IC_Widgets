import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { build } from 'esbuild';
import { IDL } from '@icp-sdk/core/candid';
import { checkPreparedNexus, checkPreparedNexusZoom, preparedNexusFixture, showCoverage } from './check-prepared-nexus.mjs';
import { waitForFixtureSession } from '../prototypes/proposal-overview/nexus-fixture.mjs';
import { preparedRead } from './prepared-spike-catalogue.mjs';

const [gateway, canisterId, key, family, earlierProof] = process.argv.slice(2);
const rootKey = Array.from(Buffer.from(key, 'hex'));
const { chromium, firefox } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const engine = process.env.PREPARED_BROWSER ?? 'chromium';
assert.ok(['chromium', 'firefox'].includes(engine), 'Set PREPARED_BROWSER to chromium or firefox.');
const spoken = family === 'nexus' && Boolean(process.env.PREPARED_NEXUS_SPEECH_LOG);
const zoom = family === 'nexus' && process.env.PREPARED_NEXUS_ZOOM === '1';
const facilitated = family === 'nexus-session';
const facilitatorSmoke = facilitated && process.env.PREPARED_NEXUS_SESSION_SMOKE === '1';
const usingFirefox = engine === 'firefox';
assert.ok(!usingFirefox || (!zoom && !spoken && process.env.PREPARED_NEXUS_A11Y !== '1'),
  'Browser zoom, Orca speech and the CDP accessibility fixture require Chromium.');
const browserOptions = {
  headless: !spoken && (!facilitated || facilitatorSmoke),
  ...(usingFirefox ? { executablePath: process.env.FIREFOX_EXECUTABLE } : {
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--no-sandbox', '--disable-background-networking', ...(spoken ? ['--force-renderer-accessibility'] : [])],
  }),
};
const zoomBrowser = zoom ? await startZoomBrowser(chromium, browserOptions) : undefined;
const browser = zoomBrowser?.context ?? await (usingFirefox ? firefox : chromium).launch(browserOptions);
try {
  const viewport = process.env.PREPARED_VISUAL_DESKTOP === '1' ? { width: 1280, height: 900 } : { width: 390, height: 850 };
  const page = zoomBrowser ? browser.pages()[0]
    : await browser.newPage({ viewport: facilitated && !facilitatorSmoke ? null : viewport });
  const wan = family === 'nexus' && process.env.PREPARED_NEXUS_NETWORK === 'wan';
  const cold = family === 'nexus' && process.env.PREPARED_NEXUS_COLD === '1';
  const split = process.env.PREPARED_NEXUS_SPLIT === '1';
  const preload = split && process.env.PREPARED_NEXUS_PRELOAD === '1';
  const bundle = await build({
    entryPoints: [new URL('./prepared-spike-fixture.mjs', import.meta.url).pathname],
    bundle: true, write: false, format: 'esm',
    ...((wan || cold || split) && { minify: true, target: 'es2022' }),
    ...(split && { splitting: true, outdir: 'prepared-fixture', entryNames: 'prepared', chunkNames: 'prepared-[hash]' }),
    ...(preload && { metafile: true }),
  });
  const scripts = new Map(bundle.outputFiles.map(file =>
    [split ? '/' + basename(file.path) : '/prepared.js', file.text]));
  const deliveredScripts = [];
  const nativeFirewall = family === 'firewall' && await build({
    entryPoints: [new URL('./src/firewall-widget.js', import.meta.url).pathname],
    bundle: true, write: false, format: 'esm',
    define: { LOCAL_REPLICA: 'true', REVIEWER_ID: JSON.stringify(canisterId), EMBED_WIDGET: '{}', FIXTURE_REPLAY: 'null' },
  });
  let html = await readFile(new URL('../prototypes/proposal-overview/prepared.html', import.meta.url), 'utf8');
  if (process.env.PREPARED_READING === '1') {
    html = (await readFile(new URL('./prepared-overview.html', import.meta.url), 'utf8'))
      .replace('./styles.css', '/widget.css').replace('</head>', '<link rel="stylesheet" href="/style.css"></head>')
      .replace('./app.js', '/prepared.js');
  }
  if (preload) {
    const entry = Object.entries(bundle.metafile.outputs).find(([path]) => basename(path) === 'prepared.js')?.[1];
    assert.ok(entry);
    const staticModules = entry.imports.filter(dependency => dependency.kind === 'import-statement');
    assert.equal(staticModules.length, 1);
    const links = staticModules.map(dependency =>
      `<link rel="modulepreload" href="/${basename(dependency.path)}">`).join('\n');
    html = html.replace('</head>', links + '\n</head>');
  }
  const css = await readFile(new URL('../prototypes/proposal-overview/style.css', import.meta.url));
  const widgetCss = (await Promise.all(['./styles.css', './reviewer-experience.css'].map(path =>
    readFile(new URL(path, import.meta.url), 'utf8')))).join('\n');
  const origin = 'http://127.0.0.1:8686';
  const nexus = family === 'nexus' || facilitated ? preparedNexusFixture(process.env.PREPARED_NEXUS_ROOT, origin) : undefined;
  const widgetDocuments = [];
  const queryPaths = [];
  const replica = { unavailable: false };
  const browserRoutes = facilitated ? page.context() : page;
  const routeFixture = async route => {
    const fulfill = async options => {
      if (wan) {
        const body = options.response ? await options.response.body()
          : options.json === undefined ? options.body ?? '' : JSON.stringify(options.json);
        // Model each response independently. The 5 Mbit/s rate is 625 bytes per ms.
        await delay(150 + Math.ceil(Buffer.byteLength(body) / 625));
      }
      return route.fulfill(options);
    };
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (nexus) {
      if (url.origin === nexus.origin) return nexus.serve(fulfill, path);
      if (url.origin !== origin) {
        nexus.foreign.push(url.origin);
        return route.abort();
      }
      if (path === '/embed') {
        widgetDocuments.push(path);
        return fulfill({ body: html, contentType: 'text/html', headers: { 'content-security-policy': nexus.widgetPolicy } });
      }
    }
    assert.equal(url.origin, origin);
    if (scripts.has(path)) {
      const body = scripts.get(path);
      deliveredScripts.push({ path, bytes: Buffer.byteLength(body) });
      return fulfill({ body, contentType: 'text/javascript' });
    }
    switch (path) {
      case '/': return fulfill({ body: html, contentType: 'text/html' });
      case '/style.css': return fulfill({ body: css, contentType: 'text/css' });
      case '/widget.css': return fulfill({ body: widgetCss, contentType: 'text/css' });
      case '/fixture.json': return fulfill({ json: { host: origin, canisterId, rootKey, widgetHost: nexus?.origin, preview: process.env.PREPARED_READING === '1',
        evictionReplay: family === 'membership-eviction' && !replica.unavailable } });
      case '/before-eviction.didbin': {
        assert.equal(family, 'membership-eviction');
        return fulfill({ body: await readFile(earlierProof), contentType: 'application/octet-stream' });
      }
      case '/firewall-native': {
        const page = await readFile(new URL('./firewall.html', import.meta.url), 'utf8');
        return fulfill({ body: page.replace('./app.js', '/firewall-native.js').replace('./styles.css', '/widget.css'), contentType: 'text/html' });
      }
      case '/firewall-native.js': return fulfill({ body: nativeFirewall.outputFiles[0].text, contentType: 'text/javascript' });
      default: {
        // A local development proxy. The browser still verifies the replica proof.
        assert.match(path, /^\/api\/v[234]\/(?:canister|subnet)\/[a-z0-9-]+\/(?:query|read_state)$/);
        queryPaths.push(path);
        if (replica.unavailable) return route.abort();
        const held = path.endsWith('/query') && replica.holdNextQuery;
        if (held) {
          replica.holdNextQuery = undefined;
          held.started.resolve();
          await held.release.promise;
        }
        const response = await route.fetch({ url: new URL(path, gateway).href });
        await fulfill({ response });
        if (held) held.completed.resolve();
        return;
      }
    }
  };
  await browserRoutes.route('**/*', routeFixture);
  if (!facilitated || facilitatorSmoke) await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('Clipboard blocked')) } });
  });
  const scriptBytes = [...scripts.values()].reduce((sum, source) => sum + Buffer.byteLength(source), 0);
  if (wan) console.log('WAN fixture: 150 ms per response plus 5 Mbit/s per-response transfer. Total fixture scripts: '
    + scriptBytes + ' bytes.');
  if (cold && !wan) console.log('Loopback fixture with no added delay. Total fixture scripts: ' + scriptBytes + ' bytes.');
  if (cold) {
    await measureColdNexus(browser, nexus, routeFixture, queryPaths, deliveredScripts, preload);
  }
  if (family === 'nexus' && process.env.PREPARED_NEXUS_FRESHNESS === '1') await page.clock.install();
  const start = performance.now();
  await page.goto(nexus?.origin ?? origin);
  if (facilitated) {
    const frame = await checkSessionCatalogue(page);
    if (facilitatorSmoke) {
      await checkSessionResultProfiles(frame);
      await checkPreparedNexus(page, replica, queryPaths, widgetDocuments);
      console.log('Automated session rehearsal completed the result, evidence, save, export and reopen journeys.');
    } else {
      await runFacilitatedSession(page);
    }
    assert.deepEqual(nexus.foreign, []);
  } else if (zoomBrowser) {
    await checkPreparedNexusZoom(page, zoomBrowser.setZoom);
    assert.deepEqual(nexus.foreign, []);
  } else if (nexus) {
    await checkPreparedNexus(page, replica, queryPaths, widgetDocuments, start);
    assert.deepEqual(nexus.foreign, []);
  } else if (family === 'split') await checkSplit(page, replica);
  else if (family === 'operations') await checkOperations(page, replica);
  else if (family === 'boundary') await checkBoundary(page, replica);
  else if (family === 'firewall') await checkFirewall(page, replica);
  else if (family === 'firewall-refresh') await checkFirewallRefresh(page, replica, earlierProof);
  else if (family === 'administration') await checkAdministration(page, replica);
  else if (family === 'empty-preparation') {
    await page.getByText(/^Last Governance scan completed for this scope/).waitFor();
    await page.getByText('No proposals are queued for preparation in this scope. '
      + 'Use on-demand review to inspect another proposal.', { exact: true }).waitFor();
    assert.equal(await page.getByText('No proposals were found in this scope.', { exact: true }).count(), 0);
    assert.ok(queryPaths.every(path => !path.endsWith('/call')));
    console.log('Browser verified a complete certified Governance scan with an empty preparation list.');
  }
  else if (family === 'lifecycle') await checkLifecycleCatalogue(page);
  else if (family === 'membership-private') await checkMembershipPrivacy(page, browser, routeFixture, origin, replica);
  else if (family === 'membership-eviction') await checkMembershipEviction(page, replica, queryPaths);
  else if (family === 'membership-legacy') {
    await page.getByRole('button', { name: 'Open Membership proposal #90' }).click();
    await page.getByText(/This revision contains the committee counts/).waitFor();
    assert.equal(await page.locator('#review canvas').count(), 0);
    await page.getByRole('button', { name: 'Retain evidence' }).click();
    await page.getByText('Evidence saved in this browser.').waitFor();
    await page.getByRole('button', { name: 'Back to proposals' }).click();
    await page.getByText('Saved reviews', { exact: true }).click();
    await page.getByRole('button', { name: 'Open saved Membership evidence #90' }).click();
    await page.getByRole('button', { name: 'Prepare and retain review ZIP' }).click();
    const earlier = page.waitForEvent('download');
    await page.getByRole('button', { name: /^Download review ZIP / }).click();
    const path = await (await earlier).path();
    const manifest = JSON.parse(execFileSync('unzip', ['-p', path, 'manifest.json']));
    assert.equal(manifest.results, undefined);
    assert.deepEqual(Object.keys(manifest.files), ['review.md', 'certified-snapshot.didbin']);
  } else if (family === 'membership-multi') {
    await page.getByRole('button', { name: 'Open Membership proposal #94' }).click();
    const selector = page.getByLabel('Affected subnet');
    await selector.waitFor();
    assert.equal(await selector.locator('option').count(), 2);
    await page.getByText('The proposed result has 49 nodes. 0 join and 1 leave.', { exact: true }).waitFor();
    const first = await page.locator('#review h3').first().getAttribute('title');
    const firstMap = await downloadMembershipMap(page);
    await selector.selectOption({ index: 1 });
    assert.notEqual(await page.locator('#review h3').first().getAttribute('title'), first);
    await page.getByRole('group', { name: 'Resulting committee registered locations' }).waitFor();
    assert.equal(await page.getByRole('group', { name: 'Resulting committee registered locations' }).locator('canvas').count(), 1);
    const secondMap = await downloadMembershipMap(page);
    assert.notEqual(firstMap.name, secondMap.name);
    assert.notDeepEqual(firstMap.bytes, secondMap.bytes);
    await page.getByRole('button', { name: 'Retain evidence' }).click();
    await page.getByText('Evidence saved in this browser.').waitFor();
    await page.getByRole('button', { name: 'Back to proposals' }).click();
    replica.unavailable = true;
    await page.reload();
    await page.getByText('Saved reviews', { exact: true }).click();
    const reopen = page.getByRole('button', { name: 'Open saved Membership evidence #94' });
    const prepareZip = page.getByRole('button', { name: 'Prepare and retain review ZIP' });
    await reopen.click();
    const judgment = page.getByRole('textbox', { name: 'Reviewer summary' });
    await judgment.fill('Abandoned package preparation.');
    // Let the previous editor's asynchronous PNG finish after a different editor owns the view.
    await page.evaluate(() => {
      const original = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
        window.releaseMembershipPng = () => new Promise(resolve => {
          HTMLCanvasElement.prototype.toBlob = original;
          original.call(this, blob => { callback(blob); resolve(); }, ...args);
        });
      };
    });
    await prepareZip.click();
    await page.waitForFunction(() => typeof window.releaseMembershipPng === 'function');
    await page.getByRole('button', { name: 'Back to proposals' }).click();
    await reopen.click();
    await prepareZip.waitFor();
    await page.evaluate(() => window.releaseMembershipPng());
    assert.equal(await page.getByRole('button', { name: /^Download review ZIP / }).count(), 0);
    await judgment.fill('Current package preparation.');
    await prepareZip.click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /^Download review ZIP / }).click();
    const path = await (await download).path();
    const entry = name => execFileSync('unzip', ['-p', path, name]);
    const manifest = JSON.parse(entry('manifest.json'));
    assert.equal(Object.keys(manifest.results).length, 2);
    assert.ok(entry('review.md').toString().includes('Current package preparation.'));
    for (const map of [firstMap, secondMap]) {
      const [, row] = Object.entries(manifest.results).find(([subnet]) => map.name.includes(subnet));
      assert.equal(row.image, map.name);
      assert.equal(row.basis, 'projected');
      assert.equal(row.members, 49);
      assert.equal(manifest.files[row.image], createHash('sha256').update(map.bytes).digest('hex'));
      assert.deepEqual(entry(row.image), map.bytes);
      assert.ok(entry('review.md').toString().includes('](' + row.image + ')'));
    }
  } else await checkMembership(page, replica, queryPaths);
  assert.ok(queryPaths.some(path => path.endsWith('/query')));
} finally {
  await browser.close();
  if (zoomBrowser) await rm(zoomBrowser.directory, { recursive: true, force: true });
}

async function startZoomBrowser(chromium, options) {
  const directory = await mkdtemp(join(tmpdir(), 'nexus-zoom-'));
  const extension = join(directory, 'extension');
  await mkdir(extension);
  await writeFile(join(extension, 'manifest.json'), JSON.stringify({
    manifest_version: 3, name: 'Local browser zoom test', version: '1.0.0',
    background: { service_worker: 'worker.js' },
  }));
  await writeFile(join(extension, 'worker.js'), 'chrome.runtime.onInstalled.addListener(() => {});');
  try {
    const context = await chromium.launchPersistentContext(join(directory, 'profile'), {
      ...options, channel: 'chromium', viewport: null,
      args: [...options.args, '--window-size=660,900', '--disable-extensions-except=' + extension,
        '--load-extension=' + extension],
    });
    const setZoom = async factor => {
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
      return worker.evaluate(async value => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await chrome.tabs.setZoom(tab.id, value);
        return chrome.tabs.getZoom(tab.id);
      }, factor);
    };
    return { context, directory, setZoom };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

async function measureColdNexus(browser, nexus, routeFixture, queryPaths, deliveredScripts, preload) {
  const samples = [];
  for (let attempt = 0; attempt < 5; attempt++) {
    // A new context starts with an empty origin profile and browser cache.
    const page = await browser.newPage({ viewport: { width: 390, height: 850 } });
    try {
      await page.route('**/*', routeFixture);
      const transferStart = deliveredScripts.length;
      const start = performance.now();
      await page.goto(nexus.origin, { waitUntil: 'domcontentloaded' });
      const frame = page.frameLocator('iframe[title="Proposal overview"]');
      const open = frame.getByRole('button', { name: 'Open Membership proposal #90' });
      await open.waitFor();
      const overviewMs = Math.round(performance.now() - start);
      const startupScripts = deliveredScripts.slice(transferStart);
      const startupScriptBytes = startupScripts.reduce((sum, asset) => sum + asset.bytes, 0);
      if (preload) assert.equal(new Set(startupScripts.map(asset => asset.path)).size, startupScripts.length);
      const before = queryPaths.length;
      const detailStart = performance.now();
      await open.click();
      await frame.getByText('The proposed result has 50 nodes. 1 join and 1 leave.', { exact: true }).waitFor();
      const detailMs = Math.round(performance.now() - detailStart);
      assert.ok(queryPaths.slice(before).some(path => path.endsWith('/query')));
      samples.push({ overviewMs, firstDetailMs: detailMs, startupScriptBytes });
    } finally {
      await page.close();
    }
  }
  console.log('COLD_PREPARED_NEXUS ' + JSON.stringify(samples));
}

async function checkFirewall(page, replica) {
  const open = page.getByRole('button', { name: 'Open Firewall proposal #990505' });
  await open.click();
  await page.getByRole('heading', { name: 'Proposal #990505' }).waitFor();
  await page.getByText(/Expected result hash matches\. 2 to 3 ordered rules at Registry/).first().waitFor();
  await page.getByText(/contains deny or reject overlap/).first().waitFor();
  await page.getByText(/Prefix and port overlap alone does not decide reachability/).waitFor();
  const otherStatus = page.getByText('Saved certified Firewall evidence', { exact: true });
  assert.equal(await otherStatus.count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.getByText('Certified preparation evidence', { exact: true }).click();
  const archive = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download source evidence' }).click();
  const sourcePath = await (await archive).path();
  const source = name => execFileSync('unzip', ['-p', sourcePath, name]);
  const provenance = JSON.parse(source('manifest.json'));
  assert.ok(provenance.observations.some(row => row.item === 'firewall_rules_replica_nodes' && row.response));
  await page.getByRole('button', { name: 'Retain Firewall evidence' }).click();
  await page.getByText('Firewall evidence saved in this browser.', { exact: true }).waitFor();
  const summary = page.getByRole('textbox', { name: 'Reviewer summary', exact: true });
  const judgement = 'Resolve the policy conflict before adopting this change.';
  await summary.fill(judgement);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download evidence ZIP' }).click();
  const path = await (await download).path();
  const entry = name => execFileSync('unzip', ['-p', path, name]);
  const manifest = JSON.parse(entry('manifest.json'));
  const markdown = entry('review.md').toString();
  assert.equal(manifest.registryVersion, provenance.registry);
  assert.equal(manifest.scope, 'firewall_rules_replica_nodes');
  assert.equal(manifest.matched, true);
  assert.equal(manifest.expectedSha256, manifest.resultSha256);
  assert.deepEqual(entry('certified-snapshot.didbin'), source('certified-snapshot.didbin'));
  assert.match(markdown, /\*\*VOTE\*\*: Pending/);
  assert.ok(markdown.includes(judgement));
  await page.getByRole('button', { name: 'Copy Markdown', exact: true }).click();
  assert.equal(await page.locator('textarea[aria-label="Generated Firewall Markdown"]').inputValue(), markdown);
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await open.evaluate(el => el === document.activeElement), true);
  const mismatch = page.getByRole('button', { name: 'Open Firewall proposal #990504' });
  await mismatch.click();
  await page.getByText(/Expected result hash differs/).first().waitFor();
  replica.unavailable = true;
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByRole('button', { name: 'Open certified Firewall evidence #990505' }).click();
  await otherStatus.waitFor();
  assert.equal(await summary.inputValue(), judgement);
  const recovered = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Download prepared Firewall ZIP / }).click();
  assert.deepEqual(await readFile(await (await recovered).path()), await readFile(path));
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete local Firewall evidence' }).click();
  await page.getByText(/Prepared Firewall package without a saved case · #990505/).waitFor();
  const orphan = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Download prepared Firewall ZIP / }).click();
  assert.deepEqual(await readFile(await (await orphan).path()), await readFile(path));
  await page.getByLabel('Import portable case or certified snapshot').setInputFiles({
    name: 'certified-snapshot.didbin', mimeType: 'application/octet-stream', buffer: source('certified-snapshot.didbin'),
  });
  await page.getByText('Certified snapshot imported as historical evidence.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Open certified Firewall evidence #990505' }).click();
  await otherStatus.waitFor();
  assert.equal(await summary.inputValue(), judgement);
  await page.goto(new URL('/firewall-native', page.url()).href);
  await page.getByText('Saved firewall reviews', { exact: true }).click();
  await page.getByRole('button', { name: 'Open saved review', exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Open recorded #145100' }).click();
  await page.getByText(/Expected result hash matches\. 6 to 7 ordered rules at Registry 66344/).waitFor();
  await page.getByText('Exact source evidence', { exact: true }).click();
  await page.getByText('Registry pin 66344, last record mutation 59067.', { exact: true }).waitFor();
  await page.getByRole('textbox', { name: 'Reviewer judgement', exact: true }).waitFor();
  console.log('Browser verified the prepared Firewall projection, hash mismatch, scoped caveats, signed case and byte-identical offline ZIP.');
}

async function checkBoundary(page, replica) {
  const open = page.getByRole('button', { name: 'Open Boundary proposal #990430' });
  await open.click();
  const projection = page.getByRole('heading', { name: 'After proposal #990430' });
  await projection.waitFor();
  await page.getByText('Registry 70000 · Selected proposals verified after calculation.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Capture accepted evidence' }).click();
  await page.getByText('Accepted evidence saved in Saved reviews.', { exact: true }).waitFor();
  await page.getByText('Certified preparation evidence', { exact: true }).click();
  const source = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download source evidence' }).click();
  const sourcePath = await (await source).path();
  const sourceEntry = name => execFileSync('unzip', ['-p', sourcePath, name]);
  const provenance = JSON.parse(sourceEntry('manifest.json'));
  assert.equal(provenance.registry, '70000');
  assert.ok(provenance.observations.some(row => row.method === 'get_api_boundary_node_ids' && row.response));

  await page.getByRole('button', { name: 'Generate review' }).click();
  const summary = page.getByRole('textbox', { name: 'Reviewer summary', exact: true });
  await summary.fill('The registered addition is supported by the checked pool evidence.');
  const map = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download map PNG' }).click();
  const mapPath = await (await map).path();
  const review = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download review package' }).click();
  const path = await (await review).path();
  const entry = name => execFileSync('unzip', ['-p', path, name]);
  const manifest = JSON.parse(entry('manifest.json'));
  assert.equal(manifest.registry, '70000');
  assert.equal(manifest.pool, 'api-boundary');
  assert.deepEqual(entry('map.png'), await readFile(mapPath));
  assert.deepEqual(entry('certified-snapshot.didbin'), sourceEntry('certified-snapshot.didbin'));
  assert.equal(manifest.files['certified-snapshot.didbin'], createHash('sha256').update(entry('certified-snapshot.didbin')).digest('hex'));
  const markdown = entry('review.md').toString();
  assert.match(markdown, /registered addition is supported/);
  assert.match(markdown, /\*\*VOTE\*\*: Pending/);
  await page.getByRole('button', { name: 'Copy Markdown', exact: true }).click();
  assert.equal(await page.locator('textarea[aria-label="Generated Markdown"]').inputValue(), markdown);
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await open.evaluate(el => el === document.activeElement), true);
  replica.unavailable = true;
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByRole('button', { name: 'Open certified Boundary evidence #990430' }).click();
  await page.getByText('Saved certified Boundary evidence', { exact: true }).waitFor();
  await projection.waitFor();
  await page.getByRole('button', { name: 'Generate review' }).click();
  assert.equal(await summary.inputValue(), 'The registered addition is supported by the checked pool evidence.');
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download prepared package', exact: true }).click();
  assert.deepEqual(await readFile(await (await saved).path()), await readFile(path));
  await page.getByLabel('Import portable case or certified snapshot').setInputFiles({
    name: 'certified-snapshot.didbin', mimeType: 'application/octet-stream', buffer: sourceEntry('certified-snapshot.didbin'),
  });
  await page.getByText('This revision is already in Saved reviews.', { exact: true }).waitFor();
  console.log('Browser verified prepared Boundary, pinned pool projection, source archive, map and Markdown parity, and byte-identical offline reopening.');
}

async function checkOperations(page, replica) {
  const open = page.getByRole('button', { name: 'Open Merge proposal #92' });
  await open.click();
  const result = page.getByRole('heading', { name: /Projected hosting committee/ });
  await result.waitFor();
  await page.getByText(/13-node committee would host both workloads/).first().waitFor();
  await page.getByText(/1 observed source range overlaps 1 migration entry/).first().waitFor();
  await page.getByText('Registered topology comparison', { exact: true }).click();
  await page.locator('details').filter({ hasText: 'Registered topology comparison' })
    .getByRole('columnheader', { name: 'Destination before and result' }).waitFor();
  await page.getByText(/1 distinct source range\./).first().waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth &&
    [...document.querySelectorAll('#review *')].filter(node => node.getBoundingClientRect().right > innerWidth)
      .slice(0, 12).map(node => node.tagName + '.' + node.className));
  assert.equal(overflow, false, JSON.stringify(overflow));
  await page.getByText('Registered input roster maps', { exact: true }).click();
  const direct = new Map();
  for (const label of ['projected hosting committee', 'source subnet registered roster', 'destination subnet registered roster']) {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download ' + label + ' PNG' }).click();
    const file = await download;
    direct.set(file.suggestedFilename(), await readFile(await file.path()));
  }
  assert.equal(direct.size, 3);
  await page.getByText('Certified preparation evidence', { exact: true }).click();
  const sourceDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download source evidence' }).click();
  const archive = await (await sourceDownload).path();
  const evidence = name => execFileSync('unzip', ['-p', archive, name]);
  const provenance = JSON.parse(evidence('manifest.json'));
  const discovery = provenance.observations.find(row => row.method === 'get_changes_since');
  assert.equal(discovery.archive, 'receipt only');
  assert.match(discovery.replySha256, /^[a-f0-9]{64}$/);
  assert.ok(Number(discovery.replyBytes) > 192 * 1024);
  assert.ok(provenance.observations.some(row => row.response && row.item.startsWith('canister_ranges_')));
  await page.getByRole('button', { name: 'Retain operation evidence' }).click();
  await page.getByText('Operation evidence saved in this browser.', { exact: true }).waitFor();
  const summary = page.getByRole('textbox', { name: 'Reviewer summary', exact: true });
  await summary.fill('Resolve the routing overlap before proceeding.');
  await page.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
  await page.getByText(/Package prepared and retained/).waitFor();
  const zipButton = page.getByRole('button', { name: /^Download prepared ZIP / });
  async function packagePath() {
    const wait = page.waitForEvent('download');
    await zipButton.click();
    return (await wait).path();
  }
  const path = await packagePath();
  const entry = name => execFileSync('unzip', ['-p', path, name]);
  const manifest = JSON.parse(entry('manifest.json'));
  const markdown = entry('review.md').toString();
  assert.equal(manifest.registry, provenance.registry);
  assert.equal(manifest.rosters.result.subnet, manifest.rosters.destination.subnet);
  assert.equal(manifest.rosters.result.rosterSha256, manifest.rosters.destination.rosterSha256);
  assert.notEqual(manifest.rosters.result.rosterSha256, manifest.rosters.source.rosterSha256);
  assert.equal(manifest.rosters.result.members, 13);
  assert.match(manifest.rosters.result.basis, /^projected hosting/);
  assert.notEqual(manifest.rosters.result.subnet, manifest.rosters.source.subnet);
  assert.deepEqual(entry('certified-snapshot.didbin'), evidence('certified-snapshot.didbin'));
  for (const [name, bytes] of direct) assert.deepEqual(entry(name), bytes);
  if (process.env.PREPARED_VISUAL_DIR) await writeFile(join(process.env.PREPARED_VISUAL_DIR, 'merge-review.md'), markdown);
  assert.match(markdown, /Resolve the routing overlap/);
  assert.match(markdown, /\*\*VOTE\*\*: Pending/);
  assert.match(markdown, /Destination before and result/);
  assert.match(markdown, /13-node committee would host both workloads/);
  await page.getByRole('button', { name: 'Copy review Markdown' }).click();
  assert.equal(await page.getByRole('textbox', { name: 'Generated Markdown' }).inputValue(), markdown);
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await open.evaluate(el => el === document.activeElement), true);
  await page.getByRole('button', { name: 'Open Subnet configuration proposal #93' }).click();
  await page.getByRole('heading', { name: /#93 · Subnet configuration · Certified prepared/ }).waitFor();
  await page.getByRole('cell', { name: 'Cooling down' }).waitFor();
  assert.equal(await result.count(), 0);
  replica.unavailable = true;
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByRole('button', { name: 'Open subnet operation #92' }).click();
  await page.getByRole('heading', { name: /#92 · Subnet merge · Saved/ }).waitFor();
  await result.waitFor();
  assert.equal(await summary.inputValue(), 'Resolve the routing overlap before proceeding.');
  assert.deepEqual(await readFile(await packagePath()), await readFile(path));
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  await page.getByLabel('Import portable case or certified snapshot').setInputFiles({
    name: 'certified-snapshot.didbin', mimeType: 'application/octet-stream', buffer: evidence('certified-snapshot.didbin'),
  });
  await page.getByText('This revision is already in Saved reviews.', { exact: true }).waitFor();
  console.log('Browser verified prepared Merge and configuration, destination-only result, original routing scope, three PNGs, copy parity and byte-identical ZIP reopening offline.');
}

async function checkSplit(page, replica) {
  const membership = page.getByRole('button', { name: 'Open Membership proposal #90' });
  await membership.waitFor();
  const held = { started: Promise.withResolvers(), release: Promise.withResolvers(), completed: Promise.withResolvers() };
  replica.holdNextQuery = held;
  await membership.click();
  await held.started.promise;
  const open = page.getByRole('button', { name: 'Open Split proposal #91' });
  await open.focus();
  await page.keyboard.press('Enter');
  const pin = page.getByText(/Certified prepared split · #91 · Registry \d+/);
  await pin.waitFor();
  held.release.resolve();
  await held.completed.promise;
  await page.waitForFunction(() => ![...document.querySelectorAll('#results button')]
    .find(button => button.textContent === 'Open Membership proposal #90')?.hasAttribute('aria-disabled'));
  assert.equal(await pin.isVisible(), true);
  const original = await pin.textContent();
  await page.getByText('Observed parent · 50 nodes.', { exact: true }).waitFor();
  for (const name of ['Remaining subnet', 'New subnet']) {
    await page.getByRole('heading', { name: name + ' · 25 nodes · observed basis' }).waitFor();
    await page.getByRole('group', { name: name + ' · observed result map' }).waitFor();
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.getByText('Certified preparation evidence', { exact: true }).click();
  const archive = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download source evidence' }).click();
  const zip = await (await archive).path();
  const readEntry = name => execFileSync('unzip', ['-p', zip, name]);
  const manifest = JSON.parse(readEntry('manifest.json'));
  assert.ok(original.endsWith(manifest.registry));
  assert.match(readEntry('certified-snapshot.didbin').subarray(0, 4).toString(), /^DIDL$/);
  assert.ok(manifest.observations.some(row => row.method === 'get_value' && row.reusedAtSamePin));
  await page.getByRole('button', { name: 'Retain split case' }).click();
  await page.getByText('Split case saved in this browser.').waitFor();
  await page.getByRole('textbox', { name: 'Reviewer summary' }).fill('Hold for routing and execution checks.');
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await open.evaluate(el => el === document.activeElement), true);
  assert.equal(await page.getByText('Checking the prepared evidence…', { exact: true }).count(), 0);
  replica.unavailable = true;
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByRole('button', { name: 'Open Split review #91' }).click();
  await page.getByText(original.replace('Certified prepared split', 'Saved split'), { exact: true }).waitFor();
  assert.equal(await page.getByRole('textbox', { name: 'Reviewer summary' }).inputValue(), 'Hold for routing and execution checks.');
  assert.equal(await page.getByRole('textbox', { name: 'Vote' }).inputValue(), 'Pending');
  const direct = new Map();
  for (const name of ['remaining subnet', 'new subnet']) {
    const png = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download ' + name + ' PNG' }).click();
    const file = await png;
    direct.set(file.suggestedFilename(), await readFile(await file.path()));
  }
  const pkg = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download review package' }).click();
  const path = await (await pkg).path();
  const entry = name => execFileSync('unzip', ['-p', path, name]);
  const packageManifest = JSON.parse(entry('manifest.json'));
  assert.equal(packageManifest.registry, manifest.registry);
  assert.equal(packageManifest.basis, 'observed');
  assert.notEqual(packageManifest.results.remaining.rosterSha256, packageManifest.results.destination.rosterSha256);
  assert.equal(direct.size, 2);
  const markdown = entry('review.md').toString();
  if (process.env.PREPARED_VISUAL_DIR) await writeFile(join(process.env.PREPARED_VISUAL_DIR, 'split-review.md'), markdown);
  assert.match(markdown, /Hold for routing and execution checks\./);
  assert.match(markdown, /\*\*VOTE\*\*: Pending/);
  for (const [name, bytes] of direct) assert.deepEqual(entry(name), bytes);
  await page.getByRole('button', { name: 'Copy Markdown' }).click();
  await page.getByText('Markdown selected for manual copying.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('textbox', { name: 'Generated Markdown' }).inputValue(), markdown);
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await page.getByRole('button', { name: 'Open Split review #91' })
    .evaluate(el => el === document.activeElement), true);
  console.log('Browser verified prepared Split, two observed-basis result maps, certified source download, offline reopening, PNG/ZIP and copy parity.');
}

async function downloadMembershipMap(page) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download resulting committee PNG' }).click();
  const file = await download;
  const bytes = await readFile(await file.path());
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  return { name: file.suggestedFilename(), bytes };
}

async function checkMembership(page, replica, queryPaths) {
  const open = page.getByRole('button', { name: 'Open Membership proposal #90' });
  await open.focus();
  await page.keyboard.press('Enter');
  await page.getByText('The proposed result has 50 nodes. 1 join and 1 leave.', { exact: true }).waitFor({ timeout: 8000 });
  const map = page.getByRole('group', { name: 'Resulting committee registered locations' });
  await map.waitFor();
  await page.getByText('Unmapped nodes (1)', { exact: true }).waitFor();
  await page.getByLabel('Map view').selectOption('changes');
  await page.getByRole('group', { name: 'Before and after changes registered locations' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Download resulting committee PNG' }).count(), 0);
  await page.getByLabel('Map view').selectOption('result');
  await map.waitFor();
  const direct = await downloadMembershipMap(page);
  await page.getByText('Registered topology comparison', { exact: true }).click();
  await page.getByText('Nodes with missing grouping', { exact: true }).first().waitFor();
  await page.getByText('Technical evidence', { exact: true }).click();
  async function downloadEvidence() {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download source evidence' }).click();
    return (await download).path();
  }
  const online = await downloadEvidence();
  const readEntry = name => execFileSync('unzip', ['-p', online, name]);
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  const manifest = JSON.parse(readEntry('manifest.json'));
  assert.ok(manifest.observations.some(row => row.method === 'get_proposal_info'));
  assert.ok(manifest.observations.some(row => row.method === 'get_value'));
  assert.match(readEntry('certified-snapshot.didbin').subarray(0, 4).toString(), /^DIDL$/);
  for (const row of manifest.observations) {
    assert.equal(digest(readEntry(row.request)), row.argumentSha256);
    if (row.response) assert.equal(digest(readEntry(row.response)), row.replySha256);
    else assert.ok(row.rejection);
  }
  const pinned = await page.getByText(/Registry \d+ · Checked/).textContent();
  const revision = await page.getByText(/Analysis version .* Revision/).textContent();
  await page.getByRole('button', { name: 'Retain evidence' }).click();
  await page.getByText('Evidence saved in this browser.').waitFor();
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await open.evaluate(el => el === document.activeElement), true);
  replica.unavailable = true;
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  const filter = page.getByRole('searchbox', { name: 'Filter by proposal or capture' });
  const reopen = page.getByRole('button', { name: 'Open saved Membership evidence #90' });
  await filter.fill('no-such-review');
  await page.getByText('No saved reviews match these filters.').waitFor();
  assert.equal(await reopen.isVisible(), false);
  await filter.fill('#90');
  await reopen.click();
  await page.getByText('Saved evidence · Historical snapshot').waitFor();
  await map.waitFor();
  await page.getByText('Unmapped nodes (1)', { exact: true }).waitFor();
  await page.getByText('Technical evidence', { exact: true }).click();
  await page.getByText(revision, { exact: true }).waitFor();
  await page.getByText(pinned, { exact: true }).first().waitFor();
  assert.deepEqual(await readFile(await downloadEvidence()), await readFile(online));
  assert.equal(await page.getByRole('textbox', { name: 'Vote', exact: true }).inputValue(), 'Pending');
  assert.equal(await page.locator('.markdown-preview').getByText('TLDR', { exact: false }).count(), 0);
  const summary = page.getByRole('textbox', { name: 'Reviewer summary', exact: true });
  for (const text of ['Recommend adoption based on the checked comparison.', 'Defer pending synchronization evidence.']) {
    await summary.fill(text);
    if (text.startsWith('Defer')) {
      await page.getByLabel('Attribution setting').selectOption('custom');
      await page.getByRole('textbox', { name: 'Reviewer attribution', exact: true }).fill('Fixture reviewer');
    }
    await page.getByText('TLDR: ' + text, { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Prepare and retain review ZIP' }).click();
    await page.getByText(/Review ZIP prepared and retained/).waitFor();
  }
  const packageButtons = page.getByRole('button', { name: /^Download review ZIP / });
  assert.equal(await packageButtons.count(), 2);
  const prepared = new Map();
  for (const item of await packageButtons.all()) {
    const name = await item.textContent();
    const download = page.waitForEvent('download');
    await item.click();
    const path = await (await download).path();
    const entry = file => execFileSync('unzip', ['-p', path, file]);
    const metadata = JSON.parse(entry('manifest.json'));
    assert.match(name, new RegExp(digest(entry('manifest.json')).slice(0, 12) + '$'));
    assert.equal(digest(entry('review.md')), metadata.files['review.md']);
    assert.equal(digest(entry('certified-snapshot.didbin')), metadata.files['certified-snapshot.didbin']);
    assert.deepEqual(entry('certified-snapshot.didbin'), readEntry('certified-snapshot.didbin'));
    assert.match(entry('review.md').toString(), /\*\*VOTE\*\*: Pending/);
    assert.equal(metadata.registry, manifest.registry);
    const [[subnet, result]] = Object.entries(metadata.results);
    assert.ok(direct.name.includes(subnet));
    assert.equal(result.image, direct.name);
    assert.equal(result.basis, 'projected');
    assert.equal(result.members, 50);
    assert.equal(result.located, 49);
    assert.match(result.rosterSha256, /^[a-f0-9]{64}$/);
    assert.equal(metadata.files[result.image], digest(direct.bytes));
    assert.deepEqual(entry(result.image), direct.bytes);
    assert.ok(entry('review.md').toString().includes('](' + result.image + ')'));
    prepared.set(name, { zip: await readFile(path), markdown: entry('review.md').toString() });
  }
  assert.ok([...prepared.values()].some(item => item.markdown.includes('Recommend adoption')));
  assert.ok([...prepared.values()].some(item => item.markdown.includes('Defer pending synchronization')
    && item.markdown.includes('Fixture reviewer')));
  await page.getByRole('button', { name: 'Copy review Markdown' }).click();
  const copied = await page.getByRole('textbox', { name: 'Generated Markdown' }).inputValue();
  assert.ok([...prepared.values()].some(item => copied === item.markdown && copied.includes('Defer pending synchronization')));
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await reopen.evaluate(el => el === document.activeElement), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  // Migrate the previous fixture's single-copy store with the replica unavailable.
  const changeStore = mode => page.evaluate(async ({ mode, id }) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('ic-widgets-review-cases-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('rows', 'readwrite');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        const store = tx.objectStore('rows');
        const request = store.getAll();
        request.onsuccess = () => {
          const row = request.result.find(item => item.key.startsWith('prepared-membership/'));
          if (mode === 'legacy') {
            localStorage.setItem('prepared-membership-fixture/' + id, row.wire.toBase64());
            store.delete(row.key);
          } else if (mode === 'delete') {
            store.delete(row.key);
          } else {
            store.put({ ...row, wire: Uint8Array.of(0) });
          }
        };
      });
    } finally {
      db.close();
    }
  }, { mode, id: canisterId });
  await changeStore('legacy');
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  await reopen.waitFor();
  assert.equal(await page.evaluate(id => localStorage.getItem('prepared-membership-fixture/' + id), canisterId), null);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete local prepared evidence' }).click();
  await page.getByText(/Prepared Membership package without a saved case/).first().waitFor();
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByText(/Prepared Membership package without a saved case/).nth(1).waitFor();
  assert.equal(await page.getByText(/Prepared Membership package without a saved case/).count(), 2);
  const upload = page.getByLabel('Import portable case or certified snapshot');
  await upload.setInputFiles({ name: 'membership-certified-snapshot.didbin', mimeType: 'application/octet-stream',
    buffer: readEntry('certified-snapshot.didbin') });
  await page.getByText('Certified snapshot imported as historical evidence.', { exact: true }).waitFor();
  await upload.setInputFiles({ name: 'membership-certified-snapshot.didbin', mimeType: 'application/octet-stream',
    buffer: readEntry('certified-snapshot.didbin') });
  await page.getByText('This revision is already in Saved reviews.', { exact: true }).waitFor();
  assert.equal(await reopen.count(), 1);
  await reopen.click();
  await page.getByText('Saved evidence · Historical snapshot', { exact: true }).waitFor();
  assert.equal(await summary.inputValue(), 'Defer pending synchronization evidence.');
  for (const item of await packageButtons.all()) {
    const download = page.waitForEvent('download');
    await item.click();
    assert.deepEqual(await readFile(await (await download).path()), prepared.get(await item.textContent()).zip);
  }
  await page.getByText('Technical evidence', { exact: true }).click();
  assert.deepEqual(await readFile(await downloadEvidence()), await readFile(online));
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  await changeStore('corrupt');
  // The entry on screen still represents the previously verified store read.
  await filter.fill('999');
  await page.getByText('No saved reviews match these filters.').waitFor();
  await filter.fill('90');
  await reopen.click();
  await page.getByText('Saved evidence could not be verified.', { exact: true }).waitFor();
  assert.equal(await page.getByText('Saved evidence · Historical snapshot').isVisible(), false);
  assert.deepEqual(queryPaths.filter(path => path.endsWith('/call')), []);
  console.log('Browser verified a live prepared query, retained and reopened the same pinned evidence with identical source ZIP during an outage, migrated the earlier save, and restored keyboard focus.');
}


async function checkAdministration(page, replica) {
  const operator = page.getByRole('button', { name: 'Open Administration proposal #145284' });
  await operator.click();
  await page.getByText(/Certified prepared evidence · #145284 · Registry 67059/).waitFor();
  assert.match(await page.locator('#review').innerText(), /Legacy node allowance/i);
  assert.doesNotMatch(await page.locator('#review').innerText(), /number of additional node registrations/i);
  assert.equal(await page.getByRole('button', { name: 'Check selected nodes and related proposals' }).count(), 0);
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await operator.evaluate(el => el === document.activeElement), true);

  await page.getByRole('button', { name: 'Open Administration proposal #145280' }).click();
  await page.getByText(/Certified prepared evidence · #145280 · Registry 67059/).waitFor();
  await page.getByText('Certified preparation evidence', { exact: true }).click();
  const download = async name => {
    const file = page.waitForEvent('download');
    await page.getByRole('button', { name }).click();
    return (await file).path();
  };
  const sources = await download('Download source evidence');
  const proof = execFileSync('unzip', ['-p', sources, 'certified-snapshot.didbin']);
  const provenance = JSON.parse(execFileSync('unzip', ['-p', sources, 'manifest.json']));
  assert.equal(provenance.registry, '67059');
  assert.ok(provenance.observations.some(row => row.method === 'list_node_providers' && row.response));
  await page.getByRole('button', { name: 'Retain certified case' }).click();
  await page.getByText('Certified case retained.', { exact: true }).waitFor();
  const summary = page.getByRole('textbox', { name: 'Reviewer summary', exact: true });
  const judgement = 'Keep the change pending until the applicable dependencies are established.';
  await summary.fill(judgement);
  await page.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
  const first = page.getByRole('button', { name: /^Download prepared ZIP / });
  const firstLabel = await first.textContent();
  const original = await download(firstLabel);
  const markdown = execFileSync('unzip', ['-p', original, 'review.md']).toString();
  assert.ok(markdown.includes(judgement));
  assert.match(markdown, /\*\*VOTE\*\*: Pending/);
  assert.deepEqual(execFileSync('unzip', ['-p', original, 'certified-snapshot.didbin']), proof);
  const manifest = JSON.parse(execFileSync('unzip', ['-p', original, 'manifest.json']));
  assert.equal(manifest.registry, provenance.registry);
  for (const [name, digest] of Object.entries(manifest.files)) {
    assert.equal(createHash('sha256').update(execFileSync('unzip', ['-p', original, name])).digest('hex'), digest);
  }
  await page.getByRole('button', { name: 'Copy review Markdown' }).click();
  assert.equal(await page.getByRole('textbox', { name: 'Generated Markdown' }).inputValue(), markdown);
  await summary.fill(judgement + ' Keep this revision separate.');
  await page.getByRole('button', { name: 'Prepare and retain ZIP' }).click();
  await page.locator('#review button').filter({ hasText: 'Download prepared ZIP' }).nth(1).waitFor();

  replica.unavailable = true;
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByRole('button', { name: 'Open administration review #145280' }).click();
  await page.getByText(/Saved certified evidence · #145280 · Registry 67059/).waitFor();
  assert.equal(await summary.inputValue(), judgement + ' Keep this revision separate.');
  assert.deepEqual(await readFile(await download(firstLabel)), await readFile(original));
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.equal(await page.getByRole('button', { name: 'Open administration review #145280' })
    .evaluate(el => el === document.activeElement), true);
  console.log('Browser verified certified Administration evidence, native publication, offline reopening and earlier ZIP recovery.');
}


async function checkLifecycleCatalogue(page) {
  await showCoverage(page);
  await page.getByText('Public proposals awaiting a decision or accepting votes. '
    + 'Proposals ineligible for voting rewards are excluded.', { exact: true }).waitFor();
  const catalogue = page.getByRole('list', { name: 'Prepared proposals' });
  const card = id => catalogue.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: new RegExp('^#' + id + ' · ') }),
  });
  for (const [id, decision] of [[1000, 'Executed'], [1001, 'Rejected'], [1002, 'Failed'], [1003, 'Adopted']]) {
    const proposal = card(id);
    await proposal.getByText(new RegExp('^Last observed · ' + decision + ' ·')).waitFor();
    await proposal.getByText('Accepting votes at the last Governance observation.', { exact: true }).waitFor();
  }
  for (const id of [1004, 1005]) {
    const proposal = card(id);
    await proposal.getByText(/^Last observed · Open ·/).waitFor();
    await proposal.getByText('Voting window unverified.', { exact: true }).waitFor();
    assert.equal(await proposal.getByText(/^Voting closed/).count(), 0);
  }
  assert.equal(await card(1006).count(), 0);
  assert.equal(await catalogue.getByRole('button').count(), 0);
  console.log('Chromium verified separate decision and voting labels, with unknown voting windows when reward status or deadline was missing.');
}

async function checkSessionCatalogue(page) {
  const frame = page.frameLocator('iframe[title="Proposal overview"]');
  await showCoverage(frame);
  await frame.getByText(/^Public proposals awaiting a decision/).waitFor();
  for (const [family, id] of [['Membership', 90], ['Split', 91], ['Merge', 92]]) {
    await frame.getByRole('button', { name: 'Open ' + family + ' proposal #' + id }).waitFor();
  }
  const card = (id) => frame.getByRole('listitem').filter({
    has: frame.getByRole('heading', { name: new RegExp('^#' + id + ' · ') }),
  });
  await card(90).getByText(/^Last observed · Executed ·/).waitFor();
  await card(90).getByText('Accepting votes at the last Governance observation.', { exact: true }).waitFor();
  await card(91).getByText(/^Last observed · Open ·/).waitFor();
  await card(95).getByText('Voting closed', { exact: true }).waitFor();
  assert.equal(await card(95).getByRole('button').count(), 0);
  await frame.locator('.catalogue-tools > summary').click();
  await frame.locator('#overview').evaluate(node => node.ownerDocument.defaultView.scrollTo(0, 0));
  return frame;
}

async function checkSessionResultProfiles(frame) {
  const merge = frame.getByRole('button', { name: 'Open Merge proposal #92' });
  await merge.click();
  await frame.getByRole('heading', { name: /Projected hosting committee/ }).waitFor();
  await frame.getByText(/13-node committee would host both workloads/).first().waitFor();
  await frame.getByText(/1 observed source range overlaps 1 migration entry/).first().waitFor();
  await frame.getByText('Certified preparation evidence', { exact: true }).click();
  await frame.getByText(/routing discovery page is represented by its receipt/).waitFor();
  await frame.getByRole('button', { name: 'Back to proposals', exact: true }).click();
  assert.equal(await merge.evaluate(control => control === control.ownerDocument.activeElement), true);

  const split = frame.getByRole('button', { name: 'Open Split proposal #91' });
  await split.press('Enter');
  await frame.getByText(/Certified prepared split · #91 · Registry \d+/).waitFor();
  await frame.getByRole('group', { name: 'Remaining subnet · observed result map', exact: true }).waitFor();
  await frame.getByRole('group', { name: 'New subnet · observed result map', exact: true }).waitFor();
  await frame.getByRole('button', { name: 'Back to proposals', exact: true }).press('Enter');
  assert.equal(await split.evaluate(control => control === control.ownerDocument.activeElement), true);
}

async function runFacilitatedSession(page) {
  const duration = Number(process.env.PREPARED_NEXUS_SESSION_SECONDS ?? 600);
  assert.ok(Number.isInteger(duration) && duration >= 1 && duration <= 900,
    'Set PREPARED_NEXUS_SESSION_SECONDS to a whole number from 1 to 900.');
  const viewport = await page.evaluate(() => [innerWidth, innerHeight].join(' × '));
  console.log(`Facilitated session ready in a fresh browser at ${viewport} CSS pixels for ${duration} seconds. Close the browser to end the session.`);
  await waitForFixtureSession(page, duration);
  console.log('Facilitated session ended. Record any participant observations separately.');
}

async function checkMembershipPrivacy(first, browser, routeFixture, origin, replica) {
  const button = (page, name) => page.getByRole('button', { name, exact: true });
  const field = (page, name) => page.getByRole('textbox', { name, exact: true });
  async function capture(page) {
    await page.getByText('Technical evidence', { exact: true }).click();
    const download = page.waitForEvent('download');
    await button(page, 'Download certified snapshot').click();
    const wire = await readFile(await (await download).path());
    const [reply] = IDL.decode([preparedRead], wire);
    return reply.snapshot_bytes;
  }
  async function enterSaved(page) {
    const library = page.getByText('Saved reviews', { exact: true });
    if (!await library.evaluate(summary => summary.parentElement.open)) await library.click();
    await button(page, 'Open saved Membership evidence #90').click();
    await page.getByText('Saved evidence · Historical snapshot', { exact: true }).waitFor();
  }
  async function openSaved(page) {
    await button(page, 'Back to proposals').click();
    await enterSaved(page);
  }
  async function retainedZip(page) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /^Download review ZIP / }).click(),
    ]);
    return readFile(await download.path());
  }
  async function retainAndOpen(page) {
    await button(page, 'Retain evidence').click();
    await page.getByText('Evidence saved in this browser.', { exact: true }).waitFor();
    await openSaved(page);
  }

  await button(first, 'Open Membership proposal #90').click();
  const accepted = await capture(first);
  await retainAndOpen(first);
  const judgment = 'First browser private judgment.';
  const vote = 'Reject';
  const attribution = 'First browser private attribution';
  await field(first, 'Reviewer summary').fill(judgment);
  await field(first, 'Vote').fill(vote);
  await first.getByLabel('Attribution setting').selectOption('custom');
  await field(first, 'Reviewer attribution').fill(attribution);
  await button(first, 'Prepare and retain review ZIP').click();
  await first.getByText(/Review ZIP prepared and retained/).waitFor();
  const originalZip = await retainedZip(first);

  const second = await browser.newPage({ viewport: { width: 390, height: 850 } });
  const ready = Promise.withResolvers();
  const held = { started: Promise.withResolvers(), release: Promise.withResolvers(), completed: Promise.withResolvers() };
  try {
    await second.route('**/*', routeFixture);
    await second.goto(origin);
    await button(second, 'Open Membership proposal #90').waitFor();
    await button(first, 'Back to proposals').click();
    let arrivals = 0;
    // Dispatch both requests after the independent profiles have reached the gateway route.
    const reachGateway = async route => {
      if (++arrivals === 2) ready.resolve();
      await ready.promise;
      await route.fallback();
    };
    for (const page of [first, second]) await page.route('**/query', reachGateway, { times: 1 });
    await Promise.all([first, second].map(page => button(page, 'Open Membership proposal #90').click()));
    const snapshots = await Promise.all([capture(first), capture(second)]);
    assert.equal(arrivals, 2);
    for (const snapshot of snapshots) assert.deepEqual(snapshot, accepted);
    await openSaved(first);
    await retainAndOpen(second);
    assert.equal(await field(second, 'Reviewer summary').inputValue(), '');
    assert.equal(await field(second, 'Vote').inputValue(), 'Pending');
    assert.equal(await second.getByLabel('Attribution setting').inputValue(), 'default');
    assert.equal(await second.getByRole('button', { name: /^Download review ZIP / }).count(), 0);
    assert.equal((await second.locator('.markdown-preview').innerText()).includes(attribution), false);
    assert.equal(await field(first, 'Reviewer summary').inputValue(), judgment);
    assert.equal(await field(first, 'Vote').inputValue(), vote);
    assert.equal(await field(first, 'Reviewer attribution').inputValue(), attribution);

    const savedPin = first.locator('#review > p').filter({ hasText: /^Registry \d+ · Checked / });
    const originalPin = await savedPin.textContent();
    await button(first, 'Back to proposals').click();
    replica.holdNextQuery = held;
    await button(first, 'Open Membership proposal #90').click();
    await held.started.promise;
    await first.getByText('Checking the prepared evidence…', { exact: true }).waitFor();
    await enterSaved(first);
    assert.equal(await first.getByRole('heading', { level: 1, name: /^#90 / })
      .evaluate(heading => document.activeElement === heading), true);
    const draft = field(first, 'Reviewer summary');
    const editedJudgment = 'Updated judgment while the prepared result was waiting.';
    await draft.fill(editedJudgment);
    held.release.resolve();
    await held.completed.promise;
    await first.locator('#results button[data-proposal="90"]:not([aria-disabled])').waitFor({ state: 'attached' });
    assert.equal(await draft.evaluate(input => document.activeElement === input), true);
    assert.equal(await first.getByText('Saved evidence · Historical snapshot', { exact: true }).isVisible(), true);
    assert.equal(await savedPin.textContent(), originalPin);
    assert.equal(await draft.inputValue(), editedJudgment);
    await first.getByRole('group', { name: 'Resulting committee registered locations' }).waitFor();
    assert.deepEqual(await retainedZip(first), originalZip);
    console.log('An outstanding prepared response settled after a saved review opened and left the saved pin, map, draft, focus and prior ZIP intact.');
  } finally {
    held.release.resolve();
    ready.resolve();
    await second.close();
  }
  console.log('Concurrent browser reads verified the same prepared snapshot bytes with separate drafts, votes, attribution and packages.');
}

async function checkMembershipEviction(page, replica, queryPaths) {
  const open = page.getByRole('button', { name: 'Open Membership proposal #1000' });
  const saved = page.getByRole('button', { name: 'Open saved Membership evidence #1000' });
  const library = page.getByText('Saved reviews', { exact: true });
  const capture = async () => {
    await page.getByText('Technical evidence', { exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download certified snapshot', exact: true }).click(),
    ]);
    return readFile(await download.path());
  };
  await open.waitFor();
  const beforeOpen = queryPaths.length;
  await open.click();
  await page.getByText('This result could not be opened. Refresh the proposal list and try again.').waitFor();
  assert.ok(queryPaths.length > beforeOpen);
  assert.equal(await open.getAttribute('aria-disabled'), null);
  await library.click();
  assert.equal(await saved.count(), 0);
  await library.click();

  // On the other side of the race the complete reply had already arrived.
  // The verification and Retain action run after the active result is gone.
  await open.click();
  const retain = page.getByRole('button', { name: 'Retain evidence' });
  await retain.waitFor();
  const exact = await capture();
  const calls = queryPaths.length;
  await retain.click();
  await page.getByText('Evidence saved in this browser.', { exact: true }).waitFor();
  assert.equal(queryPaths.length, calls);
  await page.getByRole('button', { name: 'Back to proposals' }).click();
  // Keep the signed bytes unchanged and move only the browser's clock.
  await page.clock.setFixedTime(new Date(Date.now() + 120_000));
  await open.click();
  await page.getByText('This result could not be opened. Refresh the proposal list and try again.').waitFor();
  assert.equal(await page.locator('#review').isVisible(), false);
  assert.equal(queryPaths.length, calls);
  await page.clock.setFixedTime(new Date());

  await showCoverage(page);
  await page.getByRole('button', { name: 'Refresh proposal list' }).click();
  await page.getByText('Voting closed', { exact: true }).waitFor();
  assert.equal(await open.count(), 0);

  const afterClosure = queryPaths.length;
  await page.clock.setFixedTime(new Date(Date.now() + 120_000));
  await page.reload();
  await page.getByText('The proposal list could not be verified.', { exact: true }).waitFor();
  assert.equal(await open.count(), 0);
  assert.equal(queryPaths.length, afterClosure);

  replica.unavailable = true;
  await page.reload();
  await library.click();
  await saved.click();
  await page.getByText('Saved evidence · Historical snapshot', { exact: true }).waitFor();
  assert.deepEqual(await capture(), exact);
  console.log('Browser rejected a stale signed catalogue and result as current, observed eviction, and reopened the same retained bytes as historical evidence offline.');
}

async function checkFirewallRefresh(page, replica, earlierProof) {
  const earlier = await readFile(earlierProof);
  const latest = page.getByRole('button', { name: 'Open Firewall proposal #990505' });
  await latest.waitFor();
  await page.getByText(/Evidence prepared .*Registry pin confirmed/).waitFor();
  await page.getByText('Saved reviews', { exact: true }).click();
  await page.getByLabel('Import portable case or certified snapshot').setInputFiles({
    name: 'earlier-firewall.didbin', mimeType: 'application/octet-stream', buffer: earlier,
  });
  const saved = page.getByRole('button', { name: 'Open certified Firewall evidence #990505' });
  await saved.click();
  await page.getByText('Saved certified Firewall evidence', { exact: true }).waitFor();
  const summary = page.getByRole('textbox', { name: 'Reviewer summary', exact: true });
  const note = 'Review the rules that were in effect at this Registry pin.';
  await summary.fill(note);
  const download = async name => {
    const item = page.waitForEvent('download');
    await page.getByRole('button', { name }).click();
    return (await item).path();
  };
  const original = await download('Download evidence ZIP');
  const unzip = (path, name) => execFileSync('unzip', ['-p', path, name]);
  const originalPin = JSON.parse(unzip(original, 'manifest.json')).registryVersion;
  assert.deepEqual(unzip(original, 'certified-snapshot.didbin'), earlier);
  assert.ok(unzip(original, 'review.md').toString().includes(note));

  await page.getByRole('button', { name: 'Back to proposals' }).click();
  assert.match(await latest.locator('..').innerText(), new RegExp('Registry ' + (BigInt(originalPin) + 2n)));
  await latest.click();
  await page.getByText(/Expected result hash differs/).first().waitFor();
  assert.equal(await summary.inputValue(), '');
  await page.getByText('Certified preparation evidence', { exact: true }).click();
  const source = await download('Download source evidence');
  assert.equal(JSON.parse(unzip(source, 'manifest.json')).registry, String(BigInt(originalPin) + 2n));

  replica.unavailable = true;
  await page.reload();
  await page.getByText('Saved reviews', { exact: true }).click();
  await saved.click();
  await page.getByText('Saved certified Firewall evidence', { exact: true }).waitFor();
  assert.equal(await summary.inputValue(), note);
  const retrieved = await download(/^Download prepared Firewall ZIP /);
  assert.deepEqual(await readFile(retrieved), await readFile(original));
  console.log('Browser opened the newer Registry revision and recovered the earlier saved pin, draft and exact ZIP offline.');
}
