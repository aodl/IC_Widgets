import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const hostFiles = new Set(['index.html', 'app.js', 'storage.js', 'composition.js', 'presentation.js', 'bridge.js', 'styles.css']);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };

export function nexusFixtureCatalogue({ definition, title, origin, id, dashboardTitle, downloads = false }) {
  const entry = { definition, title, configuration: { version: 1, value: {} }, inputs: [], outputs: [] };
  const overview = {
    id: 'overview', title, layout: 'stack', inputs: [], bindings: [],
    widgets: [{ ...entry, id: 'overview-widget' }],
  };
  const independent = { ...overview, id: 'independent', title: 'Other workspace', widgets: [] };
  return {
    widgets: [{ ...entry, origin, path: '/embed', ...(downloads && { downloads: true }) }],
    dashboard: { id, title: dashboardTitle, version: 1, revision: 0, views: [overview, independent] },
  };
}

export async function nexusFixtureAsset(root, path) {
  const name = path === '/' ? 'index.html' : path.slice(1);
  if (!hostFiles.has(name)) return undefined;
  const body = await readFile(resolve(root, 'web', name));
  return { body, contentType: types[name.split('.').at(-1)] };
}
