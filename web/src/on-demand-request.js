export const onDemandBusy = 'another on-demand request is running';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function onDemandRequest(call, active, request, waiting, sleep = delay) {
  let reply = await call(active, request);
  if (!active() || reply?.Err !== onDemandBusy) return reply;
  waiting?.();
  // The guard expires after at most 120 seconds. Poll only the lightweight busy
  // query, retrying the actual request once. Abandon superseded selections.
  for (let tick = 0; tick < 26 && active(); tick++) {
    await sleep(5000);
    if (!active()) return;
    const running = await call(active, client => client.boundary_request_busy());
    if (running === false && active()) {
      reply = await call(active, request);
      break;
    }
  }
  return active() ? reply : undefined;
}
