import { boundaryMapProfile, hasBoundaryProfile } from './boundary-scope.js';
import { readBoundaryMapScene, readMapScene } from './composed-scope.js';
import { nodeMap } from './map-interaction.js';
import { number } from './view.js';
import { acceptNexusHost } from './widget-frame.js';

const host = document.querySelector('main');
const status = document.querySelector('#map-widget-status');
let map, kind, domain;
acceptNexusHost(EMBED_WIDGET.host, ({ scene }) => {
  try {
    if (scene?.kind !== 'ready') {
      clear(scene?.reason ?? 'Waiting for resolved map evidence.');
      return;
    }
    const value = hasBoundaryProfile(scene, boundaryMapProfile) ? readBoundaryMapScene(scene) : readMapScene(scene);
    if (kind !== value.kind || domain !== value.pool) {
      map?.dispose();
      kind = value.kind;
      domain = value.pool;
      map = nodeMap({ existing: kind === 'existing', membershipLabel: domain ? 'Registered Boundary roles' : undefined });
      host.replaceChildren(status, map.section);
    }
    status.textContent = value.label + ' · Registry ' + number(BigInt(value.registryVersion));
    map.update({ key: [value.pool ?? value.subnet, value.kind, scene.revision].join('/'), members: value.members, countries: value.countries });
  } catch (error) {
    clear(error.message);
  }
});

function clear(message) {
  map?.dispose();
  map = kind = undefined;
  host.replaceChildren(status);
  status.textContent = message;
}
