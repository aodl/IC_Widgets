import { readFileSync } from 'node:fs';

const [basePath, nodeOrigin, subnetOrigin, subnet] = process.argv.slice(2);
if (!basePath || !nodeOrigin || !subnetOrigin || process.argv.length > 6) {
  throw new Error('Usage: node scripts/compose-node-catalogue.mjs BASE|- NODE_ORIGIN SUBNET_ORIGIN [SUBNET]');
}

function trustedOrigin(value) {
  const url = new URL(value);
  const local = process.env.DFX_NETWORK === 'local' && url.protocol === 'http:' && url.port
    && /^[a-z2-7-]+\.localhost$/.test(url.hostname);
  const certified = url.protocol === 'https:' && !url.port && /^[a-z2-7-]+\.icp\.net$/.test(url.hostname);
  if (value !== url.origin || (!certified && !local)) throw new Error('A certified widget origin is required.');
  return value;
}

const port = (id, profile) => ({ id, profile: { id: 'urn:ic-widgets:' + profile, major: 1 } });
const subnetInput = port('subnet', 'subnet');
const nodeEvidence = port('node', 'node-evidence');
const catalogue = basePath === '-'
  ? { widgets: [], dashboard: { version: 1, id: 'node', title: 'Node evidence', revision: 0, views: [] } }
  : JSON.parse(readFileSync(basePath, 'utf8'));
const widgets = [{
  definition: 'resolved-subnet',
  title: 'Subnet Details',
  origin: trustedOrigin(subnetOrigin),
  path: '/embed',
  configuration: { version: 1, value: { nodeDetails: 1 } },
  inputs: [subnetInput],
  outputs: [port('scene', 'map-scene'), port('filter', 'node-filter'), nodeEvidence],
}, {
  definition: 'node-details',
  title: 'Node Details',
  origin: trustedOrigin(nodeOrigin),
  path: '/embed',
  configuration: { version: 1, value: {} },
  inputs: [nodeEvidence],
  outputs: [],
}];
if (nodeOrigin === subnetOrigin) throw new Error('Use the separate qualified widget entry origins.');
if (catalogue.widgets.some(existing => widgets.some(widget => widget.definition === existing.definition))
    || catalogue.dashboard.views.some(view => view.id === 'node-evidence')) {
  throw new Error('The catalogue already contains the Node/Subnet composition.');
}

catalogue.widgets.push(...widgets);
catalogue.dashboard.views.push({
  id: 'node-evidence',
  title: 'Node evidence',
  layout: 'two-column',
  inputs: [subnet ? { ...subnetInput, value: subnet } : subnetInput],
  widgets: widgets.map(({ origin, path, ...widget }) => ({ ...widget, id: widget.definition })),
  bindings: [
    { from: { input: 'subnet' }, to: { widget: 'resolved-subnet', port: 'subnet' } },
    { from: { widget: 'resolved-subnet', port: 'node' }, to: { widget: 'node-details', port: 'node' } },
  ],
});
process.stdout.write(JSON.stringify(catalogue, null, 2) + '\n');
