import { connectPrepared } from './prepared-spike-client.mjs';
import { mountPreparedOverview } from './prepared-spike-page.mjs';

fetch('/fixture.json').then(reply => reply.json())
  .then(config => connectPrepared({ ...config, rootKey: Uint8Array.from(config.rootKey) }))
  .then(mountPreparedOverview)
  .catch(() => { document.querySelector('#status').textContent = 'Prepared results could not be verified.'; });
