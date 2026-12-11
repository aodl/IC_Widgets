import { pendingVote } from './review-drafts.js';
import { boundaryNote, countryMarkdown, countryToken } from './country-presentation.js';
import { dashboardUrl } from './dashboard.js';
import { calculationNote, comparisonCaption, criteriaNote, distanceHelp, distanceTitle, distributionTables, geographyNote, thresholdNote,
  governanceText, metricDelta, nodeFields, nodeHeaders, replayLabel, replayRegistryText, roles } from './detail-model.js';
import { evidenceReceipt, publicationMargin, receiptHeaders } from './review-checks.js';
import { receiptStage } from './review-session.js';
import { statementExcerpt } from './proposer-statement.js';
import { mapCoverage, mapLocations, siteLabel } from './review-map.js';
import { hex, number, option, principal } from './view.js';

export function reportSnapshot(model, receipts, reviewChecks, proposalText = []) {
  const { ids, order, step, scenario, stateLabel, subnet, version, members, dimensions, countries, distances, membership,
    summary, notes, governance, replay, previewRevision, evidenceNotes, beforeCount, selectedCount } = model;
  const { inputHash, analysis_version: analysisVersion } = model.calculation;
  const scope = { ids, order, step, state: stateLabel, subnet, registry: String(version), inputHash };
  const sources = receipts.flatMap(({ response, type }) => (response?.receipts ?? []).map((row, index) => {
    const stage = receiptStage(type, response, index);
    return [stage === 'Lifecycle' ? 'Final Governance verification' : stage === 'Execution' ? 'Registry enrichment · Selected comparison'
      : stage ? 'Registry enrichment · ' + stage
        : row.method === 'get_proposal_info' ? 'Membership preview · Governance' : 'Membership preview · Registry', ...evidenceReceipt(row)];
  }));
  const snapshot = structuredClone({ scope, scenario, stateLabel, version, members, dimensions, countries, distances, membership,
    summary, notes, evidenceNotes, reviewChecks, proposalText, beforeCount, selectedCount, governance: governance.map(({ id, lifecycle_status, observed_at_nanos, payload_hash }) => ({
      id, lifecycle_status, observed_at_nanos, payload_hash: Array.from(payload_hash),
    })), replay, previewRevision, analysisVersion, sources });
  snapshot.geography = mapLocations(snapshot.members, snapshot.countries);
  function freeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
  }
  freeze(snapshot);
  return snapshot;
}

export function reportScope(model) {
  const [first, second] = model.scope.ids;
  return second ? 'Assuming proposal #' + first + ' is executed before proposal #' + second + ' · ' + model.stateLabel : '';
}

export function escape(text) {
  return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/[\\`*_{}\[\]|]/g, '\\$&').replace(/[\r\n]+/g, ' ');
}

export function reviewDecision({ vote = pendingVote, summary = '' }) {
  return [
    vote.trim() && '**VOTE**: ' + escape(vote.trim()),
    summary.trim() && '**TLDR**: ' + summary.trim().split(/\n\s*\n/).map(escape).join('\n\n'),
  ].filter(Boolean);
}

export function markdownTable({ headers, rows }) {
  const line = cells => '| ' + cells.map(markdownCell).join(' | ') + ' |';
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n');
}

function markdownCell(cell) {
  if (cell?.delta) return change(cell.delta);
  const text = cell?.href ? '[' + escape(cell.text) + '](' + cell.href + ')' : escape(cell?.text ?? cell);
  return cell?.role ? '<' + cell.role + '>' + text + '</' + cell.role + '>' : text;
}

export function change(delta) {
  return delta?.before === undefined || delta.changed === false ? escape(delta?.text ?? 'Unavailable')
    : '<del>' + escape(delta.before) + '</del> → <ins>' + escape(delta.after) + '</ins>';
}

export function nodeRows(nodes, markChanges = false, extraFields = () => []) {
  return nodes.map(node => {
    const cells = [node.role === 'Retained' ? '' : roles[node.role].label,
      ...nodeFields(node).map(field => field.country ? countryMarkdown(field.value, field.text)
        : renderedLink(field.text, dashboardUrl(field.entity, field.value))), ...extraFields(node)];
    if (!markChanges || node.role === 'Retained') return cells;
    const role = node.role === 'Added' ? 'ins' : 'del';
    return cells.map(cell => typeof cell === 'object' ? { ...cell, role } : { text: cell, role });
  });
}

const list = rows => rows.map(row => '- ' + escape(row)).join('\n');
export const collapsed = (title, contents) => '<details>\n<summary>' + title + '</summary>\n\n' + contents + '\n\n</details>';
const renderedLink = (text, href) => href ? { text, href } : text;
const markdownLink = (entity, id, label = id) => {
  const href = dashboardUrl(entity, id);
  return href ? '[' + escape(label) + '](' + href + ')' : escape(label);
};

export function technicalMarkdown(model, { vote = '', summary = '', attribution = '' } = {}) {
  const { scope, members, dimensions, distances, geography } = model;
  const unchanged = members.filter(node => node.role === 'Retained');
  const changed = members.filter(node => node.role !== 'Retained');
  const regionRows = [...new Map(members.filter(node => node.region).map(node =>
    [JSON.stringify([node.dc, node.region]), [renderedLink(node.dc ?? '—', dashboardUrl('center', node.dc)),
      node.region, countryToken(node.region) ?? '—']])).values()];
  const countryRows = model.countries?.groups.map(group => [countryMarkdown(group.token), group.delta.text]) ?? [];
  const thresholds = dimensions.find(item => item.thresholds?.[0] !== undefined || item.thresholds?.[1] !== undefined)?.thresholds;
  const threshold = thresholds?.[0] === thresholds?.[1] ? thresholds?.[0] : thresholds?.map(value => value ?? 'Unavailable').join(' → ');
  const partial = dimensions.filter(item => item.partial).map(item => item.label + ' members with missing grouping: ' + item.unknown.text);
  const blocks = [
    '# Proposal review · ' + scope.ids.map(id => markdownLink('proposal', id, '#' + id)).join(' + '),
    escape(reportScope(model)), 'Subnet ' + markdownLink('subnet', scope.subnet),
    model.replay && escape(replayLabel(model.replay)),
    vote.trim() && '## Reviewer vote\n\n' + escape(vote.trim()),
    summary.trim() && '## Reviewer summary\n\n' + summary.trim().split(/\n\s*\n/).map(escape).join('\n\n'),
    attribution.trim() && '**Reviewer attribution** ' + escape(attribution.trim()),
    ...(model.proposalText ?? []).flatMap(row => [
      '## Proposer’s stated purpose · #' + row.id,
      row.title && escape(row.title),
      escape(statementExcerpt(row)),
      '[Full proposer statement](' + dashboardUrl('proposal', row.id) + ')',
      row.truncated && 'The captured proposer statement was truncated.',
    ]),
    '## Summary', escape(model.summary), escape(model.membership), escape(model.notes[0] ?? ''), list(model.evidenceNotes ?? []),
    '## Evidence scope',
    'Pinned Registry version **' + number(model.version) + '**. Governance checked after the selected comparisons.',
    list(model.governance.map(proposal => governanceText(proposal, model.replay, true))),
    list(model.notes.slice(1)), model.replay && escape(replayRegistryText(model.replay)),
    model.replay?.roleSupplement && 'Synthetic NNS-role supplement · ' + escape(model.replay.roleSupplement),
    model.reviewChecks && [
      '## Review checks',
      model.reviewChecks.assumption,
      ...model.reviewChecks.instructions.flatMap(row => [
        '### ' + escape(row.title), escape(row.overview), ...row.margins.map(escape), collapsed('Instruction and margin arithmetic', row.details.map(item => '- ' + escape(item.text)).join('\n')),
      ]),
      escape(model.reviewChecks.interactions.overview),
      ...model.reviewChecks.interactions.observations.map(text => '- ' + escape(text)),
      ...model.reviewChecks.interactions.findings.map(item => '- ' + escape(item.text)
        + (item.url ? ' [' + item.label + '](' + item.url + ')' : '')),
    ].join('\n\n'),
    '## Map', '![Map of registered node locations for the selected comparison](map.png)',
    'Add (green) · Remove (red) · Unchanged (blue). ' + mapCoverage(geography) + '. ' + geographyNote,
    boundaryNote,
    model.countries?.note,
    geography.changed.length && 'Changed sites · ' + geography.changed.map(siteLabel).map(escape).join(' · '),
    '## Node changes',
    changed.length ? markdownTable({ headers: nodeHeaders, rows: nodeRows(changed) })
      : 'No membership changes in the selected comparison.',
    collapsed('Other Nodes (' + unchanged.length + ')', markdownTable({ headers: nodeHeaders, rows: nodeRows(unchanged) })),
    '## Decentralisation', comparisonCaption,
    ...distributionTables.flatMap(({ key, title, help }) => [
      '### ' + title, help,
      key === 'coefficient' && threshold !== undefined ? 'Node threshold: ' + threshold + '.' : null,
      markdownTable({ headers: dimensions.map(item => item.label), rows: [dimensions.map(item => item[key]?.text ?? 'Unavailable')] }),
    ]),
    partial.length && '≥ marks a recorded minimum. ' + partial.join(' · ') + '.',
    '### ' + distanceTitle, distanceHelp,
    distances && markdownTable({ headers: distances.columns.map(column => column.label),
      rows: [distances.columns.map(column => column.delta.text)] }),
    distances?.coverage, criteriaNote,
    countryRows.length && collapsed('Recorded country membership', markdownTable({ headers: ['Country (recorded token)', 'Subnet members'], rows: countryRows })),
    '## Sources and calculation',
    'Membership preview revision `' + model.previewRevision + '`.',
    'Calculation input SHA-256 `' + scope.inputHash + '` · analysis v' + model.analysisVersion + '.',
    calculationNote,
    list(model.governance.map(proposal => '#' + proposal.id + ' executable payload SHA-256 ' + hex(proposal.payload_hash))),
    distances && collapsed('Exact distance evidence in metres',
      markdownTable({ headers: ['Distance', 'Before', 'Proposed'],
        rows: distances.columns.map(column => [column.label, ...column.metres.map(value => value ?? 'Unavailable')]) })),
    regionRows.length && collapsed('Registered geography evidence', markdownTable({ headers: ['Data center', 'Original Registry region', 'Country token'], rows: regionRows })),
    model.sources.length && collapsed('Membership and Registry source receipts (' + model.sources.length + ')',
      markdownTable({ headers: ['Evidence stage', ...receiptHeaders], rows: model.sources })),
    model.reviewChecks?.interactions.receipts?.length && collapsed('Accepted Governance discovery source receipts ('
      + model.reviewChecks.interactions.receipts.length + ')',
      markdownTable({ headers: receiptHeaders, rows: model.reviewChecks.interactions.receipts })),

  ];
  return blocks.filter(Boolean).join('\n\n') + '\n';
}

export function publicationCoverage(checks, historical = false) {
  if (!checks) return undefined;
  const found = checks.findings.length > 0;
  const when = checks.observedAt ? ' on ' + checks.observedAt : '';
  switch (checks.state) {
    case 'pending': return 'The search for related proposals is still in progress.';
    case 'failed':
    case 'unavailable': return 'The search for related proposals did not complete.';
    case 'stale': return 'The refresh failed. The last successful search' + when
      + (found ? ' found the references listed here' : ' found no references in the proposals checked')
      + (checks.previousIncomplete !== false ? ' and covered only part of the relevant proposals.' : '.');
    case 'complete': return found ? undefined : historical
      ? 'The historical search' + when + ' found no other references in its scope.'
      : 'The search' + when + ' found no other open proposals referencing these nodes.';
    case 'incomplete': return found ? 'The references shown come from a partial search.'
      : 'The search found no other references in the proposals checked. Coverage was incomplete.';
    default: return 'The scope of the search for related proposals could not be verified.';
  }
}

export function publicationInteractions(checks, historical = false) {
  if (!checks) return [];
  const groups = new Map();
  for (const item of checks.findings) {
    if (!item.publicationGroup) continue;
    const key = item.proposal + '/' + item.publicationGroup;
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  return [...checks.findings.flatMap(item => {
    const key = item.proposal + '/' + item.publicationGroup;
    const count = groups.get(key);
    if (count > 1) {
      groups.set(key, 0);
      return markdownLink('proposal', item.proposal, 'Proposal #' + item.proposal) + ' · ' + escape(item.publicationGroup);
    }
    if (count === 0) return [];
    // Retained checks include stock publication text from earlier versions.
    const text = (item.publication ?? item.text)
      .replace(/The principal appears in proposal text\. Inspect its context\.$/,
        'The proposal mentions this node in its text.')
      .replace(/Both executable instructions reference this node\. Inspect the proposed operations and their applicability\.$/,
        'Both executable instructions refer to this node.');
    return markdownLink('proposal', item.proposal, 'Proposal #' + item.proposal) + ' · ' + escape(text);
  }), ...[publicationCoverage(checks, historical)].filter(Boolean).map(escape)];
}

export function membershipNodeSections(members, extra = {}) {
  const { headers = nodeHeaders, fields } = extra;
  const changes = members.filter(node => node.role !== 'Retained');
  const retained = members.filter(node => node.role === 'Retained');
  return [
    '## Node changes',
    changes.length ? markdownTable({ headers, rows: nodeRows(changes, true, fields) })
      : 'No membership changes in the selected comparison.',
    retained.length && collapsed('Other Nodes (' + retained.length + ')',
      markdownTable({ headers, rows: nodeRows(retained, false, fields) })),
  ].filter(Boolean);
}

export function membershipDistributionDetails({ composition, dimensions, distances }) {
  return [
    '<details>\n<summary>Registered decentralisation and geographic comparison</summary>\n\n',
    comparisonCaption,
    markdownTable({
      headers: ['Group', 'Distinct', 'Largest group', 'Largest share (before / projected)', 'Unknown nodes', 'Groups over one third', 'One-third node thresholds', 'Groups at fault-budget threshold', 'Fault-budget node thresholds'],
      rows: dimensions.map(item => [item.label, item.distinct?.text ?? 'Unavailable',
        item.largest?.text ?? 'Unavailable', item.largestShares.join(' / '), item.unknown?.text ?? 'Unavailable',
        item.coefficient?.text ?? 'Unavailable', (item.thresholds ?? []).map(v => v ?? 'Unavailable').join(' / ') || 'Unavailable',
        item.faultBudgetCoefficient.text, item.faultBudgetThresholds.map(v => v ?? 'Unavailable').join(' / ')]),
    }),
    thresholdNote,
    dimensions.some(item => item.partial) && '≥ marks a recorded minimum. Group shares use the full roster for each state.',
    ...dimensions.flatMap(item => {
      const rows = composition.filter(row => row.key === item.key);
      return rows.length ? [collapsed(item.label + ' distribution', markdownTable({
        headers: [item.label, 'Before → projected'], rows: rows.map(row => [row.group, { delta: row.delta }]),
      }))] : [];
    }),
    distances && [distanceHelp, distances.coverage, markdownTable({
      headers: distances.columns.map(column => column.label),
      rows: [distances.columns.map(column => ({ delta: column.delta }))],
    })].join('\n\n'),
    '</details>',
  ].filter(Boolean).join('\n\n');
}

export function reviewMarkdown(model, { vote, summary, attribution = '' } = {}, style = {}, boundary) {
  const { scope, members, dimensions, distances, geography, reviewChecks } = model;
  const [before, after] = [model.beforeCount, model.selectedCount];
  const maximum = value => value === undefined ? undefined : Math.floor(value / 3) + 1;
  const changes = members.filter(node => node.role !== 'Retained');
  const additions = changes.filter(node => node.role === 'Added').length;
  const removals = changes.length - additions;
  const count = n => n + (boundary ? ' Boundary role' : ' node') + (n === 1 ? '' : 's');
  const changeCount = [additions && 'add ' + count(additions), removals && 'remove ' + count(removals)].filter(Boolean).join(' and ');
  const governance = model.governance ?? [];
  const historical = governance.some(row => [2, 4, 5].includes(row.lifecycle_status));
  const stableGroupSize = item => {
    const n = Number(item.largest?.text);
    return !item.partial && Number.isInteger(n) && n > 0 && n <= Math.min(before, after);
  };
  const concentration = before > 0 && after > 0 && before !== after
    && (dimensions.find(item => item.key === 'RegisteredCountry' && stableGroupSize(item)) ?? dimensions.find(stableGroupSize));
  const share = n => Math.round(Number(concentration.largest.text) / n * 100) + '%';
  const concernLines = (reviewChecks?.instructions ?? []).flatMap(row => {
    if (!row.publication || !scope.ids.slice(0, scope.step).includes(row.proposal)) return [];
    const relevant = row.publication.transitions.filter(item => item.subnet === scope.subnet);
    const prefix = scope.ids.length > 1 ? row.title + ' · ' : '';
    return [
      ...row.publication.concerns.map(text => prefix + text),
      ...relevant.flatMap(item => [
        prefix + (item.remaining === undefined ? 'Modelled fault margin unavailable.' : 'Modelled margin: ' + publicationMargin(item.remaining)),
        item.cumulative !== undefined && (item.cumulative < item.remaining || item.cumulative < 1)
          ? prefix + 'Conditional cumulative margin with earlier arrivals assumed unavailable · ' + publicationMargin(item.cumulative).replace(/^./, c => c.toLowerCase()) : '',
      ]),
    ].filter(Boolean);
  });
  const checks = boundary ? model.interactions : reviewChecks?.interactions;
  const headers = [...nodeHeaders, ...(boundary?.headers ?? [])];
  const concerns = [
    ...new Set([...(boundary ? model.notes : concernLines), ...(model.publicationConcerns ?? [])].map(escape)),
    ...publicationInteractions(checks, historical),
  ];
  const blocks = [
    (style.heading || style.links?.length || attribution.trim() || style.attribution)
      ? '# Proposal ' + scope.ids.map(id => markdownLink('proposal', id)).join(' + ') + '  ' + escape(style.heading || 'Review')
        + ([escape(attribution.trim() || style.attribution || ''), ...(style.links ?? []).map(({ label, url }) => '[' + escape(label) + '](' + url + ')')]
          .filter(Boolean).map((text, index) => (index ? ' - ' : ' | ') + text).join(''))
      : '# Proposal review · ' + scope.ids.map(id => markdownLink('proposal', id, '#' + id)).join(' + '),
    ...reviewDecision({ vote, summary }),
    !boundary && 'Subnet ' + markdownLink('subnet', scope.subnet),
    before !== undefined && after !== undefined
      ? (boundary ? 'API Boundary Node pool · ' : 'Subnet membership · ') + change(metricDelta(before, after))
        + (boundary ? (after === 1 ? ' role.' : ' roles.') : after === 1 ? ' node.' : ' nodes.')
      : boundary && 'API Boundary Node pool',
    boundary && !model.proposed ? 'The selected change is inapplicable at this pin. The map shows the registered baseline.'
      : changeCount ? 'The selected comparison would ' + changeCount + '.'
      : boundary ? 'The registered role pool is unchanged in the selected comparison.' : 'Membership is unchanged in the selected comparison.',
    boundary && changes.some(node => node.role === 'Removed') && 'Boundary role removal leaves the node registered.',
    escape(reportScope(model)),
    (model.replay?.activity || model.replay?.compositionFixture || /synthetic/i.test(model.replay?.kind ?? '')
      || model.replay?.lifecycleLabel?.startsWith('Constructed') || (!model.replay && model.fixtureLabel))
      && 'This comparison uses synthetic evidence.',
    model.replay?.roleSupplement && 'Synthetic role evidence supplements this recorded comparison.',
    ...concerns,
    scope.registry && 'Registry ' + scope.registry + '.',
    ...governance.filter(row => row.observed_at_nanos !== undefined).map(row => escape(governanceText(row, model.replay))),
    '## Map', '![Map of registered node locations for the selected comparison](map.png)',
    'Add (green) · Remove (red) · Unchanged (blue).',
    geography.mapped < geography.total && (geography.total - geography.mapped) + ' nodes have no usable registered location.',
    ...membershipNodeSections(members, { headers, fields: boundary?.fields }),
    dimensions.length && '## Decentralisation',
    ...(dimensions.length ? distributionTables.flatMap(({ key, title }) => {
      const row = markdownTable({ headers: dimensions.map(item => item.label), rows: [dimensions.map(item => ({ delta: item[key] ?? {} }))] });
      if (key === 'distinct') return [collapsed(title, row)];
      if (key === 'largest') return ['### ' + title, row];
      return ['### ' + title,
        (boundary ? 'The coefficient counts the fewest registered groups containing more than one-third of the pool’s roles.'
          : 'The coefficient counts the fewest registered groups containing more than one-third of the subnet’s nodes.')
          + (before === undefined || after === undefined ? '' : ' The maximum possible is ' + change(metricDelta(maximum(before), maximum(after))) + '.'),
        row,
      ];
    }) : []),
    concentration && 'The largest ' + escape(concentration.label.toLowerCase()) + ' group contains ' + concentration.largest.text
      + (boundary ? ' roles' : ' nodes') + ' in both states, representing ' + share(before) + ' before and ' + share(after) + ' after the change.',
    dimensions.some(item => item.partial) && 'Some grouping evidence is missing. Values marked ≥ are recorded minimums.',
    distances && collapsed(distanceTitle, [
      distances.partial && 'Distances use only node pairs with usable registered coordinates.',
      markdownTable({ headers: distances.columns.map(column => column.label),
        rows: [distances.columns.map(column => ({ delta: column.delta }))] }),
    ].filter(Boolean).join('\n\n')),
    ...(boundary?.sections ?? []), style.footer,
  ];
  return blocks.filter(Boolean).join('\n\n') + '\n';
}
