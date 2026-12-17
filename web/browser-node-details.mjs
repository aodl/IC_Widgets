import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Cbor } from '@icp-sdk/core/agent';
import { Principal } from '@icp-sdk/core/principal';
import { localCanisters, verifyEmbeddedGateway, verifyWidgetRoute, verifyPreparedHostGateway } from './verify-embedded-frontend.mjs';

const [project, out] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const [node, subnet, nexus] = await Promise.all(['nx_node', 'nx_subnet', 'nx_host'].map(name => localCanisters(project, name)));
const certified = await Promise.all(['nx_node', 'nx_subnet'].map(name => verifyEmbeddedGateway(project, name)));
const framed = await Promise.all([node, subnet].map(view => verifyWidgetRoute(view, nexus.origin, '/embed')));
const certifiedHost = await verifyPreparedHostGateway(nexus, node.origin, undefined, { previous: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
const candidate = Uint8Array.from({ length: 29 }, (__, index) => index === 0 ? 0 : index === 1 ? 1 : index === 28 ? 2 : 21);
const id = Principal.fromUint8Array(candidate).toText();
const subnetId = Principal.fromUint8Array(Uint8Array.from({ length: 29 },
  (_, index) => index < 2 ? 0 : index === 28 ? 2 : 22)).toText();
const allowed = new Set([node.origin, subnet.origin, nexus.origin]);
const ingress = [];
const errors = [];
const foreign = [];
let hold;
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (!allowed.has(url.origin)) {
      foreign.push(url.href);
      return route.abort('blockedbyclient');
    }
    if (url.pathname.endsWith('/call')) {
      const method = Cbor.decode(new Uint8Array(request.postDataBuffer())).content.method_name;
      ingress.push({ origin: url.origin, method });
      if (hold && method === 'node_details_on_demand') {
        const pending = hold;
        hold = undefined;
        pending.arrived();
        await pending.release;
      }
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('console', message => { if (message.type() === 'error') console.error(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(node.origin);
  const csp = await response.headerValue('content-security-policy');
  assert.ok(csp.endsWith('frame-ancestors ' + nexus.origin));
  const input = page.getByLabel('Node principal', { exact: true }).first();
  await input.fill('aaaaa-aa');
  await page.getByRole('button', { name: 'Look up current node' }).click();
  await page.getByText('Enter a valid node principal.').waitFor();
  assert.equal(ingress.length, 0);
  await input.fill(id);
  await page.getByRole('button', { name: 'Look up current node' }).click();
  await page.getByText('Assignment not established by the supplied evidence.').waitFor();
  await page.screenshot({ path: join(out, '390-independent.png') });
  await page.getByRole('button', { name: 'Check full assignment' }).click();
  await page.getByText('Observed consensus subnet', { exact: false }).waitFor();
  assert.equal(ingress.filter(call => call.method === 'node_details_on_demand').length, 2);

  const anotherId = Principal.fromUint8Array(Uint8Array.from(candidate, (part, index) => index === 1 ? 2 : part)).toText();
  let release;
  const arrived = new Promise(resolve => {
    hold = { arrived: resolve, release: new Promise(resume => { release = resume; }) };
  });
  await input.fill(id);
  await page.getByRole('button', { name: 'Look up current node' }).click();
  await arrived;
  await page.getByText('Reading current Registry evidence…', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Look up current node' }).isEnabled(), false);
  await input.fill(anotherId);
  await page.getByRole('button', { name: 'Look up current node' }).click();
  release();
  await page.locator('.node-evidence input').waitFor();
  assert.equal(await page.locator('.node-evidence input').inputValue(), anotherId);

  await page.goto(subnet.origin);
  const subnetInput = page.getByLabel('Subnet principal', { exact: true }).first();
  await subnetInput.fill('aaaaa-aa');
  await page.getByRole('button', { name: 'Load subnet', exact: true }).click();
  await page.getByText('Enter a subnet principal.', { exact: true }).waitFor();
  assert.equal(ingress.filter(call => call.method === 'subnet_snapshot_on_demand').length, 0);
  const beforeBrowse = ingress.length;
  if (process.env.EXPECT_SUBNET_LIST === '1') {
    await subnetInput.fill('');
    await page.getByRole('button', { name: 'Browse registered subnets', exact: true }).click();
    const list = page.getByLabel('Registered subnet', { exact: true });
    await list.waitFor();
    await page.getByText(/^98 listed subnets · Registry 104 · Observed /).waitFor();
    assert.equal(await list.locator('option').count(), 99);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(ingress.slice(beforeBrowse).map(call => call.method), ['listed_subnets_on_demand']);
    await page.screenshot({ path: join(out, '390-registered-subnet-picker.png') });
    await list.selectOption(subnetId);
    assert.equal(await subnetInput.inputValue(), subnetId);
    assert.deepEqual(ingress.slice(beforeBrowse).map(call => call.method), ['listed_subnets_on_demand']);
  } else {
    await subnetInput.fill(subnetId);
  }
  await page.getByRole('button', { name: 'Load subnet', exact: true }).click();
  await page.getByText('Subnet loaded.', { exact: true }).waitFor();
  if (process.env.EXPECT_REGISTERED_TOPOLOGY === '1') {
    const beforeDisclosure = ingress.length;
    await page.getByText('Registered decentralisation', { exact: true }).click();
    assert.equal(await page.locator('.topology-dimension h4').first().innerText(), 'Providers');
    await page.getByText('Largest share', { exact: true }).first().waitFor();
    await page.screenshot({ path: join(out, '390-registered-topology.png') });
    const pairs = page.getByText('0 of 78 registered pairs · known pairs only.', { exact: true });
    assert.equal(await pairs.isVisible(), false);
    await page.getByText('Distances between registered node locations', { exact: true }).click();
    await pairs.waitFor();
    assert.equal(ingress.length, beforeDisclosure);
  }
  await page.screenshot({ path: join(out, '390-direct-subnet.png') });

  await page.setViewportSize({ width: 1280, height: 920 });
  await page.goto(nexus.origin);
  const producer = page.frameLocator('iframe[title="Subnet Details"]:visible');
  const consumer = page.frameLocator('iframe[title="Node Details"]:visible');
  const choose = producer.getByLabel('Node', { exact: true });
  await consumer.getByText('Select a node in the subnet roster.', { exact: true }).waitFor();
  await producer.getByText('Inspect a node', { exact: true }).click();
  assert.equal(await producer.getByRole('button', { name: 'Load subnet', exact: true }).isVisible(), false);
  assert.equal(await producer.getByRole('button', { name: 'Browse registered subnets', exact: true }).isVisible(), false);
  assert.equal(await consumer.getByRole('heading', { name: 'Node Details' }).count(), 0);
  assert.equal(ingress.filter(call => call.method === 'subnet_snapshot_on_demand').length, 2);
  const before = ingress.length;
  await choose.selectOption(id);
  await consumer.getByText('Observed consensus subnet', { exact: false }).waitFor();
  assert.equal(await consumer.locator('.node-evidence input').inputValue(), id);
  assert.equal(await producer.locator('.node-evidence').count(), 0);
  assert.equal(await consumer.getByRole('button', { name: 'Look up current node' }).count(), 0);
  await choose.selectOption({ index: 2 });
  const nextId = await choose.inputValue();
  assert.notEqual(nextId, id);
  await consumer.locator('.node-evidence input').waitFor();
  for (let attempt = 0; attempt < 20; attempt++) {
    if (await consumer.locator('.node-evidence input').inputValue() === nextId) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(await consumer.locator('.node-evidence input').inputValue(), nextId);
  await choose.selectOption('');
  await consumer.getByText('Select a node in the subnet roster.', { exact: true }).waitFor();
  assert.equal(await consumer.locator('.node-evidence').count(), 0);
  await choose.selectOption(id);
  await consumer.getByText('Observed consensus subnet', { exact: false }).waitFor();
  await page.screenshot({ path: join(out, '1280-connected.png') });
  await page.setViewportSize({ width: 390, height: 900 });
  const nodeFrame = page.locator('iframe[title="Node Details"]');
  await nodeFrame.evaluate(frame => frame.scrollIntoView({ block: 'start', behavior: 'instant' }));
  assert.equal(await consumer.locator('.node-evidence input').inputValue(), id);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const card = await consumer.locator('.node-evidence').boundingBox();
  assert.ok(card && card.y >= 0 && card.y + Math.min(card.height, 500) <= 900);
  await page.screenshot({ path: join(out, '390-connected.png') });
  assert.equal(ingress.length - before, 0);
  assert.equal(await page.locator('iframe').count(), 2);
  await page.setViewportSize({ width: 1280, height: 920 });
  await page.getByRole('button', { name: 'Direct subnet', exact: true }).click();
  const directInput = producer.getByLabel('Subnet principal', { exact: true }).first();
  if (process.env.EXPECT_SUBNET_LIST === '1') {
    const beforeBrowse = ingress.length;
    await producer.getByRole('button', { name: 'Browse registered subnets', exact: true }).click();
    const list = producer.getByLabel('Registered subnet', { exact: true });
    await list.selectOption(subnetId);
    assert.deepEqual(ingress.slice(beforeBrowse).map(call => call.method), ['listed_subnets_on_demand']);
    assert.equal(await directInput.inputValue(), subnetId);
  } else {
    await directInput.fill(subnetId);
  }
  const beforeManual = ingress.length;
  await directInput.press('Enter');
  await producer.getByText('Subnet loaded.', { exact: true }).waitFor();
  if (process.env.EXPECT_REGISTERED_TOPOLOGY === '1') {
    await producer.getByText('Registered decentralisation', { exact: true }).click();
    assert.equal(await producer.locator('.topology-dimension h4').first().innerText(), 'Providers');
    assert.equal(await producer.getByText('0 of 78 registered pairs · known pairs only.', { exact: true }).isVisible(), false);
    await page.screenshot({ path: join(out, '1280-registered-topology.png') });
  }
  await producer.getByText('Inspect a node', { exact: true }).click();
  await choose.selectOption(id);
  await consumer.getByText('Observed consensus subnet', { exact: false }).waitFor();
  assert.deepEqual(ingress.slice(beforeManual).map(call => call.method), ['subnet_snapshot_on_demand']);
  await page.screenshot({ path: join(out, '1280-direct-subnet.png') });
  assert.deepEqual(foreign, []);
  assert.deepEqual(errors, []);
  await writeFile(join(out, 'browser.json'), JSON.stringify({ certified, framed, host: certifiedHost.observed, ingress, connectedInspectionUpdates: 0, foreign, errors }, null, 2) + '\n');
} catch (error) {
  for (const context of browser.contexts()) {
    for (const page of context.pages()) {
      console.error(await Promise.all(page.frames().map(async frame => [frame.url(), (await frame.locator('body').innerText({timeout: 1000}).catch(() => '')).slice(0, 1600)])));
    }
  }
  throw error;
} finally {
  await browser.close();
}
