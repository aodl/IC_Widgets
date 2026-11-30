import { dashboardUrl } from './dashboard.js';
import { comparisonCaption, distanceTitle, metricDelta, nodeHeaders } from './detail-model.js';
import { change, escape, markdownTable, nodeRows, publicationCoverage, reportScope } from './review-markdown.js';
import { evidenceReceipt, receiptHeaders } from './review-checks.js';
import { hex, principal, time } from './view.js';

const link = id => '[#' + id + '](' + dashboardUrl('proposal', id) + ')';
const list = rows => rows.map(row => '- ' + escape(row)).join('\n');
const configs = ['Registered domain', 'Configured version'];

export function boundaryRows(nodes, changes = false) {
  return nodeRows(nodes, changes).map((row, i) => {
    const node = nodes[i];
    const role = changes && node.role !== 'Retained' ? (node.role === 'Added' ? 'ins' : 'del') : undefined;
    return [...row, { text: node.domain ?? 'Unavailable', role }, { text: node.version ?? 'Unavailable', role }];
  });
}

export function boundaryPublication(model, { vote = '', summary = '', attribution = '' } = {}) {
  const { scope, members, notes, interactions, geography, dimensions, distances } = model;
  const changed = members.filter(node => node.role !== 'Retained');
  const added = changed.filter(node => node.role === 'Added').length;
  const findings = interactions.findings.map(row => '- ' + link(row.proposal) + ' · ' + escape(row.publication));
  const coverage = publicationCoverage(interactions);
  return [
    '# API Boundary membership review · ' + scope.ids.map(link).join(' + '),
    escape(reportScope(model)),
    model.fixtureLabel && escape(model.fixtureLabel + ' · synthetic Registry and Governance fixture evidence.'),
    'Registry ' + scope.registry + ' · Selected Governance verification ' +
      time(model.final.reduce((last, row) => row.observed_at_nanos > last ? row.observed_at_nanos : last, 0n)) +
      (interactions.observedAt ? ' · Cross-proposal checks observed ' + interactions.observedAt : ''),
    vote.trim() && '## Reviewer vote\n\n' + escape(vote.trim()),
    summary.trim() && '## Reviewer summary\n\n' + summary.trim().split(/\n\s*\n/).map(escape).join('\n\n'),
    attribution.trim() && '**Reviewer attribution** ' + escape(attribution.trim()),
    '## Summary',
    'Registered API Boundary pool · ' + change(metricDelta(model.beforeCount, model.selectedCount)) + ' nodes.',
    !model.proposed ? 'The selected change is inapplicable at this pin. The map and statistics show the current registered baseline.'
      : changed.length ? 'Add ' + added + ' and remove ' + (changed.length - added) + ' Boundary roles.' : 'The final pool identities are unchanged.',
    changed.some(node => node.role === 'Removed') && 'Boundary role removal leaves the node registered.',
    'Registered roles and configured versions describe Registry state. Traffic serving and health remain unverified.',
    (notes.length || findings.length || coverage) && ['## Review findings', list(notes), ...findings, coverage && '- ' + escape(coverage)].filter(Boolean).join('\n\n'),
    '## Map', '![Map of registered Boundary node locations](map.png)',
    'Add (green) · Remove (red) · Unchanged (blue).',
    geography.mapped < geography.total && (geography.total - geography.mapped) + ' nodes have no usable registered location.',
    '## Node changes',
    changed.length ? markdownTable({ headers: [...nodeHeaders, ...configs], rows: boundaryRows(changed, true) }) : 'The selected state has the same pool identities.',
    '## Registered distribution', comparisonCaption, 'The groupings describe registered entities. Independent ownership and service resilience remain unverified.',
    ...[['distinct', 'Distinct entities represented'], ['largest', 'Largest registered group']].flatMap(([key, title]) => [
      '### ' + title,
      markdownTable({ headers: dimensions.map(row => row.label), rows: [dimensions.map(row => ({ delta: row[key] ?? {} }))] }),
    ]),
    dimensions.some(row => row.partial) && 'Some grouping evidence is unavailable. Values marked ≥ are recorded minimums.',
    '### ' + distanceTitle,
    distances.partial && distances.coverage,
    markdownTable({ headers: distances.columns.map(row => row.label), rows: [distances.columns.map(row => ({ delta: row.delta }))] }),
  ].filter(Boolean).join('\n\n') + '\n';
}

export function boundaryTechnical(model, draft) {
  return [
    boundaryPublication(model, draft), '## Technical evidence',
    'Network-wide API Boundary role roster at Registry ' + model.scope.registry + ' · source observation ' + model.rosterObservation + '.',
    'Calculation input SHA-256 `' + model.scope.inputHash + '`.',
    'Exact Candid calculation input (hex)\n\n`' + hex(model.calculationInput) + '`',
    '### Accepted executable payloads',
    list(model.proposals.map(row => '#' + row.evidence.id + ' · function ' + row.evidence.function + ' · payload hex ' + hex(row.payload ?? []))),
    '### Final selected-proposal Governance verification',
    list(model.final.map(row => '#' + row.id + ' observed ' + time(row.observed_at_nanos) + ' · function ' + row.function
      + ' · lifecycle ' + row.lifecycle_status + ' · payload SHA-256 ' + hex(row.payload_hash) + ' · source receipt ' + row.observation)),
    markdownTable({ headers: receiptHeaders, rows: model.receipts.map(evidenceReceipt) }),
    '### Cross-proposal discovery',
    list([model.interactions.overview, ...model.interactions.observations]),
    model.interactions.receipts.length && markdownTable({ headers: receiptHeaders, rows: model.interactions.receipts }),
    '### Registered nodes',
    markdownTable({ headers: [...nodeHeaders, ...configs], rows: boundaryRows(model.members) }),
    'Registry domains, addresses and configured versions are configuration evidence.',
  ].filter(Boolean).join('\n\n') + '\n';
}
