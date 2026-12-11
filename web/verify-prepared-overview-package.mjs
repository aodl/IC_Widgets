import assert from 'node:assert/strict';
import { Cbor } from '@icp-sdk/core/agent';
import { verifyPreparedHostGateway, verifyPreparedOverviewGateway, verifyPreparedOverviewRollback } from './verify-embedded-frontend.mjs';

const [gateway, frontend, nexus, reviewer, host, widget, mode, replicaTime, previousNexus] = process.argv.slice(2);
const port = new URL(gateway).port;
const time = BigInt(replicaTime);
const canister = frontend => ({ port, origin: 'http://' + frontend + '.localhost:' + port, frontend });
if (mode === 'rollback') {
  console.log(JSON.stringify(await verifyPreparedOverviewRollback(canister(frontend), canister(nexus), time), null, 2));
} else {
  await verifyCandidate();
}

async function verifyCandidate() {
  const inspector = await verifyPreparedOverviewGateway(canister(frontend), host, time);
  const dashboard = await verifyPreparedHostGateway(canister(nexus), widget, time);
  const previous = await verifyPreparedHostGateway(canister(previousNexus), widget, time, { previous: true });
  assert.deepEqual(dashboard.catalogue.dashboard.views.slice(1), previous.catalogue.dashboard.views);
  assert.deepEqual(dashboard.catalogue.widgets.filter(entry => entry.definition !== 'prepared-overview'),
    previous.catalogue.widgets);

  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--no-sandbox', '--disable-background-networking'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 850 } });
    const intercepted = [];
    const unexpected = [];
    const reviewerPath = new RegExp('^/api/v[234]/canister/' + reviewer + '/(query|read_state)$');
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() === 'GET' && !url.search) {
        const asset = (url.origin === host ? dashboard : url.origin === widget ? inspector : null)
          ?.responses.get(url.pathname);
        if (asset) return route.fulfill(asset);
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
    await frame.getByText('The proposal list could not be verified.', { exact: true }).waitFor();
    assert.ok(intercepted.includes('prepared_catalogue'));
    assert.ok(intercepted.every(method => ['prepared_catalogue', 'read_state'].includes(method)));
    assert.deepEqual(unexpected, []);
    const migration = await verifySavedDashboardMigration(browser, previous, dashboard, inspector);
    console.log(JSON.stringify({ inspector: inspector.observed, host: dashboard.observed, intercepted, migration }, null, 2));
  } finally {
    await browser.close();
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
