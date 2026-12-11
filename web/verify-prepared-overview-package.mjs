import assert from 'node:assert/strict';
import { Cbor } from '@icp-sdk/core/agent';
import { verifyPreparedHostGateway, verifyPreparedOverviewGateway, verifyPreparedOverviewRollback } from './verify-embedded-frontend.mjs';

const [gateway, frontend, nexus, reviewer, host, widget, mode, replicaTime] = process.argv.slice(2);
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
    console.log(JSON.stringify({ inspector: inspector.observed, host: dashboard.observed, intercepted }, null, 2));
  } finally {
    await browser.close();
  }
}
