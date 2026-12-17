import { Principal } from '@icp-sdk/core/principal';
import { IDL } from '@icp-sdk/core/candid';
import { acquireBoundary } from './boundary-acquisition.js';
import { boundaryModel } from './boundary-model.js';
import { executionComparison, liveError, result } from './client.js';
import { reviewModel } from './detail-model.js';
import { statements } from './proposer-statement.js';
import { captureCase } from './review-case.js';
import { acceptScopedActivity, discoveryScope, interactionChecks, nextActivityAttempt, reviewCheckSummary } from './review-checks.js';
import { reportSnapshot } from './review-markdown.js';
import { retainedDiagnosis } from './review-diagnosis.js';
import { mapLocations } from './review-map.js';
import { createReviewSession, recordKey, reviewContexts } from './review-session.js';
import { idlFactory } from './reviewer.did.js';
import { branch, hex, option, principal } from './view.js';

const unpack = reply => {
  if (!reply) throw new Error('Capture paused.');
  const evidence = result(reply);
  if ('Err' in evidence.outcome) throw new Error(liveError(evidence.outcome.Err));
  return evidence;
};
const sourceUsage = stages => stages.map(({ response: { usage, receipts } }) => ({
  physicalCalls: usage.calls, logicalReceipts: receipts.length, sourceBytes: usage.source_bytes,
  durationNs: String(usage.finished_at - usage.started_at), cache: option(usage.cache ?? []),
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
  // Row-level assignment evidence is already bound into the Candid input.
  const coverage = snapshot.assignmentCoverage;
  const report = { ...snapshot, assignmentCoverage: coverage && { listed: coverage.listed, checked: coverage.checked } };
  return captureCase(report, {
    initial: snapshot.proposals.map(row => row.evidence), final: snapshot.final, input: snapshot.calculationInput,
    payloads: snapshot.proposals.map(row => ({ id: String(row.evidence.id), bytes: Uint8Array.from(row.payload ?? []) })),
    sourceUsage: sourceUsage([{ response: live }]),
  });
}

async function boundaryCase(ids, call, active, fixture) {
  const live = unpack(await acquireBoundary(call, active, ids, { legacy: fixture }));
  return captureBoundaryResponse(ids, live, fixture);
}

export function captureBoundaryResponse(ids, live, fixture = false) {
  const evidence = live.outcome.Ok;
  const pool = option(evidence.pool), final = option(evidence.final_verification)?.Ok;
  const scenario = evidence.scenarios[0], step = scenario?.steps[0];
  const comparison = option(step?.comparison ?? []);
  if (!pool || !step || !final || !comparison
      || step.issues.length) {
    throw new Error('Required Boundary comparison or final verification was unavailable. Open the proposal to inspect the evidence.');
  }
  const model = boundaryModel(pool, comparison, step, evidence.scenarios);
  const snapshot = { ...model, fixtureLabel: fixture ? 'Disposable rehearsal' : undefined, notes: model.configurationFindings, proposed: true, stateLabel: 'After proposal #' + ids[0],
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

const bytes = digest => Uint8Array.from(digest.match(/../g), byte => parseInt(byte, 16));

export async function observeQueuedBaseline(job, call, active) {
  const captured = unpack(await call(active, client => client.capture_membership_baseline([BigInt(job.id)])));
  const reference = captured.outcome.Ok;
  const observation = row => ({ id: String(row.id), status: row.lifecycle_status, at: String(row.observed_at_nanos),
    payloadSha256: hex(row.payload_hash), receipt: String(row.observation) });
  return { baseline: hex(reference.id), registry: String(reference.registry_version), expires: String(reference.expires_at),
    initial: reference.initial.map(observation), final: reference.final_observations.map(observation),
    captureUsage: JSON.parse(JSON.stringify(sourceUsage([{ response: captured }])[0],
      (_, item) => typeof item === 'bigint' ? String(item) : item)) };
}

async function resumeSubnet(job, call, active, fixture) {
  const id = BigInt(job.id);
  const key = job.baseline;
  if (!key) throw new Error('No verified pre-execution baseline is available for this continuation.');
  if (!active()) throw new Error('Capture paused. The verified baseline is retained.');
  const lookup = result(await call(active, client => client.captured_membership_baseline(bytes(key))));
  if ('Err' in lookup.outcome) throw new Error(liveError(lookup.outcome.Err));
  const { report, subnet_rules, proposal_text, review_checks } = lookup.outcome.Ok;
  if (report.manifest.proposals.length !== 1 || report.manifest.proposals[0].id !== id
      || (job.registry && job.registry !== String(report.manifest.registry_version))) {
    throw new Error('The stored continuation belongs to a different proposal or Registry pin.');
  }
  const contexts = reviewContexts(report, option(subnet_rules ?? []) ?? []);
  const matches = contexts.filter(row => row.index === 1 && row.rules && row.state
    && (!job.subnet || principal(row.subnet) === job.subnet));
  const discovery = { proposals: report.manifest.proposals, references: discoveryScope(report) };
  if (matches.length !== 1) return { ...await retainedDiagnosis({ job, lookup, contexts }), discovery };
  const context = matches[0];
  const selection = [bytes(key), context.scenario.id, context.subnet, context.index];
  const acquired = unpack(await call(active, client => client.enrich_membership_baseline(...selection)));
  const { preview, initial, execution } = acquired.outcome.Ok;
  const calculation = await executionComparison(execution, () => true);
  if (hex(preview.outcome.Ok.report.revision) !== hex(report.revision)
      || calculation.input.registry_version !== report.manifest.registry_version
      || principal(calculation.input.subnet) !== principal(context.subnet)
      || hex(calculation.input.preview_revision) !== hex(report.revision)) {
    throw new Error('Enrichment did not match the original verified baseline.');
  }
  const final = execution.final_verification.Ok;
  const state = { final, role: execution.role, work: 'settled' };
  const input = calculation.input;
  const evidence = Object.fromEntries([['Nodes', input.nodes], ['Operators', input.operators], ['DataCenters', input.data_centers]]
    .map(([type, rows]) => [type, new Map(rows.map(row => [recordKey(row[0]), row]))]));
  if (Object.values(evidence).some(rows => [...rows.values()].some(([, row]) => row.Unavailable))) {
    throw new Error('Some enrichment records are temporarily unavailable. Resume at the retained Registry pin.');
  }
  context.calculation = calculation;
  const stages = [{ type: 'Baseline', response: preview }, { type: 'Execution', response: acquired }];
  const model = reviewModel(preview, context, evidence, state, fixture
    ? { compositionFixture: true, registryVersion: String(input.registry_version) } : undefined);
  const snapshot = reportSnapshot(model, stages, reviewCheckSummary(option(review_checks ?? []), model.order), statements(proposal_text));
  // Commit the enriched case before starting the independently bounded assignment scan.
  return { capture: await captureCase(snapshot, { initial, final, input: calculation.bytes,
    sourceUsage: sourceUsage(stages), receipts: stages.map(({ type, response }) => ({ type, rows: response.receipts })) }),
    discovery, baseline: key, registry: String(input.registry_version), scope: { subnet: principal(context.subnet), order: branch(context.scenario.id), step: context.index } };
}

export async function checkCapturedDiscovery(binding, call, active) {
  const { proposals, references } = binding;
  const attempt = nextActivityAttempt();
  let received;
  try {
    const reply = await call(active, client => client.subnet_activity_cached(proposals.map(row => row.id), references.length ? [references] : []));
    if (!reply) throw new Error('Discovery paused.');
    received = result(reply);
    if ('Err' in received.outcome) throw new Error(liveError(received.outcome.Err));
  } catch (error) {
    return interactionChecks({ attempt, failedResponse: received, error: error.message });
  }
  // The cached observation returns an exact projection instead of re-fetching
  // the captured instruction. The projection is checked against the retained
  // payload's references; the saved attachment records its original hashes.
  return interactionChecks(acceptScopedActivity(undefined, { attempt, response: received }, proposals, references));
}

export async function capturedDiscoveryBinding(job, call, active) {
  const lookup = unpack(await call(active, client => client.captured_membership_baseline(bytes(job.baseline))));
  const { report } = lookup.outcome.Ok;
  if (report.manifest.registry_version !== BigInt(job.registry) || report.manifest.proposals.length !== 1
      || report.manifest.proposals[0].id !== BigInt(job.id)) throw new Error('Discovery belongs to a different retained baseline.');
  return { proposals: report.manifest.proposals, references: discoveryScope(report) };
}

export async function verifyCapturedAssignments(job, call, active) {
  const { subnet, order, step } = job.scope;
  const response = unpack(await call(active, client =>
    client.check_captured_incoming_assignments(bytes(job.baseline), { [order]: null }, Principal.fromText(subnet), step)));
  if (String(option(response.registry_version)) !== job.registry) throw new Error('Assignment coverage does not match the retained pin.');
  return { coverage: response.outcome.Ok, sourceUsage: sourceUsage([{ response }])[0], receipts: response.receipts };
}

export function continueQueuedProposal(job, call, active, fixture) {
  return job.domain === 'boundary' ? boundaryCase([job.id], call, active, fixture).then(capture => ({ capture }))
    : resumeSubnet(job, call, active, fixture);
}
