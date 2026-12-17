import { IDL } from '@icp-sdk/core/candid';
import { idlFactory } from './reviewer.did.js';
import { liveError, result } from './client.js';
import { memberEvidence, membershipTopology, metrics, shortIds } from './detail-model.js';
import { sha256 } from './review-case.js';
import { branch, hex, option, principal, time } from './view.js';

const encode = new TextEncoder();
const caseSchema = 'ic-widgets-split-case/1';
// Exact technical evidence published with the authenticated recorded case.
const recordedReplay = '7ad849483f4c6bfdbb4d05bbcf9b5973ad30a6a7f9ec8ce13903d88481a4b5f2';
const maxWireBytes = 2 * 1024 * 1024;
const digest = /^[a-f0-9]{64}$/;
const returnTypes = () => idlFactory({ IDL }).fieldsAsObject().observe_subnet_split.retTypes;
const nodes = ids => ids.map(principal);
const same = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
const unique = list => new Set(list).size === list.length;
const splitPayload = IDL.Record({
  source_subnet_id: IDL.Principal, destination_node_ids: IDL.Vec(IDL.Principal),
  destination_canister_ranges: IDL.Vec(IDL.Record({ start: IDL.Principal, end: IDL.Principal })),
  initial_dkg_subnet_id: IDL.Opt(IDL.Principal),
});

function metricsFor(state) {
  const distributions = new Map(state.distributions.map(([key, value]) => [branch(key), value]));
  const coefficient = value => value && {
    threshold: value.nodes_required, coefficient: option(value.groups_to_reach),
  };
  return {
    count: state.member_count,
    dimensions: Object.keys(metrics).map(dimension => {
      const row = distributions.get(dimension);
      return { dimension, distinct: row.groups.length, largest: option(row.largest), unknown: row.unknown,
        descriptive: coefficient(option(row.greater_than_one_third)),
        consensus: coefficient(option(row.fault_budget_plus_one)) };
    }),
    distances: { known: state.distances.known_nodes, pairs: Number(state.distances.valid_pairs), possiblePairs: Number(state.distances.total_pairs), meanMetres: option(state.distances.mean_metres),
      minimumMetres: option(state.distances.minimum_metres), maximumMetres: option(state.distances.maximum_metres) },
  };
}

export async function saveableSplitCase(reply, synthetic = false) {
  const observed = result(reply);
  if ('Err' in observed.outcome) throw new Error(liveError(observed.outcome.Err));
  const bytes = new Uint8Array(IDL.encode(returnTypes(), [reply]));
  if (bytes.length > maxWireBytes) throw new Error('The split observation exceeds the portable case limit.');
  const body = JSON.stringify({ schema: caseSchema, synthetic, observation: hex(bytes) });
  const caseSha256 = await sha256(encode.encode(body));
  return openSplitCase({ caseSha256, body }, { acceptedDigest: caseSha256 });
}

export async function openSplitCase(record, { acceptedDigest, validate } = {}) {
  if (!record || typeof record.body !== 'string' || record.body.length > maxWireBytes * 2 + 256
      || !digest.test(record.caseSha256) || await sha256(encode.encode(record.body)) !== record.caseSha256) {
    throw new Error('The retained split case digest does not match.');
  }
  const body = JSON.parse(record.body);
  if (record.caseSha256 === recordedReplay && body.schema === 'ic-widgets-split-replay/1') {
    const labels = shortIds([...body.comparison.remaining.members, ...body.comparison.destination.members].map(row => row.id));
    for (const key of ['remaining', 'destination']) {
      body.comparison[key].members = body.comparison[key].members.map(row => ({ ...row, label: labels.get(row.id) }));
    }
    return { record, data: { ...body, id: String(body.id), pin: String(body.pin), observedLifecycle: 1,
      portableSha256: record.caseSha256, sourceUsage: { calls: 82 }, recorded: true } };
  }
  if (body.schema !== caseSchema || typeof body.synthetic !== 'boolean'
      || typeof body.observation !== 'string' || !body.observation.length || body.observation.length % 2
      || /[^a-f0-9]/.test(body.observation)) {
    throw new Error('Invalid split case format.');
  }
  const wire = new Uint8Array(body.observation.length / 2);
  for (let i = 0; i < wire.length; i++) wire[i] = parseInt(body.observation.substring(i * 2, i * 2 + 2), 16);
  if (record.caseSha256 !== acceptedDigest) {
    if (!validate) throw new Error('Use Reviewer to check the internal calculations of this portable split case.');
    const checkedDigest = await validate(wire);
    if (!checkedDigest || hex(checkedDigest) !== await sha256(wire)) {
      throw new Error('Reviewer did not validate these exact split observation bytes.');
    }
  }
  const [reply] = IDL.decode(returnTypes(), wire);
  const observation = result(reply);
  const pin = option(observation.registry_version);
  const data = result(observation.outcome);
  const { initial, final_observations: final, executables, comparison: split, payload } = data;
  if (!pin || initial.length < 1 || initial.length > 4 || final.length !== initial.length
      || executables.length !== initial.length || initial[0].function !== 56 || !unique(initial.map(row => row.id))) {
    throw new Error('The observation does not enclose a pinned split and its stated preparation.');
  }
  for (let i = 0; i < initial.length; i++) {
    const a = initial[i], b = final[i];
    if (a.id !== b.id || a.function !== b.function || ![1, 3].includes(a.lifecycle_status)
        || a.lifecycle_status !== b.lifecycle_status || a.executed_at_seconds.length || b.executed_at_seconds.length
        || a.observed_at_nanos > b.observed_at_nanos || hex(a.payload_hash) !== hex(b.payload_hash)
        || await sha256(Uint8Array.from(executables[i])) !== hex(a.payload_hash)) {
      throw new Error('An executable identity changed or was unavailable during capture.');
    }
  }
  const [executed] = IDL.decode([splitPayload], Uint8Array.from(executables[0]));
  if (hex(IDL.encode([splitPayload], [executed])) !== hex(IDL.encode([splitPayload], [payload]))) {
    throw new Error('The decoded split instructions disagree with the retained executable.');
  }

  const observedParent = nodes(split.observed_parent);
  const projectedStages = split.projected_stages.map(([id, roster], index) => {
    const instruction = initial[index + 1];
    if (id !== instruction?.id || ![2, 31].includes(instruction.function)) throw new Error('The preparation order changed.');
    return { id: String(id), members: nodes(roster), payloadSha256: hex(instruction.payload_hash) };
  });
  const remaining = option(split.remaining), destination = option(split.destination);
  const parent = nodes(split.parent);
  let comparison;
  if (remaining || destination) {
    if (!remaining || !destination || split.partition_findings.length || projectedStages.length !== initial.length - 1
        || !same(parent, projectedStages.at(-1)?.members ?? observedParent)
        || !same(parent, nodes(remaining.baseline.members)) || !same(parent, nodes(destination.baseline.members))) {
      throw new Error('Both split results must use the same accepted parent.');
    }
    const moving = nodes(payload.destination_node_ids);
    const kept = parent.filter(id => !moving.includes(id));
    if (!unique(parent) || !unique(moving) || !moving.length || 2 * moving.length !== parent.length
        || !moving.every(id => parent.includes(id)) || !same(kept, nodes(remaining.selected.members))
        || !same(moving, nodes(destination.selected.members))) {
      throw new Error('The retained result rosters do not match the split partition.');
    }
    const evidence = {
      Nodes: new Map(data.nodes.map(row => [principal(row[0]), row])),
      Operators: new Map(data.operators.map(row => [principal(row[0]), row])),
      DataCenters: new Map(data.data_centers.map(row => [row[0], row])),
    };
    const labels = shortIds(parent);
    const child = state => ({ metrics: metricsFor(state), topology: membershipTopology(remaining.baseline, state), members: nodes(state.members).map(id => ({
      ...memberEvidence(evidence, id, 'Retained', { work: 'settled' }), label: labels.get(id),
    })) });
    comparison = { parent: metricsFor(remaining.baseline), remaining: child(remaining.selected), destination: child(destination.selected) };
  }
  const findings = rows => rows.map(row => row[branch(row)] == null ? branch(row) : branch(row) + '(' + row[branch(row)] + ')');
  const { usage, receipts } = observation;
  return {
    record,
    data: {
      schema: caseSchema, id: String(initial[0].id), pin: String(pin), source: principal(payload.source_subnet_id),
      payloadSha256: hex(initial[0].payload_hash), caseSha256: record.caseSha256, portableSha256: record.caseSha256,
      basis: initial.length > 1 ? 'projected' : 'observed', synthetic: body.synthetic, observedParent, projectedStages, comparison,
      observedPartitionFindings: findings(split.observed_partition_findings), partitionFindings: findings(split.partition_findings),
      prerequisiteFindings: findings(split.prerequisite_findings),
      destinationRanges: payload.destination_canister_ranges.map(({ start, end }) => [principal(start), principal(end)]),
      initialDkg: option(payload.initial_dkg_subnet_id)?.toText(),
      sourceConfig: { subnetType: data.subnet_type, halted: data.halted, signingKeys: data.signing_keys,
        replicaVersion: data.replica_version, rental: data.rental },
      observedLifecycle: initial[0].lifecycle_status,
      governanceTimes: [time(initial[0].observed_at_nanos), time(final[0].observed_at_nanos)],
      migrationPathSubnetReferencesAtPin: option(data.migration_path_subnet_references),
      assignmentEvidence: { listed: data.preparation_coverage.listed, checked: data.preparation_coverage.checked,
        assignments: data.preparation_coverage.assignments.map(([id, assignment]) => [principal(id), branch(assignment)]) },
      sourceUsage: { calls: usage.calls, sourceBytes: String(usage.source_bytes), receipts: receipts.length, retainedBytes: wire.length },
    },
  };
}
