import { sha256 } from './review-case.js';
import { branch, hex, principal, time, words } from './view.js';

const encoder = new TextEncoder();
export const evidenceJSON = value => JSON.stringify(value, (_, item) =>
  typeof item === 'bigint' ? String(item) : item instanceof Uint8Array ? hex(item) : item);

function findingText(finding) {
  const nodes = finding.nodes.map(principal).join(', ');
  const text = {
    RemovalOutsideTarget: 'Requested removal is absent from the target membership',
    AlreadyInTarget: 'Requested addition is already in the target membership',
    AssignedElsewhere: 'Requested addition is assigned elsewhere in the checked records',
    MissingNode: 'Required node record is missing',
    DeletedNode: 'Required node record was deleted',
    UnavailableNode: 'Required node evidence is unavailable',
    InvalidTarget: 'Invalid target subnet',
    UnlistedTarget: 'Target subnet is absent from the pinned Registry list',
    ApiBoundaryAssignment: 'Requested node has an API Boundary assignment',
  }[branch(finding.code)] ?? words(branch(finding.code));
  return text + (nodes ? ': ' + nodes : '') + '.';
}

export async function retainedDiagnosis({ job, lookup, contexts }) {
  const { report } = lookup.outcome.Ok;
  const candidates = contexts.filter(row => row.index === 1 && (!job.subnet || principal(row.subnet) === job.subnet));
  const context = candidates.length === 1 ? candidates[0] : undefined;
  const step = context?.scenario.steps[0];
  const findings = step?.findings ?? report.findings;
  const incomplete = findings.some(row => ['UnavailableNode', 'HistoricalBaselineUnavailable'].includes(branch(row.code)));
  const before = context?.before.members.map(principal);
  const incoming = step?.requested.Change?.add ?? step?.requested.Add?.nodes ?? [];
  const alreadyInTarget = incoming.map(principal).filter(id => before?.includes(id));
  const summaries = findings.map(findingText);
  if (alreadyInTarget.length && !findings.some(row => branch(row.code) === 'AlreadyInTarget')) {
    summaries.push('Requested additions already in the retained target membership: ' + alreadyInTarget.join(', ') + '.');
  }
  const state = incomplete ? 'Incomplete source evidence' : step?.outcome.Rejected === null
    ? 'Failed modeled precondition' : 'Unsupported or ambiguous instruction';
  const scope = context && { subnet: principal(context.subnet), order: branch(context.scenario.id), step: context.index };
  const registry = String(report.manifest.registry_version);
  const evidence = evidenceJSON({ schema: 'ic-widgets-membership-diagnosis/1', id: job.id, registry,
    baseline: job.baseline, initial: job.initial, final: job.final, retainedReviewerResponse: lookup });
  const id = await sha256(encoder.encode(evidence));
  return { scope, registry, diagnosis: { key: 'diagnosis/' + id, id, ids: [job.id], registry, evidence,
    scope, state, observed: report.manifest.proposals.map(row => time(row.observed_at_nanos)).join(', '),
    findings: summaries, before,
    bytes: encoder.encode(evidence).length } };
}

export function diagnosisMarkdown(row, check, discovery, conclusion = '') {
  return [
    '# Membership review - Proposal [' + row.ids[0] + '](https://dashboard.internetcomputer.org/proposal/' + row.ids[0] + ')',
    'Registry ' + row.registry + (row.scope ? ' - Subnet `' + row.scope.subnet + '`' : '') + ' - Original observation: ' + row.observed,
    '**' + row.state + '.** No projected membership is available at this pin.',
    ...row.findings.map(item => '- ' + item),
    row.state === 'Failed modeled precondition' ? 'This is a prerequisite finding at the retained Registry state. Governance lifecycle is recorded separately.' : '',
    check?.summary ?? 'Incoming assignment coverage is unavailable for this review.',
    ...[discovery].flat().filter(Boolean), '## Reviewer conclusion', conclusion.trim() || 'No conclusion recorded.',
  ].filter(Boolean).join('\n\n') + '\n';
}

export function assignmentStatus(assignment) {
  if (!assignment) return undefined;
  if (assignment.state) return assignment.state;
  // Earlier library records retained structured coverage without a separate state label.
  const { state, coverage } = JSON.parse(assignment.details ?? '{}');
  if (state) return state;
  if (!coverage || !Array.isArray(coverage.assignments)) return 'Coverage unavailable';
  return coverage.checked === coverage.listed && coverage.assignments.every(([, value]) =>
    !('Incomplete' in value) && !('Inconsistent' in value)) ? 'Complete' : 'Incomplete or inconsistent';
}

export function evidenceStatus(record, assignment, discovery) {
  return {
    baseline: record.scope?.pool ? 'Boundary comparison verified' : 'Original Registry ' + record.registry,
    comparison: record.state ?? 'Comparison verified',
    assignments: assignmentStatus(assignment) ?? (record.scope?.pool ? 'Boundary checks in the captured case' : 'Assignment scan pending or unavailable'),
    discovery: discovery?.summary.state ?? 'pending',
  };
}
