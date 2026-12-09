import recorded from '../../crates/ic-sources/tests/fixtures/subnet-operations-67096/summary.json' with { type: 'json' };
import locations from '../../crates/ic-sources/tests/fixtures/subnet-operations-67096/topology/topology-supplement.json' with { type: 'json' };
import { sha256 } from './review-case.js';
import { readCases, writeCaseRowsIf } from './review-case-store.js';
import { renderPublicationPreview, reviewZip } from './review-export.js';
import { escape, markdownTable } from './review-markdown.js';
import { shortIds } from './detail-model.js';
import { nodeMap } from './map-interaction.js';
import { dashboardLink, dashboardUrl } from './dashboard.js';
import { lifecycleText } from './administration-review.js';
import { action, el, hex, option, saveFile, styled, table, time } from './view.js';

const encode = new TextEncoder();
const pretty = value => JSON.stringify(value, (_, item) => typeof item === 'bigint' ? String(item)
  : item instanceof Uint8Array ? { hex: hex(item) } : item, 2);
const text = id => id.toText();
const flag = value => value === undefined ? 'Unavailable' : value ? 'True' : 'False';
const ranges = values => values.map(row => [text(row.start), text(row.end)]);
const recordRange = row => [row.start, row.end];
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

export function liveSubnetOperation(response) {
  const row = response.outcome.Ok;
  const instruction = option(row.operation);
  const merge = instruction?.Merge;
  const config = instruction?.Configure;
  const receiptTime = value => {
    const receipt = response.receipts.find(receipt => receipt.id === value.receipt);
    return receipt && time(receipt.observed_at);
  };
  return {
    id: String(row.proposal), pin: String(option(response.registry_version) ?? ''), title: option(row.title),
    lifecycle: row.lifecycle, observed: receiptTime(row.initial), finalTime: option(row.final_proposal) && receiptTime(option(row.final_proposal)),
    function: option(row.function), kind: Object.keys(row.kind)[0],
    payload: option(row.payload_hash) && hex(option(row.payload_hash)), bracket: row.lifecycle_bracket,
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

function findings(data) {
  if (!data.source) return [
    data.function ? 'NNS function ' + data.function + '.' : data.kind === 'InstallCode' ? 'Native Governance InstallCode action.' : 'The Governance action is outside the supported review types.',
    'Affected scope is unresolved in this review.',
  ];
  if (!data.merge) return [
    'The instruction changes only supplied configuration fields. Registry flags alone do not establish a halted CUP, drained streams or synchronization.',
    data.otherFields.length ? 'Additional supplied fields are shown without evaluating their execution effects.' : '',
  ].filter(Boolean);
  return [
    'If executed successfully, this instruction changes canister routing from the source to the destination. Both Registry subnet records and their node rosters remain in place.',
    data.sourceRanges.length ? `${data.sourceRanges.length} source ranges were found in the checked routing shards. Full routing inventory coverage is unknown.`
      : 'No source range was established in the checked shards. Full routing inventory coverage is unknown.',
    data.overlaps?.length ? `${data.overlaps.length} observed source ranges overlap migration entries. The audited mutation rejects while those overlaps remain.`
      : data.overlaps ? 'No overlap was found among the observed source ranges. Unchecked routing shards remain outside this finding.'
        : 'Migration overlap could not be checked.',
    'Destination recovery, propagation, source removal and service health are separate operational outcomes.',
  ];
}

function configuration(data) {
  const before = data.bracket && data.subnets.find(item => item.id === data.source);
  return fields.map(([label, name, key]) => [label, flag(before?.[key]), data.requested[name] === undefined
    ? 'Omitted' : flag(data.requested[name])]);
}

export function subnetOperationMarkdown(data, draft) {
  const comparison = data.requested && markdownTable({ headers: ['Configuration field', 'Observed', 'Requested'],
    rows: configuration(data).map(([label, before, requested]) => requested === 'Omitted' || requested === before || before === 'Unavailable'
      ? [label, before, requested] : [label, { text: before, role: 'del' }, { text: requested, role: 'ins' }]) });
  return [
    '# Proposal review · [#' + data.id + '](' + dashboardUrl('proposal', data.id) + ')',
    draft.vote && '**VOTE** · ' + escape(draft.vote),
    draft.summary && '**Reviewer summary** · ' + escape(draft.summary),
    data.title && escape(data.title),
    escape(lifecycleText(data.lifecycle) + ' at the Governance observation ' + data.observed + '.'),
    data.pin && 'Registry ' + data.pin + (data.bracket ? ' · lifecycle bracket retained.' : ' · before-state unverified.'),
    data.finalTime && 'Final Governance observation ' + data.finalTime + '.',
    data.source && '**Source** · `' + data.source + '`' + (data.destination ? '\n\n**Destination** · `' + data.destination + '`' : ''),
    ...findings(data).map(escape),
    comparison,
    data.otherFields.length && markdownTable({ headers: ['Additional supplied field', 'Requested value'], rows: data.otherFields }),
    data.merge && data.bracket && data.subnets.length && markdownTable({ headers: ['Subnet', 'Registered members', 'Cooling down', 'Halt at CUP height', 'Halted'],
      rows: data.subnets.map(row => [row.id, String(row.members.length), flag(row.coolingDown), flag(row.haltAtCupHeight), flag(row.isHalted)]) }),
    ...data.issues.map(escape),
    ...data.related.map(([id, description]) => '- [#' + id + '](' + dashboardUrl('proposal', id) + ') · ' + escape(description)),
    escape(data.provenance),
  ].filter(Boolean).join('\n\n') + '\n';
}

export function mountSubnetOperation({ back, onSaved }) {
  const title = Object.assign(el('h2', 'Subnet operations review'), { tabIndex: -1 });
  const content = el('div');
  const status = styled('p', 'status');
  status.setAttribute('role', 'status');
  const section = styled('section', 'detail-section subnet-operation-review', title, action('Back to reviewing views', back), content, status);
  const maps = [];
  let generation = 0;
  function clear() { generation++; maps.splice(0).forEach(map => map.dispose()); content.replaceChildren(); }
  const attempt = async run => { try { await run(); } catch (error) { status.textContent = error.message; } };
  async function show(data) {
    clear();
    const ticket = generation;
    const active = () => ticket === generation && section.isConnected;
    title.replaceChildren(dashboardLink('proposal', data.id, '#' + data.id), ' · ' + (data.merge ? 'Subnet merge' : data.source ? 'Subnet configuration' : 'Proposal instruction'));
    const evidence = pretty(data);
    const id = await sha256(encode.encode(evidence));
    const stored = await readCases();
    if (!active()) return;
    const caseKey = 'subnet-operation/' + id;
    if (data.source && !stored.some(row => row.key === caseKey)) {
      try {
        await writeCaseRowsIf(active, { key: caseKey, id, body: evidence, proposal: data.id, registry: data.pin,
          bytes: encode.encode(evidence).length });
        if (active()) onSaved?.();
      } catch (error) {
        if (active()) status.textContent = 'The case could not be retained. Its evidence is available to download. ' + error.message;
      }
    }
    if (!active()) return;
    const draftKey = 'subnet-operation-draft/' + id;
    const draft = stored.find(row => row.key === draftKey)?.value ?? { vote: 'Pending' };
    if (data.merge && data.bracket) {
      const views = styled('div', 'subnet-operation-maps');
      for (const [scope, label] of [[data.source, 'Source subnet'], [data.destination, 'Destination subnet']]) {
        const subnet = data.subnets.find(row => row.id === scope);
        if (!subnet) continue;
        const map = nodeMap({ existing: true, membershipLabel: label + ' members' });
        maps.push(map);
        const point = new Map(subnet.points.map(item => [item.id, item]));
        const labels = shortIds(subnet.members);
        const members = subnet.members.map(id => ({ id, role: 'Retained', label: labels.get(id), ...point.get(id) }));
        views.append(el('section', el('h3', label, ' · ', dashboardLink('subnet', scope, scope.slice(0, 5))),
          el('p', subnet.members.length + ' registered members at Registry ' + data.pin),
          data.geographyObserved && el('p', 'Pinned location replies observed ' + data.geographyObserved + '.'),
          map.section, subnet.diversity.length ? table(['Registered group', 'Unresolved members', 'Distinct groups'], subnet.diversity) : null));
        map.update({ key: id + '/' + scope, members });
      }
      content.append(views);
    }
    const preview = styled('article', 'markdown-preview');
    const vote = Object.assign(el('input'), { value: draft.vote ?? '', maxLength: 80 });
    const summary = Object.assign(el('textarea'), { value: draft.summary ?? '', maxLength: 2000, rows: 3 });
    const draw = () => renderPublicationPreview(preview, subnetOperationMarkdown(data, draft));
    function saveDraft() {
      draft.vote = vote.value;
      draft.summary = summary.value;
      const value = { ...draft };
      draw();
      void attempt(() => writeCaseRowsIf(active, { key: draftKey, value, bytes: encode.encode(pretty(value)).length }));
    }
    vote.addEventListener('input', saveDraft);
    summary.addEventListener('input', saveDraft);
    draw();
    const prefix = 'subnet-operation-package/' + id + '/';
    const downloads = el('div');
    const buttons = rows => downloads.replaceChildren(...rows.filter(row => row.key.startsWith(prefix)).map(row =>
      action('Download prepared ZIP ' + row.revision.slice(0, 12), () => {
        if (active()) saveFile('subnet-operation-' + data.id + '.zip', row.zip, 'application/zip');
      })));
    buttons(stored);
    const prepare = action('Prepare and retain ZIP', () => void attempt(async () => {
      const markdown = subnetOperationMarkdown(data, draft);
      const files = [['review.md', encode.encode(markdown)], ['evidence.json', encode.encode(evidence)]];
      const manifest = { schema: 'ic-widgets-subnet-operation-package/1', proposal: data.id, registry: data.pin,
        caseSha256: id, files: Object.fromEntries(await Promise.all(files.map(async ([name, bytes]) => [name, await sha256(bytes)]))) };
      const manifestBytes = encode.encode(pretty(manifest) + '\n');
      const revision = await sha256(manifestBytes);
      if (!active() || markdown !== subnetOperationMarkdown(data, draft)) return;
      const zip = reviewZip([...files, ['manifest.json', manifestBytes]]);
      await writeCaseRowsIf(() => active() && markdown === subnetOperationMarkdown(data, draft),
        { key: prefix + revision, revision, zip, bytes: zip.size });
      if (active()) buttons(await readCases());
    }));
    content.prepend(el('p', lifecycleText(data.lifecycle) + ' · ' + data.observed),
      ...findings(data).map(finding => el('p', finding)),
      data.merge && data.sourceRanges.length ? el('details', el('summary', 'Observed source routing ranges'),
        table(['Start', 'End', 'Projected destination on execution'], data.sourceRanges.map(pair => [...pair, data.destination]))) : null);
    content.append(el('label', 'Vote', vote), el('label', 'Reviewer summary', summary), preview, prepare, downloads,
      el('details', el('summary', 'Technical evidence'), el('p', 'Executable SHA-256 ' + (data.payload ?? 'unavailable')),
        action('Download evidence JSON', () => saveFile('subnet-operation-' + data.id + '.json', evidence, 'application/json'))));
    title.focus();
  }
  return { section, show: data => attempt(() => show(data)), open: row => attempt(async () => {
    clear();
    const ticket = generation;
    if (await sha256(encode.encode(row.body)) !== row.id) throw new Error('The retained subnet operation digest does not match.');
    if (ticket === generation && section.isConnected) await show(JSON.parse(row.body));
  }), stop: clear, status };
}
