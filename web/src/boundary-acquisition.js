import { result, liveError } from './client.js';
import { evidenceJSON } from './review-diagnosis.js';
import { readCases, writeCaseRows } from './review-case-store.js';
import { onDemandRequest } from './on-demand-request.js';
import { hex, option } from './view.js';

export async function acquireBoundary(call, active, ids, { legacy, waiting, checkpoint } = {}) {
  const requested = ids.map(BigInt);
  if (legacy) return call(active, client => client.api_boundary_review(requested));
  if (!ids.length) return onDemandRequest(call, active, client => client.api_boundary_review(requested), waiting);
  const key = 'boundary-before/' + ids.join('/');
  let saved = (await readCases()).find(row => row.key === key);
  if (!active()) return;
  if (!saved) {
    const response = await onDemandRequest(call, active, client => client.capture_boundary_baseline(requested), waiting);
    if (!active() || !response) return;
    const acquired = result(response);
    if ('Err' in acquired.outcome) throw new Error(liveError(acquired.outcome.Err));
    const reference = option(acquired.outcome.Ok);
    if (!reference) return onDemandRequest(call, active, client => client.api_boundary_review(requested), waiting);
    const evidence = evidenceJSON(reference);
    saved = { key, id: hex(reference.id), ids, registry: String(reference.registry_version), evidence,
      bytes: new TextEncoder().encode(evidence).length };
    await writeCaseRows(saved);
  }
  if (!active()) return;
  checkpoint?.(saved.registry);
  const id = Uint8Array.from(saved.id.match(/../g), byte => parseInt(byte, 16));
  const reply = await onDemandRequest(call, active, client => client.resume_boundary_review(id), waiting);
  if (!active() || !reply) return;
  const accepted = result(reply).outcome.Ok;
  if (accepted && (String(option(accepted.pool)?.registry_version) !== saved.registry
      || accepted.proposals.map(row => String(row.evidence.id)).join('/') !== ids.join('/'))) {
    throw new Error('Boundary review does not match the retained checkpoint scope.');
  }
  return reply;
}
