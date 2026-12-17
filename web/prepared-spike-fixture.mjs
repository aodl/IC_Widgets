import { IDL } from '@icp-sdk/core/candid';
import { connectPrepared, preparedRead } from './prepared-spike-catalogue.mjs';
import { mountPreparedOverview } from './prepared-spike-page.mjs';
import { acceptNexusHost } from './src/widget-frame.js';

fetch('/fixture.json').then(reply => reply.json())
  .then(async config => {
    if (config.widgetHost) acceptNexusHost(config.widgetHost, () => {}, { fileOffers: true });
    const connection = await connectPrepared({ ...config, rootKey: Uint8Array.from(config.rootKey) });
    if (!config.evictionReplay) return { connection, preview: config.preview };
    const file = await fetch('/before-eviction.didbin');
    const [catalogue, result] = IDL.decode([preparedRead, preparedRead], await file.arrayBuffer());
    let listings = 0;
    let opens = 0;
    // The first open sees the eviction. Later opens replay the same signed reply.
    return { preview: false, connection: {
      ...connection,
      catalogue: () => ++listings === 1 ? catalogue : connection.catalogue(),
      result: (id, revision) => ++opens === 1 ? connection.result(id, revision) : result,
    } };
  })
  .then(({ connection, preview }) => mountPreparedOverview(connection, { preview }))
  .catch(() => { document.querySelector('#status').textContent = 'Prepared results could not be verified.'; });
