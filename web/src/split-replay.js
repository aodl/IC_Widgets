// Render the shared split review model for live and recorded evidence.
import { mapLocations, mapProjection, fitLocations, mapScene, drawMap } from './review-map.js';
import { collapsed, markdownTable, escape, membershipDistributionDetails, publicationCoverage, reviewDecision } from './review-markdown.js';
import { dashboardUrl } from './dashboard.js';
import { metrics as labels } from './detail-model.js';
import { mapPng, reviewZip } from './review-export.js';
import { publicationReview, splitMapLink } from './publication-preparation.js';
import { sha256 } from './review-case.js';

export const splitChildren = [['remaining', 'Remaining subnet'], ['destination', 'New subnet']];
const encode = text => new TextEncoder().encode(text);
const transition = (before, after) => '<del>' + before + '</del> → <ins>' + after + '</ins>';
const link = (type, id, label = id) => '[' + escape(label) + '](' + dashboardUrl(type, id) + ')';
const findings = {
  InvalidSource: 'The proposal does not identify a valid source subnet in this observation.',
  SourceRosterUnavailable: 'The listed subnet roster is incomplete, so the full membership could not be verified.',
  InvalidParent: 'The parent roster is empty, exceeds the review limit or contains invalid or duplicate members.',
  InvalidDestination: 'The proposed destination roster is empty, exceeds the review limit or contains an invalid node identity.',
  DuplicateDestination: 'The destination roster lists a node more than once.',
  ParentDoesNotContainDestination: 'At least one proposed destination node is absent from this parent roster.',
  UnequalPartition: 'The destination list does not divide this parent into two equal memberships.',
  PreparationLimit: 'The proposed preparation sequence exceeds the three-operation review limit.',
  IncompatiblePreparation: 'This preparation does not match the accepted proposal, source subnet or Registry pin.',
  ConflictingPreparation: 'This preparation attempts a conflicting or invalid change to the projected roster.',
  PreparationAssignmentUnavailable: 'The assignment check could not establish that every incoming node can join the source subnet.',
  PreparationAssignmentConflict: 'The retained assignment checks identified an incompatible assignment for an incoming node.',
  UnsupportedSubnetType: 'The inspected split implementation does not support the recorded source subnet type.',
  HaltedSource: 'The source subnet is halted at the captured pin. This fails an execution prerequisite.',
  SigningSource: 'The source has chain-key signing keys. The inspected split implementation disallows this configuration.',
  RentalSource: 'The recorded rental cycles schedule excludes this application subnet from splitting.',
  InvalidInitialDkgSubnet: 'The explicitly requested initial DKG subnet is invalid, unlisted or identical to the source.',
  InitialDkgEvidenceUnavailable: 'The initial DKG subnet specified by the proposal could not be verified.',
  FeatureDisabled: 'The captured evidence shows that Registry split execution is disabled.',
  FeatureEvidenceUnavailable: 'Split execution requires the feature to be enabled. The retained evidence does not establish whether it is enabled.',
  EmptyDestinationRanges: 'The proposal supplies no destination canister ranges.',
  MalformedDestinationRanges: 'A destination range has an invalid canister ID, reversed endpoints or exceeds the structural review bound.',
  UnsortedDestinationRanges: 'The destination ranges are out of the order required for upstream containment checks.',
  OverlappingDestinationRanges: 'The proposed destination ranges overlap.',
  UnhostedDestinationRanges: 'At least one proposed destination range falls outside the source routing coverage.',
  AllSourceRangesMigrated: 'The proposal would leave the continuing subnet without a routed range.',
  RoutingEvidenceUnavailable: 'The split requires the proposed ranges to belong to the source and leave it with at least one range. The routing records retained here could not establish both conditions.',
  MigrationConflict: 'The pinned migration record shows the source is involved in an active migration.',
  MigrationEvidenceUnavailable: 'The pinned migration record could not be verified. An active migration involving the source would prevent this split.',
};
export function splitFindingText(issue) {
  const [key, id] = issue.split(/[()]/);
  if (!Object.hasOwn(findings, key)) throw new Error('Unsupported split finding: ' + key);
  return (id ? 'Proposal #' + id + '. ' : '') + findings[key];
}
export function splitConfiguration(data) {
  const config = data.sourceConfig;
  return [
    'The recorded source is ' + ({ 1: 'an application subnet', 2: 'a system subnet', 4: 'a verified application subnet' }[config.subnetType]
      ?? 'subnet type ' + config.subnetType) + '. Its replica version is ' + escape(config.replicaVersion || 'unavailable')
      + ', with ' + config.signingKeys + ' configured chain-key signing keys.',
    'Under the inspected split implementation, the new subnet inherits the replica version, subnet type and applicable execution settings. It starts with fresh cryptographic state and cleared chain-key configuration.',
  ];
}
export const splitMapName = (data, result) => 'proposal-' + data.id + '-' + result + '-registry-' + data.pin + '-' + data.basis + '.png';

function comparison(data, child, sameCoefficients) {
  const { parent } = data.comparison;
  const counts = [parent, child.metrics];
  const rows = parent.dimensions.map((before, i) => {
    const after = child.metrics.dimensions[i];
    if (before.dimension !== after.dimension) throw new Error('Split comparison dimensions differ.');
    const delta = (a, b) => transition(a ?? 'Unavailable', b ?? 'Unavailable');
    const measure = (kind, row) => {
      const v = row[kind];
      return v ? ((row.unknown ? undefined : v.coefficient) ?? 'Unavailable') + ' / ' + v.threshold : 'Unavailable';
    };
    const change = kind => delta(measure(kind, before), measure(kind, after));
    const known = (row, key) => row[key] === undefined ? undefined : (row.unknown ? '≥' : '') + row[key];
    return [labels[before.dimension]?.label ?? before.dimension, delta(known(before, 'distinct'), known(after, 'distinct')),
      delta(known(before, 'largest'), known(after, 'largest')), delta(before.unknown, after.unknown),
      change('descriptive'), ...(sameCoefficients ? [] : [change('consensus')])];
  });
  const distance = key => counts.map(row => row.distances[key] == null ? 'Unavailable' : (row.distances[key] / 1000).toFixed(0) + ' km');
  const coverage = counts.map(row => row.distances.known + '/' + row.count);
  // Preserve the same inline transition markup as ordinary reports. Cells
  // generated by the shared Markdown table renderer escape untrusted values.
  const header = markdownTable({ headers: ['Registered group', 'Distinct groups', 'Largest group', 'Unknown nodes',
    ...(sameCoefficients ? ['Coefficient / maximum'] : ['Descriptive coefficient / maximum', 'Consensus coefficient / maximum'])], rows: [] });
  return header + '\n' + rows.map(([label,...values]) => '| ' + escape(label) + ' | ' + values.join(' | ') + ' |').join('\n')
    + '\n\n' + 'Registered coordinates cover ' + transition(...coverage) + ' nodes. Mean pairwise distance '
    + transition(...distance('meanMetres')) + ', with minimum ' + transition(...distance('minimumMetres'))
    + ' and maximum ' + transition(...distance('maximumMetres')) + '.';
}

function splitInteractionMarkdown(checks, historical) {
  if (!checks) return [];
  const groups = new Map();
  for (const item of checks.findings) {
    const relationship = item.publicationGroup ?? (item.text.includes('exact textual principal reference')
      ? 'The proposal mentions these nodes in its text.'
      : item.publication?.split('). ')[1] ?? 'Both executable instructions refer to these nodes.');
    const key = item.proposal + '/' + relationship;
    if (!groups.has(key)) groups.set(key, { proposal: item.proposal, relationship, nodes: new Set() });
    groups.get(key).nodes.add(item.text.split(' · ', 1)[0]);
  }
  const observations = checks.observations ?? [];
  const textChecked = observations.find(line => line.startsWith('Title, summary and supported motion text checked for '))
    ?.match(/checked for (\d+) proposals/)?.[1];
  const unsupported = observations.find(line => line.startsWith('Unsupported actions '))
    ?.match(/^Unsupported actions ([1-9]\d*) · Missing payloads 0 · Malformed payloads 0 · Omitted findings 0$/)?.[1];
  const listed = observations.find(line => line.startsWith('Pagination complete'))
    ?.match(/· Open (\d+) · Adopted awaiting execution (\d+)$/);
  const coverage = checks.state === 'incomplete' && textChecked && unsupported && listed
    && Number(textChecked) === Number(listed[1]) + Number(listed[2])
    ? 'The text search covered all ' + textChecked + ' listed open proposals and proposals awaiting execution. '
      + 'The search could not check executable relationships for ' + unsupported + ' with unsupported actions.'
    : publicationCoverage(checks, historical);
  return [
    ...[...groups.values()].map(({ proposal, relationship, nodes }) =>
      link('proposal', proposal, 'Proposal #' + proposal) + ' · ' + nodes.size + (nodes.size === 1 ? ' node. ' : ' nodes. ') + escape(relationship)),
    coverage,
    groups.size && collapsed('Per-node proposal references', checks.findings.map(item =>
      '- ' + link('proposal', item.proposal, 'Proposal #' + item.proposal) + ' · ' + escape(item.publication ?? item.text)).join('\n')),
  ].filter(Boolean);
}

export function splitReplayMarkdown(data, { vote, summary, attribution = '' } = {}, style = {}) {
  const stages = data.projectedStages;
  const count = data.observedParent.length;
  const results = data.comparison;
  const sameCoefficients = results && [results.parent, results.remaining.metrics, results.destination.metrics].every(state =>
    state.dimensions.every(({ descriptive, consensus }) => descriptive && consensus
      && descriptive.threshold === consensus.threshold && descriptive.coefficient === consensus.coefficient));
  const qualifications = [...data.partitionFindings, ...data.prerequisiteFindings].map(splitFindingText);
  return [
    '# ' + (style.heading ? escape(style.heading) : 'Proposal review') + ' · ' + link('proposal', String(data.id), '#' + data.id),
    [attribution.trim() || style.attribution, ...(style.links ?? []).map(({ label, url }) => '[' + escape(label) + '](' + url + ')')]
      .filter(Boolean).map((value, index) => index === 0 && (attribution.trim() || style.attribution) ? escape(value) : value).join(' · '),
    data.synthetic && 'Synthetic source fixture. These results are for testing.',
    data.imported && 'This review uses imported evidence. Source authentication was not repeated.',
    ...reviewDecision({ vote, summary }),
    'Split ' + link('subnet', data.source) + ' · Registry ' + data.pin + '.',
    data.governanceTimes && (data.synthetic ? 'Governance fixture replies served ' : 'Governance observations ')
      + data.governanceTimes.join(' and ') + '.',
    'Observed parent · ' + count + ' nodes'
      + (data.observedPartitionFindings.length ? ' · membership requirements for this split were not met.' : '.'),
    data.basis === 'projected' && stages.length > 0 && (results ? 'The comparison uses the projected ' + results.parent.count + '-node parent after ' : 'The partial projection applies ')
      + stages.map(row => link('proposal', String(row.id), '#' + row.id)).join(' → ') + ' (' + [count,...stages.map(row=>row.members.length)].join(' → ') + ').',
    results && 'The two results have ' + results.remaining.metrics.count + ' and ' + results.destination.metrics.count
      + ' nodes. Together they account for each member of the same ' + results.parent.count + '-node parent exactly once.',
    data.basis === 'projected' && (typeof data.assignmentEvidence === 'string'
      ? 'The preparation review packages record incoming assignment checks at the pinned version. '
      : '') + 'Registered membership does not establish that additions have synchronised between stages.',
    ...splitConfiguration(data),
    results ? 'The comparison verifies the membership partition on the stated basis. Execution readiness requires the other prerequisites to be satisfied.' :
      'The retained evidence could not establish a valid two-result comparison.',
    results && data.observedPartitionFindings.length > 0 && collapsed('Observed parent findings',
      data.observedPartitionFindings.map(issue => '- ' + escape(splitFindingText(issue))).join('\n')),
    data.migrationPathSubnetReferencesAtPin === 0 && 'The pinned migration record contained no active migrations.',
    ...new Set(qualifications),
    ...splitInteractionMarkdown(data.interactions, [2, 4, 5].includes(data.observedLifecycle)),
    'The proposal specifies ' + data.destinationRanges.length + ' destination canister ranges. Range size does not measure installed canisters or workload.',
    collapsed('Proposed destination ranges', data.destinationRanges.map(([start, end]) => '- `' + start + '` to `' + end + '`').join('\n')),
    results && (sameCoefficients
      ? 'The descriptive one-third and consensus coefficients coincide for these rosters. The coefficient is the smallest number of registered groups that reach the node threshold, shown alongside the maximum for that roster.'
      : 'The descriptive one-third and consensus coefficients use their respective node thresholds. Each coefficient is the smallest number of registered groups reaching its threshold, shown alongside the maximum for that roster.'),
    ...(!results ? [] : splitChildren.flatMap(([key,label])=> {
      const child=results[key];
      return [
        '## ' + label + (key === 'remaining' ? ' · ' + link('subnet', data.source) : ' · ID assigned on execution'),
        'Nodes: ' + transition(results.parent.count, child.metrics.count) + '.',
        '![' + label + ', ' + data.basis + ' basis](' + splitMapName(data,key) + ')',
        child.topology ? membershipDistributionDetails(child.topology) : comparison(data, child, sameCoefficients),
        collapsed(label + ' roster (' + child.members.length + ' nodes)', markdownTable({
          headers: ['Node', 'Data center'],
          rows: child.members.map(node => [{ text: node.id, href: dashboardUrl('node', node.id) }, node.dc ?? 'Unavailable']),
        })),
      ];
    })),
    style.footer,
  ].filter(Boolean).join('\n\n') + '\n';
}

export function splitReplayMap(data, key) {
  const child = data.comparison?.[key];
  const heading = splitChildren.find(([result])=>result===key)?.[1];
  if (!heading || !child || data.partitionFindings.length) throw new Error('A valid split result is required.');
  const geography=mapLocations(child.members);
  const view = {width: 1600, height: 790};
  const header=116;
  const canvas=document.createElement('canvas');
  canvas.width=view.width;
  canvas.height=view.height+header;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',heading+' · '+data.basis+' · '+geography.mapped+'/'+geography.total+' nodes located');
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f7fbfb';
  ctx.fillRect(0,0,canvas.width,header);
  ctx.fillStyle='#132637';
  ctx.font='bold 24px system-ui';
  ctx.fillText('Proposal #'+data.id+' · '+heading+(key==='destination'?' · ID assigned on execution':''),20,30);
  ctx.font='16px system-ui';
  ctx.fillText('Registry '+data.pin+' · '+(data.basis==='projected'?'Projected':'Observed')+' parent '+data.comparison.parent.count+' → result '+child.metrics.count,20,56);
  ctx.fillText('Blue: result member · '+geography.mapped+'/'+geography.total+' registered locations · Dotted halo: co-located nodes',20,80);
  ctx.fillText('Case '+data.caseSha256+' · '+key,20,103);
  const projection=mapProjection(view,fitLocations(geography.locations,view));
  const scene=mapScene(geography,projection.project,view);
  ctx.save();
  ctx.translate(0,header);
  ctx.beginPath();
  ctx.rect(0,0,view.width,view.height);
  ctx.clip();
  drawMap(ctx,scene,projection.project);
  ctx.restore();
  return canvas;
}

export async function splitReplayPackage(data, draft, { template, mapBytes, record } = {}) {
  const files=[['review.md',encode(publicationReview(splitReplayMarkdown,data,draft,template))],['technical-evidence.json',encode(JSON.stringify(data,null,2)+'\n')]];
  if (record) files.push(['split-case.json', encode(JSON.stringify(record) + '\n')]);
  const identities={};
  for (const [result] of data.comparison ? splitChildren : []) {
    const bytes = await (mapBytes?.(result) ?? mapPng(splitReplayMap(data,result)));
    const name=splitMapName(data,result);
    files.push([name,bytes]);
    identities[result]={identity:data.caseSha256+'/'+result, map:name, rosterSha256:await sha256(encode(JSON.stringify(data.comparison[result].members.map(row=>row.id))))};
  }
  const manifest={
    schema:'ic-widgets-split-replay-package/1', inputSchema:data.schema, id:data.id, source:data.source, registry:data.pin,
    basis:data.basis, caseSha256:data.caseSha256, portableSha256:data.portableSha256, payloadSha256:data.payloadSha256,
    preparation:data.projectedStages.map(({id,payloadSha256})=>({id,payloadSha256})), results:identities,
    files:Object.fromEntries(await Promise.all(files.map(async ([name, bytes])=>[name,await sha256(bytes)]))),
  };
  files.push(['manifest.json',encode(JSON.stringify(manifest,null,2)+'\n')]);
  return {files,zip:reviewZip(files)};
}

export { mapPng as splitPng };

export function splitForumMarkdown(data, markdown, links) {
  for (const [key, label] of splitChildren) {
    const url = splitMapLink(links[key]);
    if (!url) continue;
    const image = '![' + label + ', ' + data.basis + ' basis](' + splitMapName(data, key) + ')';
    markdown = markdown.replace(image, () => '[View the ' + label.toLowerCase() + ' map](<' + url + '>)');
  }
  return markdown;
}

export async function prepareSplitReview(captured, draft, { template, mapBytes } = {}) {
  const { data, record } = captured;
  const packaged = await splitReplayPackage(data, draft, { template, mapBytes, record });
  const bytes = packaged.files.at(-1)[1];
  const manifest = new TextDecoder().decode(bytes);
  return { key: 'split-package/' + data.caseSha256 + '/' + await sha256(bytes),
    caseId: data.caseSha256, ids: [data.id], manifest, preparedAt: Date.now(), zip: packaged.zip, bytes: packaged.zip.size };
}
