import { IDL } from '@icp-sdk/core/candid';
import { boundaryModel } from './boundary-model.js';
import { liveError, result } from './client.js';
import { reviewModel } from './detail-model.js';
import { statements } from './proposer-statement.js';
import { captureCase } from './review-case.js';
import { interactionChecks, reviewCheckSummary } from './review-checks.js';
import { reportSnapshot } from './review-markdown.js';
import { mapLocations } from './review-map.js';
import { createReviewSession, reviewContexts } from './review-session.js';
import { idlFactory } from './reviewer.did.js';
import { hex, option } from './view.js';

const unpack = reply => {
  if (!reply) throw new Error('Capture paused.');
  const evidence = result(reply);
  if ('Err' in evidence.outcome) throw new Error(liveError(evidence.outcome.Err));
  return evidence;
};
const sourceUsage = stages => stages.map(({ response: { usage, receipts } }) => ({
  physicalCalls: usage.calls, logicalReceipts: receipts.length, sourceBytes: usage.source_bytes,
  durationNs: String(usage.finished_at - usage.started_at),
}));

export function captureSubnetSnapshot(snapshot, live, state, model, stages) {
  const bytes = model.calculation.bytes;
  let portable = bytes;
  const inputIncludesContext = !model.calculation.input;
  if (inputIncludesContext) {
    // The detailed context method hashes its original arguments including a
    // short-lived token. Retain the accepted digest and the typed input only.
    const args = idlFactory({ IDL }).fieldsAsObject().compare_membership_context.argTypes;
    const [input] = IDL.decode(args, bytes);
    portable = IDL.encode(args.slice(0, 1), [input]);
  }
  return captureCase(snapshot, { initial: live.outcome.Ok.report.manifest.proposals, final: state.final, input: portable,
    inputIncludesContext, sourceUsage: sourceUsage(stages), receipts: stages.map(({ type, response }) => ({ type, rows: response.receipts })) });
}

async function subnetCase(ids, call, active, progress, fixture) {
  const live = unpack(await call(active, client => client.begin_membership_review(ids.map(BigInt))));
  const { report, subnet_rules: rules, proposal_text: text, review_checks: checks } = live.outcome.Ok;
  const contexts = reviewContexts(report, option(rules ?? []) ?? []);
  const matches = contexts.filter(row => row.index && row.rules && row.state);
  if (matches.length !== 1) {
    const terminal = report.manifest.proposals.some(row => row.lifecycle_status >= 4 || row.lifecycle_status === 2);
    throw new Error(terminal ? 'A terminal proposal has no captured pre-execution comparison.'
      : 'Open the proposal in the inspector and capture the selected comparison.');
  }
  const selected = matches[0];
  await progress('Before-state retained. Acquiring pinned comparison and final Governance verification.', {
    schema: 'ic-widgets-review-before/1',
    proposalIds: ids, subnet: selected.subnet.toText(), registry: String(report.manifest.registry_version),
    previewRevision: hex(report.revision), before: selected.before.members.map(node => node.toText()),
    initial: report.manifest.proposals.map(row => ({ id: String(row.id), lifecycle: row.lifecycle_status,
      observedNs: String(row.observed_at_nanos), payloadSha256: hex(row.payload_hash), sourceObservation: String(row.observation) })),
    receipts: live.receipts.map(row => ({ source: row.source.toText(), method: row.method, item: row.item, id: String(row.id),
      observedNs: String(row.observed_at), replyHash: row.reply_hash?.[0] ? hex(row.reply_hash[0]) : undefined })),
    state: 'Partial. No accepted calculation or final verification.',
  });
  const session = createReviewSession({ live, contexts, active, call, updated: () => {}, progress: () => {} });
  session.select(selected);
  await session.settled();
  const state = session.section();
  if (!active()) throw new Error('Capture paused.');
  if (!selected.calculation || !state.final || state.consistency || state.work !== 'settled') {
    throw new Error(state.consistency?.reason ?? selected.failures[0]?.reason ?? 'Required comparison or final verification was unavailable.');
  }
  const stages = [{ response: live }, ...session.receipts.filter(stage => stage.response)];
  const model = reviewModel(live, selected, selected.calculation.evidence, state, fixture
    ? { compositionFixture: true, registryVersion: String(report.manifest.registry_version) } : undefined);
  const snapshot = reportSnapshot(model, stages, reviewCheckSummary(option(checks ?? []), model.order), statements(text));
  return captureSubnetSnapshot(snapshot, live, state, model, stages);
}

export function captureBoundarySnapshot(snapshot, live) {
  return captureCase(snapshot, {
    initial: snapshot.proposals.map(row => row.evidence), final: snapshot.final, input: snapshot.calculationInput,
    payloads: snapshot.proposals.map(row => ({ id: String(row.evidence.id), bytes: Uint8Array.from(row.payload ?? []) })),
    sourceUsage: sourceUsage([{ response: live }]),
  });
}

async function boundaryCase(ids, call, active, fixture) {
  const live = unpack(await call(active, client => client.api_boundary_review(ids.map(BigInt))));
  const evidence = live.outcome.Ok;
  const pool = option(evidence.pool), final = option(evidence.final_verification)?.Ok;
  const scenario = evidence.scenarios[0], step = scenario?.steps[0];
  const comparison = option(step?.comparison ?? []);
  if (!pool || !step || !final || !comparison
      || step.issues.length) {
    throw new Error('Required Boundary comparison or final verification was unavailable. Open the proposal to inspect the evidence.');
  }
  const model = boundaryModel(pool, comparison, step);
  const snapshot = { ...model, fixtureLabel: fixture ? 'Disposable rehearsal' : undefined, notes: [], proposed: true, stateLabel: 'After proposal #' + ids[0],
    version: pool.registry_version, scope: { pool: 'api-boundary', ids, step: 1, registry: String(pool.registry_version),
      inputHash: hex(option(evidence.input_hash) ?? []) },
    membership: 'Registered Boundary pool: ' + model.selectedCount + ' nodes',
    geography: mapLocations(model.members, model.countries), rosterObservation: pool.roster_observation,
    calculationInput: Uint8Array.from(option(evidence.calculation_input) ?? []),
    final, proposals: evidence.proposals, receipts: live.receipts, interactions: interactionChecks() };
  return captureBoundarySnapshot(snapshot, live);
}

export function captureQueuedProposal(domain, id, call, active, progress, fixture = false) {
  return domain === 'boundary' ? boundaryCase([id], call, active, fixture) : subnetCase([id], call, active, progress, fixture);
}
