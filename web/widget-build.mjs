import { createHash } from 'node:crypto';
import { Principal } from '@icp-sdk/core/principal';
import { activitySubjectPort } from './src/view-inputs.js';
import { protocol } from './src/widget-frame.js';

export function widgetBuild() {
  const view = process.env.IC_WIDGET_EMBED_VIEW;
  const host = process.env.IC_WIDGET_HOST_ORIGIN;
  if (!view && !host) return null;
  if (!['proposal', 'subnet', 'map', 'performance', 'activity', 'inspector'].includes(view) || !host) throw new Error('Select a widget embed view and its exact Nexus host origin.');
  const url = new URL(host);
  const mainnet = url.protocol === 'https:' && /^[a-z2-7-]+\.icp\.net$/.test(url.hostname) && !url.port;
  const local = process.env.DFX_NETWORK === 'local' && url.protocol === 'http:' && !!url.port
    && /^[a-z2-7-]+\.localhost$/.test(url.hostname);
  if (url.origin !== host || (!mainnet && !local)) throw new Error('Use an exact certified IC host origin.');
  return { view, host };
}


export function activityPublication(widget, template, publisher = process.env.IC_WIDGET_PUBLISHER_CANISTER_ID) {
  if (publisher === undefined) return {};
  if (widget?.view !== 'activity') throw new Error('Descriptor publication is defined for Subnet Activity only.');
  const principal = Principal.fromText(publisher);
  if (!publisher || principal.toText() !== publisher || principal.toUint8Array().at(-1) !== 1) {
    throw new Error('Use the assigned canonical publisher canister principal.');
  }
  if (new URL(widget.host).protocol !== 'https:') throw new Error('Publish with a certified host origin.');
  const title = /<title>([^<]+) \| IC Widgets<\/title>/.exec(template)?.[1];
  if (!title) throw new Error('Activity HTML requires its widget title.');
  const widgetId = widget.view;
  const descriptor = {
    schemaVersion: 1, widgetId, version: '1.0.0', title,
    origin: 'https://' + publisher + '.icp.net', entryPath: '/embed', protocol,
    embeddingOrigins: [widget.host], inputs: [], outputs: [activitySubjectPort],
    configuration: { version: 1, schema: { type: 'object', properties: {} }, defaults: {} },
    requestedCapabilities: [],
  };
  const path = '/.well-known/network-nexus-widgets/' + widgetId + '.json';
  const bytes = JSON.stringify(descriptor, null, 2) + '\n';
  const index = { schemaVersion: 1, publisher, widgets: [{
    widgetId, path, sha256: createHash('sha256').update(bytes).digest('hex'),
  }] };
  return {
    '.well-known/network-nexus-widgets.json': JSON.stringify(index, null, 2) + '\n',
    [path.slice(1)]: bytes,
  };
}
