import { pendingVote, summaryPrompt } from './review-drafts.js';
import { IDL } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';
import recorded from '../../crates/ic-sources/tests/fixtures/subnet-operations-67096/summary.json' with { type: 'json' };
import locations from '../../crates/ic-sources/tests/fixtures/subnet-operations-67096/topology/topology-supplement.json' with { type: 'json' };
import { sha256 } from './review-case.js';
import { insertCaseRow, readCases, writeCaseRowsIf } from './review-case-store.js';
import { mapPng, markdownCopyField, renderPublicationPreview, reviewZip } from './review-export.js';
import { publicationChoices, publicationOptions, publicationReview, publicationSettingsChanged } from './publication-preparation.js';
import { drawMap, fitLocations, mapCoverage, mapLocations, mapProjection, mapScene } from './review-map.js';
import { collapsed, escape, markdownTable, reviewDecision } from './review-markdown.js';
import { shortIds } from './detail-model.js';
import { nodeMap } from './map-interaction.js';
import { dashboardLink, dashboardUrl } from './dashboard.js';
import { lifecycleText } from './administration-review.js';
import { mergeProfile, mergeTopologyLabels, mergeTopologyView } from './merge-result.js';
import { topologyComparison } from './topology-comparison.js';
import { creationFindings, creationMarkdown, creationReview, renderCreation } from './subnet-creation-review.js';
import { boundaryRolloutFunction, migrationIntakeRequest } from './subnet-instruction-support.js';
import { action, el, hex, option, saveFile, styled, table, time } from './view.js';

const encode = new TextEncoder();
const pretty = value => JSON.stringify(value, (_, item) => typeof item === 'bigint' ? String(item)
  : item instanceof Uint8Array ? { hex: hex(item) } : item, 2);
const text = id => id.toText();
const flag = value => value === undefined ? 'Unavailable' : value ? 'True' : 'False';
const ranges = values => values.map(row => [text(row.start), text(row.end)]);
const recordRange = row => [row.start, row.end];
const dimensionLabels = { DataCenter: 'Data centres', RegisteredOwner: 'Data-centre owners',
  RegisteredCountry: 'Countries', RegisteredContinent: 'Continents' };
const distinctRanges = rows => new Set(rows.map(([start, end]) => start + '/' + end)).size;
// SHA-256 of Candid null (4449444c00017f), the unit payload observed for both intake instructions.
const unitPayload = '22c481e43d17dd1ecb9568523b27a5fc013c293e521c72eb0245d30730129b28';

// Only the fields used in the existing Reviewer's retained Governance reply.
const boundaryRolloutObservation = IDL.Opt(IDL.Record({
  id: IDL.Opt(IDL.Record({ id: IDL.Nat64 })),
  reward_status: IDL.Int32,
  deadline_timestamp_seconds: IDL.Opt(IDL.Nat64),
  proposal: IDL.Opt(IDL.Record({
    action: IDL.Opt(IDL.Variant({ ExecuteNnsFunction: IDL.Record({ nns_function: IDL.Int32, payload: IDL.Vec(IDL.Nat8) }) })),
  })),
}));
const boundaryRolloutPayload = IDL.Record({ node_ids: IDL.Vec(IDL.Principal), version: IDL.Text });

async function boundaryRollout(row, receipts, payloadHash) {
  const length = row.initial.bytes.length;
  const receipt = receipts.find(item => item.id === row.initial.receipt);
  const replyHash = receipt && option(receipt.reply_hash);
  if (!payloadHash || !replyHash || receipt.method !== 'get_proposal_info'
      || length > 128 * 1024 || receipt.reply_bytes !== BigInt(length)) return undefined;
  try {
    const bytes = Uint8Array.from(row.initial.bytes);
    if (await sha256(bytes) !== hex(replyHash)) return undefined;
    const [[observation]] = IDL.decode([boundaryRolloutObservation], bytes);
    if (!observation || option(observation.id)?.id !== row.proposal) return undefined;
    const proposal = option(observation.proposal);
    const executable = proposal && option(proposal.action)?.ExecuteNnsFunction;
    if (executable?.nns_function !== boundaryRolloutFunction
        || await sha256(Uint8Array.from(executable.payload)) !== payloadHash) return undefined;
    const [instruction] = IDL.decode([boundaryRolloutPayload], Uint8Array.from(executable.payload));
    const nodes = instruction.node_ids.map(text);
    if (!nodes.length || nodes.length > 256 || nodes.length !== new Set(nodes).size
        || !instruction.version.trim() || instruction.version.length > 128) return undefined;
    const deadline = option(observation.deadline_timestamp_seconds);
    return { nodes, version: instruction.version, rewardStatus: observation.reward_status,
      deadline: deadline > 0n && deadline <= 8_640_000_000_000n ? time(deadline * 1_000_000_000n) : undefined };
  } catch {
    return undefined;
  }
}

function overlapCounts(data) {
  if (!data.overlaps) return undefined;
  // Hex preserves the lexicographic byte order used by Registry for endpoints.
  const keys = rows => rows.map(row => row.map(value => hex(Principal.fromText(value).toUint8Array())));
  const entries = keys(data.overlaps);
  const hit = keys(data.sourceRanges).filter(([start, end]) =>
    entries.some(([otherStart, otherEnd]) => start <= otherEnd && otherStart <= end));
  return { entries: entries.length, ranges: distinctRanges(hit) };
}

function earlierMergeFinding(data) {
  if (!data.merge) return undefined;
  const previous = recordedSubnetOperation();
  if (data.pin === previous.pin || data.id !== previous.id || data.payload !== previous.payload
      || data.source !== previous.source || data.destination !== previous.destination) return undefined;
  const count = overlapCounts(previous);
  return `Historical context · Registry ${previous.pin} (${previous.observed}) covered ${distinctRanges(previous.sourceRanges)} observed source ranges. ${count.ranges} overlapped ${count.entries} migration entries. This inspection does not reverify or resolve those findings.`;
}
const fields = [['Cooling down', 'cooling_down', 'coolingDown'], ['Halt at CUP height', 'halt_at_cup_height', 'haltAtCupHeight'],
  ['Halted', 'is_halted', 'isHalted']];
const originalSource = 'Anonymous public IC queries with SDK query-signature verification. The recorded Governance bracket, routing and location observations were taken separately at the stated times.';

export function recordedSubnetOperation(id = '145487') {
  const row = recorded.observations.find(item => String(item.id) === String(id) && [7, 59].includes(item.initial.function));
  if (!row) return undefined;
  const initial = row.initial;
  const merge = initial.function === 59;
  const instruction = initial.instruction;
  const subnets = merge ? recorded.subnets : recorded.subnets.filter(item => item.id === instruction.subnet_id.__principal__);
  return {
    id: String(id), pin: recorded.pin, title: initial.title, observed: initial.time, finalTime: row.final.time,
    function: initial.function, payload: initial.payloadSha256, lifecycle: initial.status, bracket: initial.status === row.final.status,
    provenance: originalSource, geographyObserved: locations.observedAt, merge,
    source: merge ? instruction.source_subnet.__principal__ : instruction.subnet_id.__principal__,
    destination: merge ? instruction.destination_subnet.__principal__ : undefined,
    requested: merge ? undefined : Object.fromEntries(fields.map(([, name]) => [name, option(instruction[name])])),
    subnets: subnets.map(item => {
      const nodes = locations.locations.filter(node => item.members.includes(node.id));
      return { ...item, points: nodes,
        diversity: [['Operators', 'operator'], ['Providers', 'provider'], ['Data centres', 'dc']]
          .map(([label, key]) => [label, nodes.filter(node => !node[key]).length, new Set(nodes.map(node => node[key]).filter(Boolean)).size]) };
    }),
    otherFields: [],
    sourceRanges: merge ? recorded.sourceRanges.map(recordRange) : [],
    overlaps: merge ? recorded.overlaps.map(recordRange) : undefined,
    issues: [],
    related: merge ? [['145466', 'Remove the ten overlapping migration entries'],
      ['145483', 'Set qj5wi cooling down'], ['145484', 'Set qj5wi halt at CUP height'],
      ['145485', 'Set pae4o halt at CUP height'], ['145488', 'Install the retrospective merge recorder']] : [],
    technical: { recorded, topologySupplement: locations },
  };
}

export async function liveSubnetOperation(response) {
  const row = response.outcome.Ok;
  const instruction = option(row.operation);
  const creation = option(row.creation ?? []);
  const pin = String(option(response.registry_version) ?? '');
  const merge = instruction?.Merge;
  const config = instruction?.Configure;
  const kind = Object.keys(row.kind)[0];
  const functionId = option(row.function);
  const intakeRequest = migrationIntakeRequest(functionId);
  const payload = option(row.payload_hash) && hex(option(row.payload_hash));
  const rollout = kind === 'Unsupported' && !instruction && functionId === boundaryRolloutFunction
    ? await boundaryRollout(row, response.receipts, payload) : undefined;
  const receiptTime = value => {
    const receipt = response.receipts.find(receipt => receipt.id === value.receipt);
    return receipt && time(receipt.observed_at);
  };
  return {
    id: String(row.proposal), pin, title: option(row.title),
    lifecycle: row.lifecycle, observed: receiptTime(row.initial), finalTime: option(row.final_proposal) && receiptTime(option(row.final_proposal)),
    function: functionId, kind, payload, rollout, bracket: row.lifecycle_bracket,
    ...(creation && { creation: creationReview(creation, pin, row.lifecycle_bracket) }),
    ...(kind === 'Unsupported' && !instruction && intakeRequest && payload === unitPayload
      ? { migrationIntake: intakeRequest } : {}),
    provenance: 'Reviewer used replicated inter-canister source reads.',
    merge: Boolean(merge), source: merge ? text(merge.source_subnet) : config && text(config.subnet),
    destination: merge && text(merge.destination_subnet),
    requested: config && Object.fromEntries(fields.map(([, name]) => [name, option(config[name])])),
    subnets: row.subnets.map(item => ({
      id: text(item.subnet), members: item.members.map(text), coolingDown: item.cooling_down,
      haltAtCupHeight: item.halt_at_cup_height, isHalted: item.is_halted,
      diversity: (option(item.topology)?.distributions ?? []).map(([dimension, groups]) =>
        [Object.keys(dimension)[0], groups.unknown, groups.groups.length]),
      points: item.points.map(([id, lat, lon, dc]) => ({ id: text(id), dc, point: { lat, lon } })),
    })),
    otherFields: config?.unreviewed_fields ?? [],
    sourceRanges: ranges(row.source_ranges), overlaps: option(row.migration_overlap)?.map(row => recordRange({
      start: text(row.range.start), end: text(row.range.end),
    })),
    issues: row.issues, related: [], technical: response,
  };
}

function rolloutVoting({ rewardStatus, deadline }) {
  const status = rewardStatus === 1 ? 'Accepting votes at the Governance observation'
    : [2, 3].includes(rewardStatus) ? 'Voting closed at the Governance observation' : 'Voting eligibility unavailable';
  return status + (deadline ? '. Observed deadline ' + deadline : '') + '.';
}

function findings(data) {
  if (data.creation) return creationFindings(data.creation, data.pin);
  if (data.rollout) return [
    `The instruction sets the registered GuestOS version to ${data.rollout.version} for ${data.rollout.nodes.length} existing API Boundary ${data.rollout.nodes.length === 1 ? 'Node' : 'Nodes'}. The roster stays the same.`,
    'The nodes must already be registered as API Boundary Nodes and the version must be elected. This review has no Registry observations to check these requirements or compare versions before and after. Running software and node health require separate evidence.',
    rolloutVoting(data.rollout),
  ];
  if (data.kind === 'Unsupported' && data.function === boundaryRolloutFunction) return [
    'NNS function 47 updates the registered GuestOS version of selected API Boundary Nodes. The available executable could not verify the target nodes and requested version.',
  ];
  if (data.migrationIntake) return [
    `The instruction asks the migration canister to ${data.migrationIntake} intake for new canister migration requests. It names no individual migration and changes no subnet roster.`,
    'Governance status describes the proposal. Current intake and the outcome of individual migrations require separate evidence.',
  ];
  if (data.kind === 'Unsupported' && migrationIntakeRequest(data.function)) return [
    `NNS function ${data.function} concerns migration intake. The observed payload could not be verified as the expected unit instruction.`,
  ];
  if (!data.source) return [
    data.function ? 'NNS function ' + data.function + '.' : data.kind === 'InstallCode' ? 'Native Governance InstallCode action.' : 'The Governance action is outside the supported review types.',
    'Affected scope is unresolved in this review.',
  ];
  if (!data.merge) return [
    'The instruction changes only supplied configuration fields. Registry flags alone do not establish a halted CUP, drained streams or synchronization.',
    data.otherFields.length ? 'Additional supplied fields are shown without evaluating their execution effects.' : '',
  ].filter(Boolean);
  const count = overlapCounts(data);
  const observed = distinctRanges(data.sourceRanges);
  return [
    'If executed successfully, this instruction changes canister routing from the source to the destination. Both Registry subnet records and their node rosters remain in place.',
    `Checked routing shards yielded ${observed} distinct source ${observed === 1 ? 'range' : 'ranges'}. The routing inventory is incomplete.`,
    count?.entries ? `${count.ranges} observed source ${count.ranges === 1 ? 'range overlaps' : 'ranges overlap'} ${count.entries} migration ${count.entries === 1 ? 'entry' : 'entries'}. The audited mutation rejects while those overlaps remain.`
      : count && observed ? 'No overlap was found among the observed source ranges. Other ranges remain unchecked.'
        : 'The observed data do not establish overlap coverage.',
    earlierMergeFinding(data),
    'Range counts describe address coverage. Canister count and load require separate observations.',
    'Registry flags describe configuration. Halted CUP attainment, recovery, synchronization, subnet deletion and service health require separate operational evidence.',
  ].filter(Boolean);
}

function registryObservationTimes(data) {
  const records = data.technical?.recorded?.registryRecords;
  const relevant = item => /^(canister_migrations|canister_ranges_|routing_table|subnet_record_)/.test(item)
    || (data.creation && /^(node_record_|node_operator_record_|data_center_record_|api_boundary_node_)/.test(item));
  if (records) return records.filter(row => relevant(row.key) && row.receipt?.observedAt)
    .map(row => [row.key, row.receipt.observedAt]);
  return (data.technical?.receipts ?? []).filter(row => relevant(row.item))
    .map(row => [row.item, time(BigInt(row.observed_at))]);
}

function configuration(data) {
  const before = data.bracket && data.subnets.find(item => item.id === data.source);
  return fields.map(([label, name, key]) => [label, flag(before?.[key]), data.requested[name] === undefined
    ? 'Omitted' : flag(data.requested[name])]);
}

const rosterMapName = (data, role) => `proposal-${data.id}-${{
  result: 'projected-hosting-committee', creation: 'proposed-roster',
}[role] ?? role + '-registered-roster'}-registry-${data.pin}.png`;
const topologyHeaders = ['Registered topology', ...mergeTopologyLabels];
const topologyNote = 'Shares use each full committee. The ≥ sign marks a lower bound when some registrations are unresolved. The two concentration measures count groups needed to reach their stated node thresholds. Geographic distances describe registered locations.';
const missingTopology = 'Full topology distributions are unavailable in this retained evidence.';

function rosterMap(roster, data, id) {
  const geography = mapLocations(roster.members);
  const view = { width: 1600, height: 790 };
  const header = 116;
  const canvas = el('canvas');
  canvas.width = view.width;
  canvas.height = view.height + header;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f7fbfb';
  ctx.fillRect(0, 0, canvas.width, header);
  ctx.fillStyle = '#132637';
  ctx.font = 'bold 24px system-ui';
  ctx.fillText('Proposal #' + data.id + ' · ' + roster.label, 20, 30);
  ctx.font = '16px system-ui';
  ctx.fillText('Registry ' + data.pin + (roster.scope ? ' · Subnet ' + roster.scope : ' · Proposed nodes’ registered locations'), 20, 56);
  ctx.fillText(mapCoverage(geography, true, roster.role === 'creation' ? 'proposed nodes' : undefined)
    + ' · Dotted halo: co-located nodes', 20, 80);
  ctx.fillText('Case ' + id, 20, 103);
  const projection = mapProjection(view, fitLocations(geography.locations, view));
  const scene = mapScene(geography, projection.project, view);
  ctx.translate(0, header);
  ctx.beginPath();
  ctx.rect(0, 0, view.width, view.height);
  ctx.clip();
  drawMap(ctx, scene, projection.project);
  return canvas;
}

export function subnetOperationMarkdown(data, draft, style = {}, rosters = []) {
  const profile = mergeProfile(data);
  const comparison = data.requested && markdownTable({ headers: ['Configuration field', 'Observed', 'Requested'],
    rows: configuration(data).map(([label, before, requested]) => requested === 'Omitted' || requested === before || before === 'Unavailable'
      ? [label, before, requested] : [label, { text: before, role: 'del' }, { text: requested, role: 'ins' }]) });
  return [
    '# ' + escape(style.heading || 'Proposal review') + ' · [#' + data.id + '](' + dashboardUrl('proposal', data.id) + ')',
    style.attribution && escape(style.attribution),
    ...(style.links ?? []).map(({ label, url }) => `[${escape(label)}](${url})`),
    ...reviewDecision(draft),
    data.title && escape(data.title),
    escape(lifecycleText(data.lifecycle) + ' at the Governance observation ' + data.observed + '.'),
    data.pin && 'Registry ' + data.pin + (data.bracket ? ' · lifecycle bracket retained.' : ' · before-state unverified.'),
    data.finalTime && 'Final Governance observation ' + data.finalTime + '.',
    profile && '## Proposed hosting committee\n\n' + escape(profile.summary),
    profile?.source && 'Before the instruction, the source’s ' + profile.source.members.length
      + '-member committee hosts its routed workload. After the instruction, that workload would share the '
      + profile.destination.members.length + '-member destination committee. Range counts do not measure actual load.',
    data.source && '**Source** · `' + data.source + '`' + (data.destination ? '\n\n**Destination** · `' + data.destination + '`' : ''),
    ...findings(data).map(escape),
    ...(data.creation ? creationMarkdown(data.creation) : []),
    data.rollout && ['**Target nodes**', ...data.rollout.nodes.map(id => '- [' + id + '](' + dashboardUrl('node', id) + ')')].join('\n'),
    ...rosters.filter(({ role }) => role === 'result' || role === 'creation').flatMap(({ role, label, members }) => [
      '![' + label + '](' + rosterMapName(data, role) + ')',
      role === 'creation' && escape(mapCoverage(mapLocations(members), true, 'proposed nodes') + '.'),
    ].filter(Boolean)),
    profile && (profile.rows.length ? [markdownTable({ headers: topologyHeaders, rows: profile.rows }), escape(topologyNote),
      ...profile.distributions.filter(item => item.rows.length).map(item =>
        collapsed(escape(item.label) + ' by registered group',
          markdownTable({ headers: ['Committee', 'Group', 'Members'], rows: item.rows })))]
      .join('\n\n') : escape(missingTopology)),
    comparison,
    data.otherFields.length && markdownTable({ headers: ['Additional supplied field', 'Requested value'], rows: data.otherFields }),
    data.merge && data.bracket && data.subnets.length && markdownTable({ headers: ['Subnet', 'Registered members', 'Cooling down', 'Halt at CUP height', 'Halted'],
      rows: data.subnets.map(row => [row.id, String(row.members.length), flag(row.coolingDown), flag(row.haltAtCupHeight), flag(row.isHalted)]) }),
    ...rosters.filter(({ role }) => role === 'source' || role === 'destination')
      .map(({ role, label }) => '[' + label + '](' + rosterMapName(data, role) + ')'),
    ...data.issues.map(escape),
    data.related.length && '**Historically recorded related proposals**',
    ...data.related.map(([id, description]) => '- [#' + id + '](' + dashboardUrl('proposal', id) + ') · ' + escape(description)),
    escape(data.provenance),
    style.footer,
  ].filter(Boolean).join('\n\n') + '\n';
}

export async function subnetOperationRecord(data, { body = pretty(data), id, preparedWire } = {}) {
  const size = encode.encode(body);
  id ??= await sha256(size);
  return { key: 'subnet-operation/' + id, id, body, proposal: data.id, registry: data.pin,
    bytes: size.length + (preparedWire?.length ?? 0), ...(preparedWire && { preparedWire }) };
}

export function mountSubnetOperation({ back, onSaved, backLabel = 'Back to reviewing views' }) {
  const title = Object.assign(el('h2', 'Subnet operations review'), { tabIndex: -1 });
  const content = el('div');
  const status = styled('p', 'status');
  status.setAttribute('role', 'status');
  const section = styled('section', 'detail-section subnet-operation-review', title, action(backLabel, back), content);
  const maps = [];
  let publicationChanged;
  function clear() {
    if (publicationChanged) document.removeEventListener(publicationSettingsChanged, publicationChanged);
    publicationChanged = undefined;
    maps.splice(0).forEach(map => map.dispose());
    content.replaceChildren();
    title.textContent = 'Subnet operations review';
    status.textContent = '';
  }
  const attempt = async (active, run) => {
    try { await run(); } catch (error) { if (active()) status.textContent = error.message; }
  };
  async function show(data, state, active, link, evidence = pretty(data), retainedId, wire) {
    const caseRow = await subnetOperationRecord(data, { body: evidence, id: retainedId, preparedWire: wire });
    const { id } = caseRow;
    const stored = await readCases();
    if (!active()) return;
    const existing = stored.find(row => row.key === caseRow.key);
    const certified = existing?.preparedWire ?? wire;
    if (!retainedId && !certified && (data.source || data.creation || data.migrationIntake || data.rollout) && !existing) {
      try {
        await writeCaseRowsIf(active, caseRow);
        if (active()) onSaved?.();
      } catch (error) {
        if (active()) status.textContent = 'The case could not be retained. Its evidence is available to download. ' + error.message;
      }
    }
    if (!active()) return;
    title.replaceChildren(dashboardLink('proposal', data.id, '#' + data.id),
      ' · ' + (data.merge ? 'Subnet merge' : data.source ? 'Subnet configuration' : data.creation ? 'Subnet creation'
        : data.migrationIntake ? 'Canister migration intake' : data.rollout ? 'API Boundary version rollout' : 'Proposal instruction'),
      ' · ' + state + (data.pin ? ' · Registry ' + data.pin : ' · Instruction only'));
    const draftKey = 'subnet-operation-draft/' + id;
    const draft = stored.find(row => row.key === draftKey)?.value ?? { vote: pendingVote };
    let template = stored.find(row => row.key === 'publication')?.value?.template;
    const publicationStatus = styled('p', 'status');
    publicationStatus.setAttribute('role', 'status');
    const rosters = [];
    const profile = mergeProfile(data);
    async function publish(run) {
      try { if (active()) await run(); }
      catch (error) { if (active()) publicationStatus.textContent = error.message; }
    }
    function png(roster) {
      roster.png ??= mapPng(rosterMap(roster, data, id)).catch(error => {
        roster.png = undefined;
        throw error;
      });
      return roster.png;
    }
    function addRoster({ role, scope, label, members }, options) {
      const map = nodeMap({ existing: true, membershipLabel: label + ' members', ...options });
      maps.push(map);
      const roster = { role, scope, label, members };
      rosters.push(roster);
      map.update({ key: id + '/' + role, members });
      return [map.section, action('Download ' + label.toLowerCase() + ' PNG', () => void publish(async () => {
        const bytes = await png(roster);
        if (active()) saveFile(rosterMapName(data, role), bytes, 'image/png');
      }))];
    }
    if (data.merge && data.bracket) {
      const views = styled('div', 'subnet-operation-maps');
      const context = el('details', el('summary', 'Registered input roster maps'), styled('div', 'subnet-operation-maps'));
      const inputViews = context.lastElementChild;
      const roles = [['source', data.source, 'Source subnet registered roster'], ['destination', data.destination, 'Destination subnet registered roster']];
      if (profile) roles.unshift(['result', data.destination, 'Projected hosting committee']);
      for (const [role, scope, label] of roles) {
        const subnet = data.subnets.find(row => row.id === scope);
        if (!subnet) continue;
        const point = new Map(subnet.points.map(item => [item.id, item]));
        const labels = shortIds(subnet.members);
        const members = subnet.members.map(id => ({ id, role: 'Retained', label: labels.get(id), ...point.get(id) }));
        const target = role === 'result' ? views : inputViews;
        target.append(el('section', el('h3', label, ' · ', dashboardLink('subnet', scope, scope.slice(0, 5))),
          el('p', subnet.members.length + ' registered members at Registry ' + data.pin),
          data.geographyObserved && el('p', 'Pinned location replies observed ' + data.geographyObserved + '.'),
          ...addRoster({ role, scope, label, members }),
          role !== 'result' && subnet.diversity.length ? table(['Registered group', 'Unresolved members', 'Distinct groups'],
            subnet.diversity.map(([dimension, ...counts]) => [dimensionLabels[dimension] ?? dimension, ...counts])) : null));
      }
      if (views.childElementCount) content.append(views);
      if (profile) {
        const view = mergeTopologyView(profile);
        if (view) {
          if (view.missing) content.append(el('p', view.missing + ' topology is unavailable from retained evidence.'));
          content.append(topologyComparison(view.topology, 'Registered topology comparison', view.options));
        } else {
          content.append(el('details', el('summary', 'Registered topology comparison'), el('p', missingTopology)));
        }
      }
      if (inputViews.childElementCount) content.append(context);
    }
    if (data.creation) {
      const { points, members: ids } = data.creation;
      const locations = new Map(points?.map(item => [item.id, item]));
      const labels = shortIds(ids);
      const members = ids.map(id => ({ id, role: 'Retained', label: labels.get(id), ...locations.get(id) }));
      if (mapLocations(members).mapped) {
        const label = 'Proposed roster map';
        content.append(el('details', el('summary', label),
          el('p', 'Locations are registered at Registry ' + data.pin + ' for the nodes named in the executable.'),
          ...addRoster({ role: 'creation', label, members }, {
            membershipLabel: 'Proposed roster', memberLabel: 'Proposed node', population: 'proposed nodes',
          })));
      } else if (points) {
        content.append(el('p', 'Registered locations are unavailable for the proposed roster at this pin.'));
      }
      content.append(...renderCreation(data.creation));
    }
    const preview = styled('article', 'markdown-preview');
    const generated = markdownCopyField();
    const vote = Object.assign(el('input'), { value: draft.vote ?? pendingVote, maxLength: 80 });
    const summary = Object.assign(el('textarea'), { value: draft.summary ?? '', placeholder: summaryPrompt, maxLength: 2000, rows: 3 });
    const choices = data.merge || data.creation ? publicationChoices(draft, saveDraft) : undefined;
    const markdown = options => choices
      ? publicationReview((value, text, style) => subnetOperationMarkdown(value, text, style, rosters),
        data, { vote: draft.vote, summary: draft.summary }, options.template)
      : subnetOperationMarkdown(data, draft);
    let rendered, editingRevision = 0;
    const prefix = 'subnet-operation-package/' + id + '/';
    const downloads = el('div');
    const packageRows = rows => rows.filter(row => row.key.startsWith(prefix))
      .sort((a, b) => (b.preparedAt ?? 0) - (a.preparedAt ?? 0));
    let packages = packageRows(stored);
    function buttons() {
      downloads.replaceChildren(...packages.map((row, index) =>
        action((index === 0 ? 'Download prepared ZIP ' : 'Download earlier ZIP ') + row.revision.slice(0, 12), () => {
          if (active()) saveFile('subnet-operation-' + data.id + '-' + row.revision.slice(0, 12) + '.zip', row.zip, 'application/zip');
        })));
    }
    function draw(edited = false) {
      editingRevision++;
      generated.clear();
      try {
        const options = choices && publicationOptions(draft, template);
        if (choices) choices.show(options);
        rendered = markdown(options);
        renderPublicationPreview(preview, rendered);
        publicationStatus.textContent = edited && packages.length ? 'Review changed. Prepare a new ZIP to include these edits.' : '';
      } catch (error) {
        rendered = undefined;
        preview.replaceChildren();
        publicationStatus.textContent = error.message;
      }
    }
    function saveDraft() {
      if (!active()) return;
      draft.vote = vote.value;
      draft.summary = summary.value;
      const value = { ...draft };
      draw(true);
      void publish(() => writeCaseRowsIf(active, { key: draftKey, value, bytes: encode.encode(pretty(value)).length }));
    }
    vote.addEventListener('input', saveDraft);
    summary.addEventListener('input', saveDraft);
    if (choices) {
      publicationChanged = event => {
        if (!active()) return;
        template = event.detail;
        draw(true);
      };
      document.addEventListener(publicationSettingsChanged, publicationChanged);
    }
    draw();
    buttons();
    const copy = action('Copy review Markdown', () => void publish(async () => {
      const ticket = editingRevision;
      if (!rendered) throw new Error('Correct the publication settings before copying.');
      await generated.copy(rendered, () => active() && ticket === editingRevision, publicationStatus);
    }));
    const prepare = action('Prepare and retain ZIP', () => void publish(async () => {
      if (prepare.disabled) return;
      if (!rendered) throw new Error('Correct the publication settings before preparing the ZIP.');
      const current = rendered, ticket = editingRevision;
      const currentDraft = () => active() && ticket === editingRevision;
      prepare.disabled = true;
      publicationStatus.textContent = 'Preparing ZIP…';
      try {
        const files = [['review.md', encode.encode(current)], ['evidence.json', encode.encode(evidence)]];
        if (certified) files.push(['certified-snapshot.didbin', certified]);
        for (const roster of rosters) files.push([rosterMapName(data, roster.role), await png(roster)]);
        const rosterEntries = await Promise.all(rosters.map(async ({ role, scope, members }) => [role, {
          subnet: scope, image: rosterMapName(data, role), members: members.length,
          basis: role === 'result' ? 'projected hosting from observed destination roster'
            : role === 'creation' ? 'proposed roster from the executable' : 'observed registered roster',
          ...(role === 'creation' && { located: mapLocations(members).mapped }),
          rosterSha256: await sha256(encode.encode(JSON.stringify(members.map(member => member.id)))),
        }]));
        const manifest = { schema: 'ic-widgets-subnet-operation-package/1', proposal: data.id, registry: data.pin,
          caseSha256: id, ...(rosterEntries.length && { rosters: Object.fromEntries(rosterEntries) }),
          files: Object.fromEntries(await Promise.all(files.map(async ([name, bytes]) => [name, await sha256(bytes)]))) };
        const manifestBytes = encode.encode(pretty(manifest) + '\n');
        const revision = await sha256(manifestBytes);
        const key = prefix + revision;
        if (!currentDraft()) return;
        const previous = packageRows(await readCases()).find(row => row.key === key);
        if (!currentDraft()) return;
        const zip = previous?.zip ?? reviewZip([...files, ['manifest.json', manifestBytes]]);
        await writeCaseRowsIf(currentDraft, { key, revision, zip, bytes: zip.size, preparedAt: Date.now() });
        const rows = await readCases();
        if (currentDraft()) {
          packages = packageRows(rows);
          buttons();
          publicationStatus.textContent = 'Package prepared and retained · ' + revision.slice(0, 12);
        }
      } finally { if (active()) prepare.disabled = false; }
    }));
    content.prepend(el('div',
      el('p', lifecycleText(data.lifecycle) + ' · Governance observation ' + data.observed),
      data.finalTime && el('p', 'Final Governance observation ' + data.finalTime),
      profile && el('p', el('strong', 'Proposed result · '), profile.summary),
      ...findings(data).map(finding => el('p', finding)),
      data.rollout && (data.rollout.nodes.length === 1
        ? el('p', 'Target node ', dashboardLink('node', data.rollout.nodes[0], data.rollout.nodes[0]))
        : el('details', el('summary', 'Target nodes'), el('ul',
          data.rollout.nodes.map(id => el('li', dashboardLink('node', id, id)))))),
      data.merge && data.sourceRanges.length ? el('details', el('summary', 'Observed source routing ranges'),
        table(['Start', 'End', 'Projected destination on execution'], data.sourceRanges.map(pair => [...pair, data.destination]))) : null,
      link));
    if (certified && !retainedId && !existing) {
      const retain = action('Retain operation evidence', () => void publish(async () => {
        retain.disabled = true;
        try {
          await insertCaseRow(caseRow, active);
          if (active()) {
            retain.replaceWith(el('p', 'Operation evidence saved in this browser.'));
            await onSaved?.();
          }
        } finally { if (active()) retain.disabled = false; }
      }));
      content.append(retain);
    }
    const registryTimes = registryObservationTimes(data);
    content.append(el('label', 'Vote', vote), el('label', 'Reviewer summary', summary), ...(choices?.fields ?? []),
      preview, styled('div', 'controls', prepare, copy), publicationStatus, generated.label, downloads,
      el('details', el('summary', 'Technical evidence'), el('p', 'Executable SHA-256 ' + (data.payload ?? 'unavailable')),
        registryTimes.length ? table(['Registry record', 'Original observation time'], registryTimes) : null,
        action('Download evidence JSON', () => {
          if (active()) saveFile('subnet-operation-' + data.id + '.json', evidence, 'application/json');
        })));
    if (!status.textContent) status.textContent = state === 'Live' ? 'Inspection complete.' : state + ' case opened.';
    title.focus();
  }
  return { section, show: (data, state, active, link) => attempt(active, () => show(data, state, active, link)),
    showPrepared: (data, active, wire) => attempt(active, () => show(data, 'Certified prepared', active, undefined, undefined, undefined, wire)),
    open: (row, active, verifiedOperation) => attempt(active, async () => {
      if (await sha256(encode.encode(row.body)) !== row.id) throw new Error('The retained subnet operation digest does not match.');
      if (verifiedOperation && pretty(verifiedOperation) !== row.body) throw new Error('The retained case differs from its certified observation.');
      if (active()) await show(JSON.parse(row.body), 'Saved', active, undefined, row.body, row.id, row.preparedWire);
    }), clear, status };
}
