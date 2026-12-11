import { IDL } from '@icp-sdk/core/candid';
import { connectPrepared, preparedRead } from './prepared-spike-catalogue.mjs';
import { mountPreparedOverview } from './prepared-spike-page.mjs';

fetch('/fixture.json').then(reply => reply.json())
  .then(async config => {
    const connection = await connectPrepared({ ...config, rootKey: Uint8Array.from(config.rootKey) });
    if (!config.evictionReplay) return connection;
    const file = await fetch('/before-eviction.didbin');
    const [catalogue, result] = IDL.decode([preparedRead, preparedRead], await file.arrayBuffer());
    let listings = 0;
    let opens = 0;
    // Model both sides of an eviction race with the actual signed replies.
    return {
      ...connection,
      catalogue: () => ++listings === 1 ? catalogue : connection.catalogue(),
      result: (id, revision) => ++opens === 2 ? result : connection.result(id, revision),
    };
  })
  .then(mountPreparedOverview)
  .catch(() => { document.querySelector('#status').textContent = 'Prepared results could not be verified.'; });
