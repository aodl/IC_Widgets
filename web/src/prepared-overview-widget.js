import { connectPrepared } from '../prepared-spike-catalogue.mjs';
import { mountPreparedOverview } from '../prepared-spike-page.mjs';
import { acceptNexusHost } from './widget-frame.js';

acceptNexusHost(EMBED_WIDGET.host, () => {}, { fileOffers: true });
let activityClient;
const discover = async retained => {
  const { connect, liveError, result } = await import('./client.js');
  activityClient ??= connect().catch(error => { activityClient = undefined; throw error; });
  const response = result(await (await activityClient).subnet_activity_overview(retained));
  if ('Err' in response.outcome) throw new Error(liveError(response.outcome.Err));
  return response.outcome.Ok;
};
const host = LOCAL_REPLICA ? location.origin : 'https://icp-api.io';
connectPrepared({ host, canisterId: REVIEWER_ID, local: LOCAL_REPLICA })
  .then(connection => mountPreparedOverview(connection, { preview: true, discover }))
  .catch(() => { document.querySelector('#status').textContent = 'Prepared results could not be verified.'; });
