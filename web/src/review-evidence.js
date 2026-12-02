import { hex } from './view.js';

const unchecked = 'Incoming assignments outside the checked Registry records remain unverified.';
const boundaryAffirmation = /^Incoming nodes? unassigned, with IPv4 and domain configured\.$/;
const pendingDiscovery = { state: 'pending', overview: 'Cross-proposal search pending.', observations: [], findings: [], receipts: [] };
const discoveryQuality = { pending: 0, failed: 1, unavailable: 1, stale: 2, incomplete: 2, complete: 3 };

const assignmentPrincipal = value => value?.toText?.() ?? value?.__principal__ ?? value;

export function assignmentLabel(value) {
  if ('OtherSubnet' in value) return 'assigned to ' + assignmentPrincipal(value.OtherSubnet);
  return { TargetSubnet: 'assigned to the target subnet', ApiBoundary: 'registered API Boundary node',
    RegisteredUnassigned: 'registered and unassigned', Absent: 'absent', Incomplete: 'incomplete',
    Inconsistent: 'inconsistent' }[Object.keys(value)[0]];
}

export function assignmentComplete(coverage) {
  return Number.isInteger(coverage?.checked) && coverage.checked >= 0 && coverage.checked === coverage.listed
    && Array.isArray(coverage.assignments) && (coverage.listed > 0 || !coverage.assignments.length)
    && !coverage.missing_subnets?.length && coverage.assignments.every(([, value]) =>
    !('Incomplete' in value) && !('Inconsistent' in value));
}

function readAttachment(row, record, scope) {
  try {
    const data = JSON.parse(row?.details ?? '');
    if (!record?.id || data.caseSha256 !== record.id || data.registry !== (scope?.registry ?? record.registry)) return;
    if (data.scope && (!scope || typeof data.scope !== 'object' || Object.entries(data.scope).some(([key, value]) =>
      JSON.stringify(scope[key]) !== JSON.stringify(value)))) return;
    return data;
  } catch { /* Detached or malformed enrichment is not evidence for this case. */ }
}

function originalProposals(record) {
  if (record.data?.initial) return record.data.initial;
  if (!record.evidence) return [];
  try {
    const evidence = JSON.parse(record.evidence);
    if (evidence.registry !== record.registry || !record.ids.includes(String(evidence.id))) return [];
    const manifest = evidence.retainedReviewerResponse?.outcome?.Ok?.report?.manifest;
    if (manifest?.registry_version !== undefined && String(manifest.registry_version) !== record.registry) return [];
    const originals = manifest?.proposals ?? evidence.initial;
    return Array.isArray(originals) ? originals : [];
  } catch { return []; }
}

function boundDiscovery(data, record, scope) {
  if (!Array.isArray(data?.summary?.findings) || !Object.hasOwn(discoveryQuality, data.summary.state)) return false;
  if (!Object.hasOwn(data, 'proposals')) return true; // Older records bind through their immutable case digest.
  const ids = scope?.ids ?? record.ids;
  if (!Array.isArray(data.proposals) || data.proposals.length !== ids?.length) return false;
  const originals = originalProposals(record);
  return ids.every(id => {
    const saved = data.proposals.find(p => String(p?.id) === id);
    const original = originals.find(p => String(p?.id) === id);
    const digest = typeof saved?.payloadSha256 === 'string' ? saved.payloadSha256
      : Array.isArray(saved?.payloadSha256) ? hex(saved.payloadSha256) : undefined;
    return !!original && typeof digest === 'string' && Number.isInteger(saved?.function)
      && digest === (original.payloadSha256 ?? original.payload_hash) && saved.function === original.function;
  });
}

const findingKey = finding => JSON.stringify([finding.proposal, finding.publication ?? finding.text]);

function effectiveAssignments(report, record, scope, row) {
  const nodes = report?.members?.filter(node => node.role === 'Added').map(node => node.id);
  const validCoverage = coverage => Number.isInteger(coverage?.checked) && Number.isInteger(coverage?.listed)
    && coverage.checked >= 0 && coverage.checked <= coverage.listed && Array.isArray(coverage.assignments)
    && coverage.assignments.every(entry => Array.isArray(entry) && entry.length === 2
      && typeof assignmentPrincipal(entry[0]) === 'string' && entry[1] && typeof entry[1] === 'object'
      && Object.keys(entry[1]).length === 1 && assignmentLabel(entry[1]));
  const originalCoverage = report?.assignmentCoverage;
  const supplement = scope?.pool ? undefined : readAttachment(row, record, scope);
  const embeddedComplete = validCoverage(originalCoverage) && assignmentComplete(originalCoverage)
    && nodes?.every(node => originalCoverage.assignments.some(([id]) => assignmentPrincipal(id) === node));
  const attached = validCoverage(supplement?.coverage) && !embeddedComplete ? supplement : undefined;
  const coverage = attached?.coverage ?? originalCoverage;
  if (nodes?.length === 0 && !attached?.scope) {
    return { state: 'Not applicable', summary: 'No incoming nodes in the selected comparison.', findings: [] };
  }
  if (!validCoverage(coverage)) {
    const incomplete = !!coverage || report?.reviewChecks?.instructions?.some(item => item.publication?.concerns.includes(unchecked));
    const state = incomplete ? 'Incomplete' : row || !report || scope?.pool ? 'Unavailable' : 'Pending';
    return { state, summary: state === 'Incomplete' ? 'Incoming assignment coverage is incomplete.'
      : state === 'Unavailable' ? 'Incoming assignment coverage is unavailable.' : 'Incoming assignment verification is pending.',
    findings: [] };
  }

  const rows = coverage.assignments;
  const byId = new Map(rows.map(([id, value]) => [assignmentPrincipal(id), value]));
  // The scoped Subnet check includes earlier arrivals even when a later step removes them.
  const selected = attached?.scope || !nodes ? [...new Set([...(nodes ?? []), ...byId.keys()])] : nodes;
  const applicable = selected.filter(id => byId.has(id)).map(id => [id, byId.get(id)]);
  const complete = applicable.length === selected.length && byId.size === rows.length
    && assignmentComplete({ ...coverage, assignments: applicable });
  const findings = applicable.flatMap(([node, value]) => 'RegisteredUnassigned' in value ? []
    : ['Incoming assignment concern for ' + node + ': ' + assignmentLabel(value) + '.']);
  if (complete && applicable.length && applicable.every(([, value]) => 'RegisteredUnassigned' in value)) {
    findings.push(applicable.length === 1 ? 'The incoming node is registered and unassigned.'
      : 'The incoming nodes are registered and unassigned.');
  }
  const state = complete ? selected.length ? 'Complete' : 'Not applicable' : 'Incomplete';
  const summary = state === 'Not applicable' ? 'No incoming nodes in the selected comparison.'
    : 'Incoming assignments at Registry ' + (scope?.registry ?? record.registry) + ': '
    + coverage.checked + '/' + coverage.listed + ' listed subnets checked. ' + state + '.';
  return { state, summary, findings, details: attached ? row.details : undefined,
    source: attached ? 'Retained enrichment' : 'Accepted comparison' };
}

// The immutable case remains the source of comparison identity. Bound enrichment
// can improve the effective view; an equally complete or weaker later search
// cannot replace an accepted observation. Keep its original basis separately.
export function resolveReviewEvidence(record, assignmentRow, discoveryRow, report = record?.data?.report) {
  const scope = report?.scope ?? record?.scope;
  const assignment = effectiveAssignments(report, record, scope, assignmentRow);
  const original = report?.reviewChecks?.interactions ?? report?.interactions ?? pendingDiscovery;
  const attached = readAttachment(discoveryRow, record, scope);
  const useAttached = boundDiscovery(attached, record, scope)
    && discoveryQuality[attached.summary.state] > (discoveryQuality[original.state] ?? 0);
  const discovery = { ...pendingDiscovery, ...(useAttached ? attached.summary : original) };
  if (useAttached && original.findings?.length) {
    const observed = new Set(discovery.findings.map(findingKey));
    discovery.findings = [...discovery.findings, ...original.findings.filter(finding => !observed.has(findingKey(finding)))
      .map(finding => ({ ...finding, text: 'Earlier observation · ' + finding.text,
        publication: 'Earlier observation · ' + (finding.publication ?? finding.text) }))];
  }
  if (discovery.state !== 'pending' && discovery.overview === pendingDiscovery.overview) delete discovery.overview;
  const checks = {
    baseline: report ? 'Verified comparison at the original pin' : 'Original Registry ' + record?.registry,
    comparison: record?.state ?? 'Comparison verified',
    assignments: assignment.state, discovery: discovery.state,
  };

  let snapshot;
  if (report) {
    snapshot = { ...report };
    const covered = assignment.state === 'Complete' || assignment.state === 'Not applicable';
    if (report.reviewChecks) snapshot.reviewChecks = {
      ...report.reviewChecks, interactions: discovery,
      instructions: report.reviewChecks.instructions.map(item => (!covered && !assignment.details) || !item.publication || !item.publication.transitions?.length
        || item.publication.transitions.some(transition => transition.subnet !== scope.subnet) ? item : ({
        ...item, publication: { ...item.publication, concerns: item.publication.concerns.filter(text => text !== unchecked) },
      })),
    };
    if (scope?.pool) {
      snapshot.interactions = discovery;
      snapshot.notes = [...new Set((report.notes ?? []).flatMap(text => !boundaryAffirmation.test(text) ? [text]
        : assignment.state === 'Complete' ? ['Incoming IPv4 and domain are configured.'] : []))];
    }
    snapshot.publicationConcerns = [...new Set([
      ...(report.publicationConcerns ?? []),
      ...(!covered && (assignment.details || scope?.pool || ['Unavailable', 'Pending'].includes(assignment.state))
        ? [assignment.state === 'Incomplete' ? 'Incoming assignment coverage is incomplete.' : assignment.summary] : []),
      ...assignment.findings,
    ])];
  }
  return { snapshot, checks, assignment, discovery, discoveryDetails: useAttached ? discoveryRow.details : undefined,
    originalDiscovery: useAttached && original.state !== 'pending' ? original : undefined };
}

export function technicalReviewEvidence(evidence) {
  const { assignment, originalDiscovery } = evidence;
  return ['',
    '## Effective evidence',
    assignment.summary,
    assignment.source && 'Assignment basis: ' + assignment.source + '.',
    ...assignment.findings,
    'Cross-proposal discovery status: ' + evidence.checks.discovery + '.',
    assignment.details && '```json\n' + assignment.details + '\n```',
    originalDiscovery && 'Effective cross-proposal status uses separately retained enrichment. Original observation: '
      + originalDiscovery.overview,
    originalDiscovery && '```json\n' + JSON.stringify(originalDiscovery, null, 2) + '\n```',
  ].filter((item, index) => index === 0 || item).join('\n\n') + '\n';
}
