import { IDL } from '@icp-sdk/core/candid';
import { idlFactory } from './reviewer.did.js';
import { Principal } from '@icp-sdk/core/principal';
import { hex, principal } from './view.js';
import { memberEvidence } from './detail-model.js';
import { boundaryIncomingCoverage, boundaryMembers, retainedBoundaryDimensions } from './boundary-model.js';
import { boundaryConfiguration } from './boundary-configuration.js';
import { mapLocations } from './review-map.js';

export const caseSchema = 'ic-widgets-review-case/1';
export const packageSchema = 'ic-widgets-review-package/1';
export const maxCaseBytes = 4 * 1024 * 1024;
const digest = /^[a-f0-9]{64}$/;
const nat = /^[1-9][0-9]{0,19}$/;
const encoder = new TextEncoder();

export const sha256 = async bytes => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
const serialize = value => JSON.stringify(value, (_, data) => {
  if (typeof data === 'bigint') return { $nat: String(data) };
  if (data instanceof Uint8Array) return { $bytes: hex(data) };
  if (data && typeof data.__principal__ === 'string') return { $principal: data.__principal__ };
  return data;
});
const deserialize = text => JSON.parse(text, (_, data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== 1) return data;
  if (typeof data.$nat === 'string' && /^-?\d{1,30}$/.test(data.$nat)) return BigInt(data.$nat);
  if (typeof data.$bytes === 'string' && /^(?:[0-9a-f]{2})*$/.test(data.$bytes)) {
    return Uint8Array.from(data.$bytes.match(/../g) ?? [], byte => parseInt(byte, 16));
  }
  if (typeof data.$principal === 'string') return Principal.fromText(data.$principal);
  return data;
});
function validPrincipal(value) {
  try { return value.length <= 63 && Principal.fromText(value).toText() === value; }
  catch { return false; }
}

const sameIds = (left, right) => left.length === right.length && left.every((value, i) => value === right[i]);
const rowMap = rows => new Map(rows.map(row => [row[0].toText?.() ?? row[0], row]));

function verifyMapMembers(report, evidence) {
  const keys = ['dc', 'provider', 'operatorId', 'owner', 'region'];
  for (const member of report.members) {
    const source = memberEvidence(evidence, member.id, member.role, { work: 'settled' });
    if (keys.some(key => source[key] !== member[key]) || source.point?.lat !== member.point?.lat || source.point?.lon !== member.point?.lon) {
      throw new Error('The stored map and registered node metadata do not match the captured records.');
    }
  }
}

function boundaryInputType() {
  const record = value => IDL.Variant({ Present: IDL.Record({ value }), Missing: IDL.Null,
    Deleted: IDL.Reserved, Unavailable: IDL.Reserved });
  const node = IDL.Record({ metadata: IDL.Record({ operator: IDL.Opt(IDL.Principal) }),
    ipv4: IDL.Opt(IDL.Text), domain: IDL.Opt(IDL.Text),
    http: IDL.Opt(IDL.Record({ ip: IDL.Text, port: IDL.Nat32 })) });
  const center = IDL.Record({ registered_owner: IDL.Text, registered_region: IDL.Text,
    coordinates: IDL.Opt(IDL.Record({ longitude_e7: IDL.Int32, latitude_e7: IDL.Int32 })) });
  const operator = IDL.Record({ provider: IDL.Opt(IDL.Principal), data_center: IDL.Text });
  const roster = IDL.Record({ registry_version: IDL.Nat64, roster: IDL.Vec(IDL.Principal),
    roles: IDL.Vec(IDL.Tuple(IDL.Principal, record(IDL.Text))),
    assignments: IDL.Opt(IDL.Record({ listed: IDL.Nat32, checked: IDL.Nat32, assignments: IDL.Vec(IDL.Tuple(IDL.Principal,
      IDL.Variant({ CheckedAbsent: IDL.Null, ConsensusSubnet: IDL.Principal, Incomplete: IDL.Null }))) })),
    nodes: IDL.Vec(IDL.Tuple(IDL.Principal, record(node))),
    operators: IDL.Vec(IDL.Tuple(IDL.Principal, record(operator))),
    data_centers: IDL.Vec(IDL.Tuple(IDL.Text, record(center))) });
  const proposal = IDL.Record({ id: IDL.Nat64, function: IDL.Int32, payload_hash: IDL.Vec(IDL.Nat8) });
  return IDL.Tuple(roster, IDL.Vec(IDL.Tuple(proposal, IDL.Vec(IDL.Principal), IDL.Opt(IDL.Text))));
}

export function proposalQueue(value) {
  const ids = [...new Set(value.trim().split(/[\s,]+/).filter(Boolean).map(id => id.replace(/^#/, '')))];
  if (!ids.length || ids.length > 32 || ids.some(id => !nat.test(id) || BigInt(id) > 0xffffffffffffffffn)) {
    throw new Error('Enter 1 to 32 distinct proposal IDs, separated by spaces or commas.');
  }
  return ids;
}

const governance = row => ({
  id: String(row.id),
  lifecycle: row.lifecycle_status,
  observedNs: String(row.observed_at_nanos),
  payloadSha256: hex(row.payload_hash),
  observation: String(row.observation ?? ''),
  function: row.function,
});

export async function captureCase(snapshot, { initial, final, input, payloads, inputIncludesContext = false, sourceUsage, receipts }) {
  const { geography, ...report } = snapshot;
  const raw = Uint8Array.from(input ?? []);
  const inputSha256 = await sha256(raw);
  if (!raw.length || (!inputIncludesContext && inputSha256 !== report.scope.inputHash)) {
    throw new Error('The accepted calculation input is missing or its digest does not match.');
  }
  const body = serialize({
    schema: caseSchema, rendering: 'ic-widgets-review-map/1',
    origin: snapshot.replay || snapshot.fixtureLabel ? 'fixture-or-recorded' : 'observed',
    initial: initial.map(governance), final: final.map(governance),
    inputSha256, inputIncludesContext, input: raw, payloads, sourceUsage, receipts, report,
  });
  return verifyCase({ id: await sha256(encoder.encode(body)), body });
}

export async function verifyCase(record) {
  if (!record || !digest.test(record.id ?? '') || typeof record.body !== 'string' || record.body.length > maxCaseBytes) {
    throw new Error('Invalid or oversized review case.');
  }
  const bytes = encoder.encode(record.body);
  if (bytes.length > maxCaseBytes || await sha256(bytes) !== record.id) throw new Error('The review case hash does not match.');
  const data = deserialize(record.body);
  const { report, input, inputSha256, initial, final } = data ?? {};
  const scope = report?.scope;
  if (data?.schema !== caseSchema || !scope || !nat.test(scope.registry) || !digest.test(scope.inputHash)
      || !Array.isArray(scope.ids) || !scope.ids.length || scope.ids.length > 2 || new Set(scope.ids).size !== scope.ids.length
      || scope.ids.some(id => typeof id !== 'string' || !nat.test(id))
      || !Number.isInteger(scope.step) || scope.step < 1 || scope.step > scope.ids.length
      || (scope.pool ? scope.pool !== 'api-boundary' || scope.subnet !== undefined : !validPrincipal(scope.subnet))
      || !(input instanceof Uint8Array) || !input.length || await sha256(input) !== inputSha256
      || typeof data.inputIncludesContext !== 'boolean' || (!data.inputIncludesContext && inputSha256 !== scope.inputHash)
      || !Array.isArray(initial) || !Array.isArray(final) || initial.length !== scope.ids.length || final.length !== scope.ids.length
      || !scope.ids.every(id => {
        const start = initial.find(row => row.id === id), finish = final.find(row => row.id === id);
        return start && finish && digest.test(start.payloadSha256) && start.payloadSha256 === finish.payloadSha256
          && nat.test(start.observedNs) && nat.test(finish.observedNs) && BigInt(start.observedNs) <= BigInt(finish.observedNs)
          && start.function === finish.function && start.lifecycle === finish.lifecycle
          && [1, 3].includes(start.lifecycle);
      })
      || !Array.isArray(report.members) || report.members.length > 512 || !Array.isArray(report.dimensions)
      || new Set(report.members.map(node => node.id)).size !== report.members.length
      || report.members.some(node => !validPrincipal(node.id) || !['Added', 'Removed', 'Retained'].includes(node.role)
        || (node.point && (!Number.isFinite(node.point.lat) || !Number.isFinite(node.point.lon)
          || Math.abs(node.point.lat) > 90 || Math.abs(node.point.lon) > 180)))) {
    throw new Error('The case has an invalid scope, verification record or comparison.');
  }
  if (data.payloads) {
    if (!Array.isArray(data.payloads) || data.payloads.length !== scope.ids.length
        || new Set(data.payloads.map(row => row.id)).size !== scope.ids.length) throw new Error('Invalid captured payload list.');
    for (const row of data.payloads) {
      if (!(row.bytes instanceof Uint8Array) || await sha256(row.bytes) !== initial.find(item => item.id === row.id)?.payloadSha256) {
        throw new Error('A captured executable payload does not match its digest.');
      }
    }
  }
  if (!scope.pool) {
    const order = scope.order;
    if (!(scope.ids.length === 1 ? ['A', 'B'] : ['AThenB', 'BThenA']).includes(order)
        || report.stateLabel !== 'After proposal #' + scope.ids[scope.step - 1]
        || (scope.state !== undefined && report.stateLabel !== scope.state)) {
      throw new Error('The captured scenario order or comparison step is inconsistent.');
    }
    const [type] = idlFactory({ IDL }).fieldsAsObject().compare_membership_context.argTypes;
    let selected;
    try { [selected] = IDL.decode([type], input); }
    catch { throw new Error('The case cannot decode the captured Subnet calculation input.'); }
    const before = new Set(selected.before.map(principal)), after = new Set(selected.after.map(principal));
    if (String(selected.registry_version) !== scope.registry || principal(selected.subnet) !== scope.subnet
        || hex(selected.preview_revision) !== report.previewRevision || report.beforeCount !== before.size
        || report.selectedCount !== after.size || new Set([...before, ...after]).size !== report.members.length
        || report.members.some(node => node.role !== (before.has(node.id)
          ? after.has(node.id) ? 'Retained' : 'Removed'
          : after.has(node.id) ? 'Added' : undefined))) {
      throw new Error('The captured Subnet scope and membership do not match the calculation input.');
    }
    verifyMapMembers(report, { Nodes: rowMap(selected.nodes), Operators: rowMap(selected.operators),
      DataCenters: rowMap(selected.data_centers) });
  } else {
    let roster, proposals;
    try { [[roster, proposals]] = IDL.decode([boundaryInputType()], input); }
    catch { throw new Error('The case cannot decode the captured Boundary calculation input.'); }
    const before = new Set(roster.roster.map(principal));
    const presented = new Set(report.members.filter(row => row.role !== 'Added').map(row => row.id));
    const ordered = scope.ids.map(id => proposals.find(([row]) => String(row.id) === id));
    const payloadType = fn => IDL.Record({ node_ids: IDL.Vec(IDL.Principal), ...(fn === 43 && { version: IDL.Text }) });
    if (!data.payloads || ordered.some(item => !item) || (report.proposed && report.stateLabel !== 'After proposal #' + scope.ids[scope.step - 1])) {
      throw new Error('The captured Boundary order or selected step is inconsistent.');
    }
    for (const [row, nodes, requestedVersion] of ordered) {
      if (![43, 44].includes(row.function)) throw new Error('The captured Boundary payload is not a membership action.');
      let action;
      try { [action] = IDL.decode([payloadType(row.function)], data.payloads.find(item => item.id === String(row.id)).bytes); }
      catch { throw new Error('The captured Boundary membership payload cannot be decoded.'); }
      if (!sameIds(action.node_ids.map(principal), nodes.map(principal)) || action.version !== requestedVersion[0]) {
        throw new Error('The captured Boundary instruction disagrees with its payload.');
      }
    }
    if (String(roster.registry_version) !== scope.registry || proposals.length !== scope.ids.length
        || proposals.some(([row]) => initial.find(item => item.id === String(row.id))?.payloadSha256 !== hex(row.payload_hash))
        || before.size !== presented.size || [...before].some(id => !presented.has(id))) {
      throw new Error('The captured Boundary scope and roster do not match the calculation input.');
    }
    const after = new Set(before);
    if (report.proposed) {
      for (const [proposal, nodes] of ordered.slice(0, scope.step)) {
        for (const node of nodes.map(principal)) {
          if (proposal.function === 43) {
            if (after.has(node)) throw new Error('The captured Boundary action was inapplicable in its selected order.');
            after.add(node);
          } else if (!after.delete(node)) throw new Error('The captured Boundary action was inapplicable in its selected order.');
        }
      }
    }
    if (report.beforeCount !== before.size || report.selectedCount !== after.size
        || report.members.length !== new Set([...before, ...after]).size
        || report.members.some(row => row.role !== (before.has(row.id)
          ? after.has(row.id) ? 'Retained' : 'Removed' : after.has(row.id) ? 'Added' : undefined))) {
      throw new Error('The stored Boundary roles do not match the selected executable instructions.');
    }
    const nodes = roster.nodes.map(([id, row]) => [id, row.Present
      ? { Present: { value: row.Present.value.metadata } } : row]);
    verifyMapMembers(report, { Nodes: rowMap(nodes), Operators: rowMap(roster.operators), DataCenters: rowMap(roster.data_centers) });
    const all = boundaryMembers(roster);
    const byId = new Map(all.map(node => [node.id, node]));
    const dimensions = retainedBoundaryDimensions(report.dimensions, byId, before, after);
    if (dimensions.some((row, index) => row !== report.dimensions[index])) {
      report.dimensions = dimensions;
      report.concentrationRecomputed = true;
    }
    report.members = report.members.map(node => {
      const evidence = byId.get(node.id);
      return { ...evidence, ...node, domain: evidence?.domain, ipv4: evidence?.ipv4, address: evidence?.address,
        configurationKnown: !!evidence?.configurationKnown };
    });
    // New snapshots retain the union of all applicable states. A legacy snapshot
    // may only establish its own before/proposed union; callers with all accepted
    // stages can supply the cross-order reference set for a new report revision.
    const refs = report.referenceMembers?.map(node => node.id) ?? report.members.map(node => node.id);
    if (refs.some(id => !byId.has(id)) || report.members.some(node => !refs.includes(node.id))) {
      throw new Error('Boundary geographic references do not match the captured records.');
    }
    report.referenceMembers = [...new Set(refs)].map(id => byId.get(id));
    const coverage = roster.assignments[0];
    report.assignmentCoverage = boundaryIncomingCoverage(roster, report.members);
    const configuration = boundaryConfiguration(report.members, coverage && coverage.checked === coverage.listed
      && coverage.assignments.every(([, assignment]) => 'CheckedAbsent' in assignment));
    report.notes = [...new Set([...(report.notes ?? []), ...configuration])];
  }
  report.geography = mapLocations(report.members, report.countries);
  return { id: record.id, body: record.body, bytes: bytes.length, data };
}

export function packageManifest(captured, markdownHash, mapHash) {
  const { id, data: { final, report: { scope }, rendering } } = captured;
  return {
    schema: packageSchema, rendering, caseSha256: id,
    proposalIds: scope.ids, subnet: scope.subnet, pool: scope.pool, registry: scope.registry,
    selectedComparison: { order: scope.order ?? scope.ids, step: scope.step, state: scope.state },
    observedNs: Object.fromEntries(final.map(row => [row.id, row.observedNs])),
    calculationInputSha256: scope.inputHash,
    portableCalculationInputSha256: captured.data.inputSha256,
    acceptedDigestIncludesOriginalContext: captured.data.inputIncludesContext,
    files: { 'review.md': markdownHash, 'map.png': mapHash },
  };
}
