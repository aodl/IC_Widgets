import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { activityPublication } from '../widget-build.mjs';
import { activitySubjectPort } from '../src/view-inputs.js';
import { protocol } from '../src/widget-frame.js';

const publisher = 'mdoiw-yaaaa-aaaas-am2ca-cai';
const host = 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net';
const widget = { view: 'activity', host };
const template = await readFile(new URL('../activity.html', import.meta.url), 'utf8');

test('Activity publication derives the exact descriptor and binds its bytes in the publisher index', () => {
  const assets = activityPublication(widget, template, publisher);
  const index = JSON.parse(assets['.well-known/network-nexus-widgets.json']);
  const [entry] = index.widgets;
  assert.equal(index.publisher + '/' + entry.widgetId, publisher + '/activity');
  assert.equal(entry.path, '/.well-known/network-nexus-widgets/activity.json');
  const bytes = assets[entry.path.slice(1)];
  assert.equal(entry.sha256, createHash('sha256').update(bytes).digest('hex'));
  assert.deepEqual(JSON.parse(bytes), {
    schemaVersion: 1, widgetId: 'activity', version: '1.0.0', title: 'Subnet Activity',
    origin: 'https://' + publisher + '.icp.net', entryPath: '/embed', protocol,
    embeddingOrigins: [host], inputs: [], outputs: [activitySubjectPort],
    configuration: { version: 1, schema: { type: 'object', properties: {} }, defaults: {} },
    requestedCapabilities: [],
  });
});

test('publication rejects the wrong widget, host or canonical publisher identity', () => {
  assert.deepEqual(activityPublication(null, '', undefined), {});
  assert.throws(() => activityPublication({ view: 'map', host }, template, publisher), /Subnet Activity/);
  assert.throws(() => activityPublication({ view: 'activity', host: 'http://127.0.0.1' }, template, publisher), /certified host/);
  assert.throws(() => activityPublication(widget, template, 'aaaaa-aa'), /canonical publisher/);
});
