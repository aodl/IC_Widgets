import { metricDelta, nodeHeaders, replayLabel } from './detail-model.js';
import { escape, markdownTable, nodeRows, reviewMarkdown } from './review-markdown.js';
import { configurationText } from './boundary-configuration.js';
import { boundaryGeography } from './boundary-geography.js';
import { evidenceReceipt, receiptHeaders } from './review-checks.js';
import { hex, time } from './view.js';

const list = rows => rows.map(row => '- ' + escape(row)).join('\n');
const configs = ['IPv4', 'Domain'];
const fields = node => Object.values(configurationText(node));
const display = value => typeof value === 'number' ? metricDelta(value, value, { kilometres: true }).text : value;
const pair = (a, b, describe = display) => a === b ? describe(a)
  : { delta: { before: describe(a), after: describe(b), changed: true } };

export function boundaryCoverageTables(model, detailed = false) {
  const analysis = boundaryGeography(model.members, model.referenceMembers);
  const { regions, rows, affected, worstPrimary, worstAlternative } = analysis;
  const location = (state, field) => state[field] ? state[field].dc + ' (' + display(state[field].metres) + ')'
    : state.coverage === 'Complete' ? 'No alternative' : state.coverage;
  const relation = state => state.alternative ? 'Provider: ' + state.provider + '. Owner: ' + state.owner
    : state.coverage === 'Complete' ? 'No alternative' : state.coverage;
  const transition = (a, b) => pair(a, b, value => value);
  // Keep outgoing and incoming sites visible, then prioritise the largest observed effect.
  const changedSites = new Set(model.members.filter(node => node.role !== 'Retained').map(node => node.dc ?? node.id));
  const impact = ({ states: [a, b] }) => Math.max(...['primary', 'alternative'].map(field =>
    Math.abs((a[field]?.metres ?? 0) - (b[field]?.metres ?? 0))));
  const ranked = [...affected].sort((a, b) => Number(changedSites.has(b.location)) - Number(changedSites.has(a.location))
    || impact(b) - impact(a));
  return {
    regions: { headers: ['Region', 'Registered roles', 'Data centres', 'Observation'], rows: regions.map(row => [
      row.region, { delta: row.roles }, { delta: row.sites }, row.note,
    ]) },
    summary: { headers: ['Worst nearest location', 'Worst distinct-data-centre alternative'],
      rows: [[worstPrimary, worstAlternative].map(values => values.every(value => typeof value === 'number')
        ? { delta: metricDelta(...values, { kilometres: true }) } : pair(...values))] },
    locations: { headers: ['Registered reference location', 'Nearest location', 'Nearest alternative', 'Alternative affiliation'],
      rows: (detailed ? rows : ranked.slice(0, 6)).map(({ location: name, states: [a, b] }) => [
        name, transition(location(a, 'primary'), location(b, 'primary')),
        transition(location(a, 'alternative'), location(b, 'alternative')), transition(relation(a), relation(b)),
      ]) },
    referenceCount: rows.length,
  };
}

export function boundaryPublication(model, draft, style) {
  const tables = boundaryCoverageTables(model);
  return reviewMarkdown({ ...model, governance: model.final ?? model.governance }, draft, style, { headers: configs, fields, sections: [
    '## Geographical coverage and redundancy',
    markdownTable(tables.regions),
    'Distances compare registered locations at ' + tables.referenceCount + ' fixed reference sites, including outgoing sites. Alternatives require a different registered data centre. Affiliation compares the selected nodes’ registered labels.',
    markdownTable(tables.summary),
    tables.locations.rows.length && '### Affected registered locations',
    tables.locations.rows.length && markdownTable(tables.locations),
  ] });
}

export function boundaryTechnical(model, draft) {
  return [
    boundaryPublication(model, draft), '## Technical evidence',
    model.replay && escape(replayLabel(model.replay)),
    'Network-wide API Boundary role roster at Registry ' + model.scope.registry + ' · source observation ' + model.rosterObservation + '.',
    model.assignmentCoverage && 'Consensus assignments: ' + model.assignmentCoverage.checked + ' of '
      + model.assignmentCoverage.listed + ' listed subnets checked at the original pin.',
    model.concentrationRecomputed && 'Descriptive concentration recomputed from the original pinned registered grouping evidence.',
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
    '### Registered nodes and configuration',
    markdownTable({ headers: [...nodeHeaders, ...configs, 'HTTP endpoint', 'Configured version'], rows: nodeRows(model.members, false, node => [
      ...fields(node), node.address ? '[' + node.address.ip + ']:' + node.address.port : 'Unavailable or not recorded',
      node.version ?? 'Unavailable',
    ]) }),
    '### All registered geographical references',
    'Ties use rounded metres, then registered data-centre ID and node principal in lexical order.',
    markdownTable(boundaryCoverageTables(model, true).locations),
    'Registry domains, addresses, configured versions and geographical distances describe configuration. Service health, capacity, latency and failover require operational measurements.',
  ].filter(Boolean).join('\n\n') + '\n';
}
