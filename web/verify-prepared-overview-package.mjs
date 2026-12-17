import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Cbor } from '@icp-sdk/core/agent';
import { waitForFixtureSession } from '../prototypes/proposal-overview/nexus-fixture.mjs';
import { verifyPreparedHostGateway, verifyPreparedOverviewGateway, verifyPreparedOverviewRollback,
  verifyPreparedTrackerGateway } from './verify-embedded-frontend.mjs';

const [gateway, frontend, nexus, reviewer, host, widget, mode, replicaTime, previousNexus, trackerId] = process.argv.slice(2);
const port = new URL(gateway).port;
const time = BigInt(replicaTime);
const canister = frontend => ({ port, origin: 'http://' + frontend + '.localhost:' + port, frontend });
async function openWorkspace(page) {
  const workspace = page.getByRole('button', { name: 'Workspace', exact: true, expanded: false });
  if (await workspace.isVisible()) await workspace.click();
}

if (mode === 'rollback') {
  console.log(JSON.stringify(await verifyPreparedOverviewRollback(canister(frontend), canister(nexus), time), null, 2));
} else {
  await verifyCandidate();
}

async function verifyCandidate() {
  const sessionSetting = process.env.PREPARED_JUPITER_SESSION_SECONDS;
  const fleetSession = sessionSetting === undefined ? undefined : Number(sessionSetting);
  if (fleetSession !== undefined) {
    assert.ok(trackerId && Number.isInteger(fleetSession) && fleetSession >= 1 && fleetSession <= 180,
      'Set the reviewed Tracker package and a facilitated fleet session duration from 1 to 180 seconds.');
  }
  const inspector = await verifyPreparedOverviewGateway(canister(frontend), host, time);
  if (process.env.PREPARED_VERIFY_SPLIT === '1') assert.equal(inspector.deferred.length, 1);
  if (process.env.PREPARED_VERIFY_PRELOAD === '1') assert.equal(inspector.preloaded.length, 1);
  const dashboard = await verifyPreparedHostGateway(canister(nexus), widget, time);
  const previous = await verifyPreparedHostGateway(canister(previousNexus), widget, time, { previous: true });
  assert.deepEqual(dashboard.catalogue.dashboard.views.slice(1), previous.catalogue.dashboard.views);
  assert.deepEqual(dashboard.catalogue.widgets.filter(entry => entry.definition !== 'prepared-overview'),
    previous.catalogue.widgets);

  const { chromium, firefox } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  const usingFirefox = process.env.PREPARED_BROWSER === 'firefox';
  const browser = usingFirefox
    ? await firefox.launch({ executablePath: process.env.FIREFOX_EXECUTABLE, headless: !fleetSession })
    : await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, headless: !fleetSession,
      args: ['--no-sandbox', '--disable-background-networking'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 850 } });
    if (usingFirefox) {
      await page.addInitScript(hostOrigin => {
        if (window === parent) return;
        window.addEventListener('message', event => {
          const message = event.data;
          const [port] = event.ports;
          if (event.origin !== hostOrigin || event.source !== parent || message?.type !== 'channel' || !port) return;
          port.addEventListener('message', event => {
            const input = event.data;
            if (input?.type !== 'configure' || input.fileOffers !== 1) return;
            window.offerVerifiedProbe = (name, bytes) => port.postMessage({
              protocol: input.protocol, session: input.session, instance: input.instance,
              generation: input.generation, type: 'file.offer', name, file: new Blob([bytes]),
            });
          });
        });
      }, host);
    }
    const intercepted = [];
    const unexpected = [];
    const servedWidgetAssets = new Map();
    const reviewerPath = new RegExp('^/api/v[234]/canister/' + reviewer + '/(query|read_state)$');
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() === 'GET' && !url.search) {
        const asset = (url.origin === host ? dashboard : url.origin === widget ? inspector : null)
          ?.responses.get(url.pathname);
        if (asset) {
          if (url.origin === widget) {
            servedWidgetAssets.set(url.pathname, (servedWidgetAssets.get(url.pathname) ?? 0) + 1);
          }
          return route.fulfill(asset);
        }
      }
      const method = url.origin === 'https://icp-api.io' && reviewerPath.exec(url.pathname)?.[1];
      if (method && request.method() === 'POST' && !url.search) {
        const envelope = Cbor.decode(new Uint8Array(request.postDataBuffer()));
        intercepted.push(method === 'query' ? envelope.content.method_name : envelope.content.request_type);
      } else {
        unexpected.push(request.url());
      }
      // Verify the production transport without making a mainnet request.
      return route.abort('blockedbyclient');
    });
    await page.goto(host);
    const frame = page.frameLocator('iframe[title="Proposal overview"]');
    await frame.getByRole('heading', { name: 'NNS proposals' }).waitFor();
    await page.getByText('Connected', { exact: true }).waitFor({ state: 'attached' });
    const iframe = page.locator('iframe[title="Proposal overview"]');
    assert.equal(await iframe.getAttribute('src'), widget + '/proposals');
    assert.equal(await iframe.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-downloads');
    await frame.locator('.catalogue-tools > summary').click();
    await frame.getByText('Public proposals awaiting a decision or accepting votes. '
      + 'Proposals ineligible for voting rewards are excluded.', { exact: true }).waitFor();
    await frame.getByText('The proposal list could not be verified.', { exact: true }).waitFor();
    assert.ok(intercepted.includes('prepared_catalogue'));
    assert.ok(intercepted.every(method => ['prepared_catalogue', 'read_state'].includes(method)));
    assert.ok(inspector.preloaded.every(path => servedWidgetAssets.get(path) === 1));
    if (inspector.deferred.length) {
      assert.ok(inspector.deferred.every(path => !servedWidgetAssets.has(path)));
      await frame.getByText('Saved reviews', { exact: true }).click();
      await frame.getByText('No reviews have been saved in this widget origin and browser profile.', { exact: true }).waitFor();
      assert.ok(inspector.deferred.some(path => servedWidgetAssets.has(path)),
        'Opening Saved reviews loads the certified review code; the result teaser can remain deferred.');
    }
    const downloadProbe = usingFirefox && await verifyFirefoxBlobDownloadPolicy(page, frame, inspector, dashboard);
    assert.deepEqual(unexpected, []);
    await page.close();
    const migration = await verifySavedDashboardMigration(browser, previous, dashboard, inspector);
    const fleet = trackerId && await verifyIndependentFleet(browser, dashboard, inspector, fleetSession);
    console.log(JSON.stringify({ inspector: inspector.observed, host: dashboard.observed, intercepted, migration, fleet,
      ...(usingFirefox && { downloadProbe }) }, null, 2));
  } finally {
    await browser.close();
  }
}

async function verifyFirefoxBlobDownloadPolicy(page, frame, inspector, dashboard) {
  const parentPolicy = dashboard.responses.get('/').headers['content-security-policy'];
  const childPolicy = inspector.responses.get('/proposals').headers['content-security-policy'];
  const frameSources = parentPolicy.split('; ').find(directive => directive.startsWith('frame-src ')).split(' ');
  assert.deepEqual(frameSources, ['frame-src', 'https://*.icp.net']);
  assert.ok(childPolicy.split('; ').includes('frame-ancestors ' + host));
  const name = 'prepared-download-probe.txt';
  const bytes = 'Disposable bytes from the certified Inspector document.';
  const addControl = (body, { name, bytes }) => {
    const button = document.createElement('button');
    button.textContent = 'Save download probe';
    button.addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([bytes], { type: 'text/plain' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    body.prepend(button);
  };
  await page.evaluate(() => {
    window.preparedDownloadViolation = null;
    document.addEventListener('securitypolicyviolation', event => {
      if (event.effectiveDirective === 'frame-src' && event.blockedURI.startsWith('blob')) {
        window.preparedDownloadViolation = { directive: event.effectiveDirective, blockedURI: event.blockedURI };
      }
    });
  });
  await frame.locator('body').evaluate(addControl, { name, bytes });
  const downloads = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  await frame.getByRole('button', { name: 'Save download probe', exact: true }).click();
  const violation = await (await page.waitForFunction(() => window.preparedDownloadViolation)).jsonValue();
  assert.deepEqual(downloads, []);

  await frame.locator('body').evaluate((_, { name, bytes }) => window.offerVerifiedProbe(name, bytes), { name, bytes });
  const save = page.getByRole('button', { name: 'Save file', exact: true });
  await save.waitFor();
  assert.deepEqual(downloads, [], 'The verified widget offer did not download by itself.');
  const [hostDownload] = await Promise.all([page.waitForEvent('download'), save.click()]);
  assert.equal(hostDownload.suggestedFilename(), name);
  assert.equal(await readFile(await hostDownload.path(), 'utf8'), bytes);

  await page.goto(widget + '/proposals');
  await page.locator('body').evaluate(addControl, { name, bytes });
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Save download probe', exact: true }).click(),
  ]);
  assert.equal(download.suggestedFilename(), name);
  assert.equal(await readFile(await download.path(), 'utf8'), bytes);
  assert.deepEqual(downloads, [name, name]);
  return { browser: page.context().browser().version(), parentPolicy, childPolicy, violation,
    hostDownloadBytes: Buffer.byteLength(bytes), directDownloadBytes: Buffer.byteLength(bytes) };
}

async function verifyIndependentFleet(browser, candidate, inspector, sessionSeconds) {
  const graph = process.env.PREPARED_JUPITER_ASSET_GRAPH;
  assert.ok(graph, 'Set PREPARED_JUPITER_ASSET_GRAPH to the recorded tracker graph.');
  const tracker = await verifyPreparedTrackerGateway(canister(trackerId), host, time, graph);
  const entry = candidate.catalogue.widgets.find(widget => widget.definition === 'jupiter-memo-tracker');
  const fleet = candidate.catalogue.dashboard.views.find(view => view.id === 'canister-fleet');
  const page = await browser.newPage({ viewport: sessionSeconds ? null : { width: 390, height: 850 } });
  const blocked = new Set();
  const blockedAssets = new Set();
  const routes = sessionSeconds ? page.context() : page;
  await routes.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET') {
      const assets = url.origin === host ? candidate.responses : url.origin === widget ? inspector.responses
        : url.origin === entry.origin ? tracker.responses : null;
      const asset = assets?.get(url.pathname + url.search);
      if (asset) return route.fulfill(asset);
      if (!url.pathname.startsWith('/api/')) blockedAssets.add(url.href);
    }
    blocked.add(request.method() + ' ' + url.origin + url.pathname);
    return route.abort('blockedbyclient');
  });
  try {
    await page.goto(host);
    const overview = page.frameLocator('iframe[title="Proposal overview"]');
    await overview.getByText('The proposal list could not be verified.', { exact: true }).waitFor();
    if (sessionSeconds) {
      console.log('Facilitated fleet session ready. Mainnet queries are blocked. Close the browser to end the session.');
      await waitForFixtureSession(page, sessionSeconds);
      return { certifiedTrackerAssets: tracker.observed, blocked: [...blocked], facilitated: true };
    }
    await openWorkspace(page);
    const overviewFrame = page.locator('iframe[title="Proposal overview"]');
    await overviewFrame.evaluate(node => { node.dataset.retained = 'overview'; });
    const views = page.getByRole('navigation', { name: 'Views' });
    await views.getByRole('button', { name: fleet.title, exact: true }).click();
    const subjects = await Promise.all(fleet.widgets.map(async widget => {
      const frame = page.frameLocator('iframe[title="' + widget.title + '"]');
      const article = page.getByRole('article').filter({ has: page.getByRole('heading', { name: widget.title, exact: true }) });
      await article.getByText('Connected', { exact: true }).waitFor({ state: 'attached' });
      await frame.getByText('Balance history unavailable. Expand to retry.', { exact: true }).waitFor();
      const subject = await frame.locator('#tracker-principal-input').inputValue();
      assert.equal(subject, widget.configuration.value.initial);
      return subject;
    }));
    assert.equal(new Set(subjects).size, 7);
    const selected = fleet.widgets[0];
    const selectedFrame = page.locator('iframe[title="' + selected.title + '"]');
    const selectedDocument = selectedFrame.contentFrame();
    await selectedFrame.evaluate(node => { node.dataset.retained = 'tracker'; });
    const expand = page.getByRole('button', { name: 'Expand ' + selected.title, exact: true });
    await expand.press('Enter');
    await selectedDocument.locator('#tracker-full').waitFor();
    assert.equal(await selectedDocument.getByRole('textbox', { name: 'Canister principal' }).inputValue(),
      selected.configuration.value.initial);
    await page.getByRole('button', { name: 'Return to gallery from ' + selected.title, exact: true }).press('Enter');
    assert.equal(await selectedFrame.getAttribute('data-retained'), 'tracker');
    assert.equal(await expand.evaluate(button => button === document.activeElement), true);
    assert.equal(await page.locator('html').evaluate(html => html.scrollWidth > html.clientWidth), false);
    await views.getByRole('button', { name: 'Proposal overview', exact: true }).click();
    await overview.getByRole('heading', { name: 'NNS proposals' }).waitFor();
    assert.equal(await overviewFrame.getAttribute('data-retained'), 'overview');
    assert.deepEqual([...blockedAssets], []);
    return { certifiedTrackerAssets: tracker.observed, subjects, blocked: [...blocked] };
  } finally {
    await page.close();
  }
}

async function verifySavedDashboardMigration(browser, previous, candidate, inspector) {
  const page = await browser.newPage({ viewport: { width: 390, height: 850 } });
  let hostAssets = previous.responses;
  const original = previous.catalogue.dashboard;
  const views = ['canister-tracker-demo', 'firewall-review'].map(id => original.views.find(view => view.id === id));
  assert.ok(views.every(Boolean));
  const title = 'My saved reviews and fleet';
  const dashboard = { ...original, title, views };
  const priorEntries = views.flatMap(view => view.widgets)
    .map(widget => previous.catalogue.widgets.find(entry => entry.definition === widget.definition));
  const widgetRoutes = new Set(priorEntries.map(entry => entry.origin + entry.path));
  const fleet = views[0];
  const fleetFrame = page.locator('iframe[title="' + fleet.widgets[0].title + '"]');
  const fleetEntry = priorEntries.find(entry => entry.definition === fleet.widgets[0].definition);
  const fleetDocument = fleetFrame.contentFrame().getByRole('heading', { name: 'Independent widget fixture' });
  await page.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET' && !url.search) {
      const asset = (url.origin === host ? hostAssets : url.origin === widget ? inspector.responses : null)
        ?.get(url.pathname);
      if (asset) return route.fulfill(asset);
      if (request.resourceType() === 'document' && widgetRoutes.has(request.url())) {
        // This test checks host document navigation. These widgets keep their
        // separate runtime and source coverage in their own rehearsals.
        return route.fulfill({ contentType: 'text/html', body: '<h1>Independent widget fixture</h1>' });
      }
    }
    return route.abort('blockedbyclient');
  });
  try {
    await page.goto(host);
    await openWorkspace(page);
    await page.getByRole('button', { name: 'Edit dashboard' }).click();
    await page.getByLabel('Import dashboard').setInputFiles({
      name: 'custom-dashboard.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(dashboard)),
    });
    const chooser = () => page.getByRole('combobox', { name: 'Dashboard', exact: true });
    await chooser().getByRole('option', { name: title, exact: true }).waitFor({ state: 'attached' });
    const id = await chooser().inputValue();
    assert.notEqual(id, original.id);
    await fleetDocument.waitFor();
    const firewall = () => page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: views[1].title, exact: true });
    await firewall().click();
    await page.getByRole('button', { name: 'Save dashboard' }).click();
    await page.getByText('Dashboard saved in this browser.', { exact: true }).waitFor();
    const stored = () => page.evaluate(id => localStorage.getItem('network-nexus.dashboard.v1.' + id), id);
    const bytes = await stored();
    const saved = JSON.parse(bytes);
    const savedFirewall = saved.views.find(view => view.id === 'firewall-review');
    assert.equal(saved.title, title);
    assert.equal(saved.revision, 1);
    assert.deepEqual(savedFirewall.bindings, views[1].bindings);
    assert.deepEqual(savedFirewall.widgets[0].configuration, views[1].widgets[0].configuration);

    hostAssets = candidate.responses;
    await page.reload();
    await firewall().waitFor();
    assert.equal(await firewall().getAttribute('aria-pressed'), 'true');
    assert.equal(await chooser().inputValue(), id);
    assert.equal(await stored(), bytes);
    await page.getByRole('button', { name: 'Open prepared example' }).click();
    await page.frameLocator('iframe[title="Proposal overview"]').getByRole('heading', { name: 'NNS proposals' }).waitFor();
    await openWorkspace(page);
    assert.notEqual(await chooser().inputValue(), id);
    assert.equal(await stored(), bytes);
    page.once('dialog', dialog => dialog.accept());
    await chooser().selectOption(id);
    assert.equal(await firewall().getAttribute('aria-pressed'), 'true');
    assert.equal(await stored(), bytes);

    await page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name: fleet.title, exact: true }).click();
    await fleetDocument.waitFor();
    assert.equal(await fleetFrame.getAttribute('src'), fleetEntry.origin + fleetEntry.path);
    assert.equal(await stored(), bytes);
    return { priorViews: original.views.length, customViews: saved.views.length,
      preservedRevision: saved.revision, preservedBytes: Buffer.byteLength(bytes), restoredView: savedFirewall.id,
      fleetFrame: fleetEntry.definition };
  } finally {
    await page.close();
  }
}
