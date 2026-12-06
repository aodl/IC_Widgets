import { dashboardLink, dashboardUrl } from './dashboard.js';
import { branch, el, hex, option, principal, styled, time } from './view.js';

export const transitionAssumption = 'Conservative availability model. The fault budget is floor((N − 1) / 3). Model departing nodes unavailable in the before-state and incoming nodes still synchronizing in the proposed state. The smaller margin applies. A margin below one triggers a warning. The cumulative case keeps all earlier arrivals unavailable while they remain in the subnet. These conditional margins do not establish global assignment, execution validity or actual liveness.';

const lifecycle = {
  Open: 'Open',
  Other: 'Decided',
  AdoptedPendingExecution: 'Adopted · awaiting execution',
};
const roles = {
  Incoming: 'incoming', Outgoing: 'outgoing', NewSubnetMember: 'new subnet member',
  RegistryRemoval: 'Registry removal', BoundaryAddition: 'API boundary addition',
  BoundaryRemoval: 'API boundary removal', BoundaryVersionTarget: 'API boundary version target',
  Textual: 'exact textual principal reference',
  RecoveryReplacement: 'recovery replacement', HostosVersionTarget: 'HostOS deployment target',
};
const preconditions = {
  EstablishedInCheckedScope: 'Established within the checked membership scope',
  IncompleteAssignmentCoverage: 'Incoming assignments could not be established across the Registry roster',
  Rejected: 'Modeled preconditions failed or the proposal cannot be applied',
  Skipped: 'An earlier proposal prevented validation in this hypothetical order',
};
const actionNames = {
  1: 'Create subnet', 2: 'Add nodes to subnet', 13: 'Remove nodes from subnets', 18: 'Remove Registry nodes',
  6: 'Recover subnet', 41: 'Update node HostOS', 51: 'Deploy HostOS to nodes',
  31: 'Change subnet membership', 43: 'Add API boundary nodes', 44: 'Remove API boundary nodes',
  46: 'Change API boundary version', 47: 'Deploy API boundary version', 56: 'Split subnet',
};

const actionName = row => {
  const value = option(row.function);
  return row.motion ? 'Motion' : value === undefined ? 'Governance action (see proposal)'
    : actionNames[value] ?? 'NNS function ' + value;
};

const line = (text, proposal) => ({
  text, ...(proposal === undefined ? {} : { proposal: String(proposal), label: '#' + proposal, url: dashboardUrl('proposal', String(proposal)) }),
});

function marginText(margin) {
  return margin.remaining < 0 ? 'Warning · modeled fault budget exceeded by ' + -margin.remaining
    : margin.remaining === 0 ? 'Warning · zero margin. One further fault would exceed the modeled budget'
      : margin.remaining + (margin.remaining === 1 ? ' additional fault tolerable · ' : ' additional faults tolerable · ') + margin.further_faults_to_exceed + ' would exceed the modeled budget';
}

export function publicationMargin(remaining) {
  if (remaining < 0) {
    const faults = -remaining;
    return 'The modeled fault budget is already exceeded by ' + faults + (faults === 1 ? ' fault.' : ' faults.');
  }
  if (remaining === 0) return 'No additional faults tolerable while incoming nodes catch up.';
  return remaining + (remaining === 1 ? ' additional fault' : ' additional faults') + ' tolerable while incoming nodes catch up.';
}

export const receiptHeaders = ['ID', 'Method', 'Item', 'Canister', 'Observed at', 'Argument SHA-256', 'Reply SHA-256', 'Bytes', 'Rejection'];
export const evidenceReceipt = row => [String(row.id), row.method + (option(row.reused ?? []) ? ' (reused receipt)' : ''), row.item, principal(row.source), time(row.observed_at),
  hex(row.argument_hash), option(row.reply_hash) ? hex(option(row.reply_hash)) : '—', String(row.reply_bytes), option(row.reject) ?? '—'];

const side = value => value.members + ' members, budget ' + value.fault_budget + ', modeled unavailable '
  + value.modeled_unavailable + ', remaining ' + value.remaining;

function arithmetic(label, subnet, margin) {
  const limiting = margin.before.remaining === margin.proposed.remaining ? 'both states'
    : margin.before.remaining < margin.proposed.remaining ? 'before' : 'proposed';
  return line(label + ' · ' + subnet + ' · Before · ' + side(margin.before) + ' · Proposed · ' + side(margin.proposed)
    + ' · Limiting side: ' + limiting + ' · Margin ' + margin.remaining);
}

function integrity(row) {
  const duplicate = (label, ids) => label + (ids.length ? ids.map(id => id.toText()).join(', ') : 'none');
  const overlap = row.overlap.length ? 'Add and Remove overlap · removal wins under the upstream simulation'
    : 'Add and Remove are disjoint';
  const overview = [overlap, 'Add duplicates ' + row.add_duplicates.length, 'Remove duplicates '
    + row.remove_duplicates.length, 'Membership preconditions · ' + preconditions[branch(row.preconditions)]].join(' · ');
  const margins = row.transitions.flatMap(item => {
    const margin = option(item.margin);
    const prefix = row.transitions.length > 1 ? item.subnet.toText() + ' · ' : '';
    const cumulative = option(item.cumulative_margin);
    return [prefix + (margin ? 'Conditional margin · ' + marginText(margin) : 'Reconfiguration resilience margin unavailable'),
      ...(cumulative ? [prefix + 'Cumulative unsynchronized arrivals · ' + marginText(cumulative)] : [])];
  });
  return { margins, title: 'Proposal #' + row.proposal, proposal: String(row.proposal),
    publication: {
      concerns: [
        row.overlap.length && 'Add and Remove reference the same node: ' + row.overlap.map(principal).join(', ') + '.',
        row.add_duplicates.length && 'Duplicate Add instructions for ' + row.add_duplicates.map(principal).join(', ') + '.',
        row.remove_duplicates.length && 'Duplicate Remove instructions for ' + row.remove_duplicates.map(principal).join(', ') + '.',
        ['Rejected', 'Skipped'].includes(branch(row.preconditions)) && preconditions[branch(row.preconditions)] + '.',
        branch(row.preconditions) === 'IncompleteAssignmentCoverage' && 'Incoming assignments outside the checked Registry records remain unverified.',
      ].filter(Boolean),
      transitions: row.transitions.map(item => ({ subnet: principal(item.subnet),
        remaining: option(item.margin)?.remaining, cumulative: option(item.cumulative_margin)?.remaining })),
    },
    overview, details: [
      line(duplicate('Duplicate Add principals · ', row.add_duplicates)),
      line(duplicate('Duplicate Remove principals · ', row.remove_duplicates)),
      line(duplicate('Overlapping principals · ', row.overlap)),
      ...row.transitions.flatMap(item => {
        const margin = option(item.margin);
        const cumulative = option(item.cumulative_margin);
        const earlier = option(item.earlier_arrivals ?? []);
        const subnet = item.subnet.toText();
        return [
          ...(margin ? [arithmetic('Individual proposal', subnet, margin)] : []),
          ...(cumulative ? [arithmetic('Cumulative', subnet, cumulative),
            line('Earlier arrivals modeled · ' + (earlier ? earlier.map(principal).join(', ') || 'none' : 'identities unavailable')
              + '. Each contributes only to states where present.')] : []),
        ];
      }),
    ],
    alert: branch(row.preconditions) !== 'EstablishedInCheckedScope' || row.add_duplicates.length > 0 || row.remove_duplicates.length > 0 || row.overlap.length > 0
      || row.transitions.some(item => (option(item.margin)?.remaining ?? 0) < 1 || (option(item.cumulative_margin)?.remaining ?? 1) < 1),
  };
}

export function activityWindow(response) {
  return option(response.outcome.Ok?.observation_window ?? [])
    ?? [response.usage.started_at, response.usage.finished_at];
}

export function interactionChecks(observation, splitSource) {
  const response = observation?.response ?? observation?.failedResponse;
  const { outcome, usage, receipts = [] } = response ?? {};
  const [start, end] = usage ? activityWindow(response) : [];
  const reused = option(usage?.cache ?? [])?.reused_receipts ?? 0;
  const timing = usage ? [
    ...(receipts.length ? ['Sources ' + [...new Set(receipts.map(row => row.source.toText()))].join(', ') + ' · ' + usage.calls + ' new reads' + (reused ? ' · ' + reused + ' reused receipts' : '')] : []),
    'Discovery observed ' + time(start) + ' to ' + time(end),
  ] : [];
  if (!observation?.response?.outcome?.Ok) {
    const state = observation?.error ? 'failed' : 'pending';
    return { state, overview: state === 'failed'
      ? 'Cross-proposal search unavailable · ' + observation.error : 'Cross-proposal search pending.',
      observations: timing, findings: [], proposals: [], receipts: [], limited: true };
  }
  const { coverage, complete, matches, proposals } = outcome.Ok;
  const byId = new Map(proposals.map(row => [String(row.id), row]));
  const findings = matches.map(match => {
    const other = byId.get(String(match.other));
    const role = branch(match.other_role);
    const observed = other ? lifecycle[branch(other.lifecycle)] + ' · ' + actionName(other) + ' · topic ' + other.topic
      + ' · observed ' + time(other.observed_at) : 'Proposal details unavailable';
    const requestedRole = branch(match.requested_role);
    const boundaryRelation = (requestedRole === 'BoundaryAddition' && ['Incoming', 'NewSubnetMember', 'RecoveryReplacement'].includes(role))
      || (requestedRole === 'Incoming' && role === 'BoundaryAddition')
      ? 'A Boundary role and consensus assignment are incompatible for the same node.'
      : (requestedRole === 'BoundaryRemoval' && role === 'Incoming')
        || (requestedRole === 'BoundaryAddition' && role === 'Outgoing')
        || (requestedRole === 'Incoming' && role === 'BoundaryRemoval')
        || (requestedRole === 'Outgoing' && role === 'BoundaryAddition')
        ? 'The departure must occur before the other proposed assignment can apply.'
        : (requestedRole === 'BoundaryAddition' || requestedRole === 'BoundaryRemoval') && role === 'BoundaryVersionTarget'
          ? 'The version deployment requires the Boundary role to exist when it executes.'
          : (requestedRole === 'BoundaryAddition' || requestedRole === 'BoundaryRemoval') && role === 'RegistryRemoval'
            ? 'Node deletion can change whether both instructions can apply. Boundary role removal alone leaves the NodeRecord registered.'
            : undefined;
    const splitAllocation = role === 'NewSubnetMember' && option(other?.function ?? []) === 56;
    const splitAllocationInput = splitSource && requestedRole === 'NewSubnetMember';
    const otherSubnet = option(other?.target_subnet ?? [])?.toText();
    const splitRelationship = splitAllocation
      ? ['The split allocates this node to the new subnet and requires it to belong to the source when the split executes.',
        'The split allocates the shared nodes to the new subnet. They must belong to its source at execution.']
      : splitAllocationInput && role === 'Incoming' && otherSubnet === splitSource
        ? ['This proposal would add the node to the source subnet before it can move in the split.',
          'This proposal would add the shared nodes to the source before they can move in the split.']
        : splitAllocationInput && role === 'Incoming' && otherSubnet
          ? ['This proposal assigns the node to a different subnet. That assignment does not establish preparation for this split.',
            'This proposal assigns shared nodes to a different subnet. That assignment does not prepare them for this split.']
          : splitAllocationInput && ['Outgoing', 'RegistryRemoval'].includes(role)
            ? ['The other instruction requests removal of a node selected for the split. The node must still belong to the source at split execution.',
              'The other instruction requests removal of shared nodes. They must still belong to the source at split execution.']
            : undefined;
    const explanation = role === 'Textual' ? 'The proposal mentions this node in its text.'
      : splitRelationship?.[0] ?? boundaryRelation ?? ((requestedRole === 'Incoming' && role === 'Outgoing') || (requestedRole === 'Outgoing' && role === 'Incoming')
        ? 'A requested departure and arrival concern the same node. Applicability could depend on execution order.'
        : 'Both executable instructions reference this node. Inspect the proposed operations and their applicability.');
    const affected = match.node.toText();
    return { ...line(affected + ' · ' + roles[requestedRole] + ' in #' + match.proposal
      + ' · ' + observed + ' · ' + roles[role] + ' in the other proposal. ' + explanation, match.other),
      publication: affected + ' (' + roles[requestedRole] + ' in #' + match.proposal + '). ' + explanation,
      ...(splitRelationship && { publicationGroup: splitRelationship[1] }) };
  });
  const limited = !complete || !!observation.truncated;
  const state = observation.stale ? 'stale' : limited ? 'incomplete' : 'complete';
  return {
    state, observedAt: end === undefined ? undefined : time(end), previousIncomplete: limited,
    overview: (state === 'stale' ? 'Cross-proposal refresh failed · Showing earlier observation' + (limited ? ' with incomplete coverage' : '')
      : limited ? 'Cross-proposal search incomplete' : 'Cross-proposal search complete within the supported evidence')
      + ' · ' + findings.length + (findings.length === 1 ? ' reference observed' : ' references observed'),
    observations: [
      ...timing,
      'Pagination ' + (coverage.pagination_complete ? 'complete' : 'incomplete') + ' · ' + coverage.pages + ' pages'
        + (coverage.oldest_listed.length ? ' · oldest listed #' + coverage.oldest_listed[0] : '')
        + ' · Open ' + coverage.open_listed + ' · Adopted awaiting execution ' + coverage.adopted_listed,
      'Title, summary and supported motion text checked for ' + coverage.textual_checked + ' proposals' + ' · Supported actions decoded ' + coverage.executable_decoded
        + ' · Hydrated ' + coverage.hydrated + ' · Lifecycle changed ' + coverage.changed_lifecycle,
      'Unsupported actions ' + coverage.unsupported_actions + ' · Missing payloads ' + coverage.missing_payloads
        + ' · Malformed payloads ' + coverage.malformed_payloads + ' · Omitted findings ' + coverage.omitted_matches,
      ...(observation.projected ? ['Checked the exact node identities in the accepted Membership instructions.'] : []),
      ...(observation.scope ? ['Findings restricted to accepted instructions for ' + observation.scope.map(id => '#' + id).join(', ')
        + (option(outcome.Ok.subnets ?? []) ? ' · Reused network-wide discovery.' : ' · Review-specific discovery.')] : []),
      ...(observation.truncated ? ['The findings limit omitted references for this review.'] : []),
      ...coverage.issues,
    ],
    findings, limited: state !== 'complete', receipts: receipts.map(evidenceReceipt),
    proposals: proposals.map(row => ({ ...row, action: actionName(row), observedLifecycle: lifecycle[branch(row.lifecycle)] })),
  };
}

export function reviewCheckSummary(rows, order, observation, splitSource) {
  const { overview, observations, findings, receipts, limited, state, observedAt, previousIncomplete } = interactionChecks(observation, splitSource);
  return { instructions: (rows ?? []).filter(row => branch(row.scenario) === order).map(integrity),
    assumption: transitionAssumption, interactions: { overview, observations, findings, receipts, limited, state, observedAt, previousIncomplete } };
}

const renderLine = row => row.proposal ? [row.text, ' ', dashboardLink('proposal', row.proposal, 'Other proposal ' + row.label)] : row.text;

export function reviewChecksView(checks) {
  const { instructions, interactions } = checks;
  const groups = new Map();
  for (const finding of interactions.findings) {
    if (!groups.has(finding.proposal)) groups.set(finding.proposal, []);
    groups.get(finding.proposal).push(finding);
  }
  const items = [...groups.values()].map(rows => rows.length === 1 ? el('li', renderLine(rows[0]))
    : el('li', el('details', el('summary', dashboardLink('proposal', rows[0].proposal, rows[0].label),
      ' · ' + rows.length + ' references'), el('ul', rows.map(row => el('li', row.text))))));
  const visibleFindings = items.slice(0, 3);
  const moreFindings = items.slice(3);
  return styled('section', 'review-checks card', el('h3', 'Review checks'),
    instructions.length ? instructions.map(row => styled('div', row.alert ? 'check-warning' : 'check-status',
      el('strong', row.title), el('p', row.overview), row.margins.map(margin => el('p', el('strong', margin))),
      el('details', el('summary', 'Reconfiguration resilience and instructions'),
        el('p', checks.assumption), el('ul', row.details.map(item => el('li', renderLine(item)))))))
      : el('p', 'Instruction integrity and resilience are unavailable for this review.'),
    el('p', el('strong', interactions.overview)),
    visibleFindings.length ? el('ul', visibleFindings) : null,
    moreFindings.length ? el('details', el('summary', 'More related proposals (' + moreFindings.length + ')'),
      el('ul', moreFindings)) : null,
    interactions.observations.length ? el('details', el('summary', 'Governance discovery coverage'),
      el('ul', interactions.observations.map(text => el('li', text)))) : null);
}

let attempt = 0;
export const nextActivityAttempt = () => ++attempt;

export function discoveryScope(report, finalEvidence = report.manifest.proposals) {
  const steps = report.scenarios.flatMap(scenario => scenario.steps);
  const references = new Map();
  for (const { id } of finalEvidence) {
    const action = steps.find(step => step.proposal === id)?.requested;
    if (!action) continue;
    const groups = [[action.Change?.add ?? action.Add?.nodes ?? [], 'Incoming'],
      [action.Change?.remove ?? action.Remove?.nodes ?? [], 'Outgoing']];
    for (const [ids, role] of groups) for (const node of ids) {
      references.set(id + '/' + principal(node) + '/' + role, [id, node, { [role]: null }]);
    }
  }
  return [...references.values()];
}

const referenceKeys = rows => new Set(rows.map(([id, node, role]) => id + '/' + principal(node) + '/' + branch(role)));

export function scopedActivity(observation, evidence, references = []) {
  const accepted = observation?.response?.outcome?.Ok;
  if (!accepted || (observation.error && !observation.stale)) return observation;
  const projection = option(accepted.node_projection ?? []);
  const provided = referenceKeys(references);
  const echoed = referenceKeys(projection?.requested ?? []);
  if (provided.size && provided.size === echoed.size && [...provided].every(key => echoed.has(key))) {
    const coverage = { ...accepted.coverage, omitted_matches: projection.omitted_matches };
    const complete = coverage.pagination_complete && !coverage.issues.length && !coverage.unsupported_actions
      && !coverage.missing_payloads && !coverage.malformed_payloads && !projection.omitted_matches;
    return { ...observation, scope: evidence.map(row => row.id), projected: true, truncated: projection.omitted_matches > 0,
      response: { ...observation.response, outcome: { Ok: { ...accepted, coverage, complete, matches: projection.matches } } } };
  }
  const instructions = option(accepted.requested_instructions ?? []) ?? [];
  const scope = evidence.map(row => row.id);
  const bound = evidence.every(row => instructions.some(([id, fn, hash]) =>
    id === row.id && fn === row.function && hex(hash) === hex(row.payload_hash)));
  if (!bound) return { attempt: observation.attempt, failedResponse: observation.response, error: 'Discovery could not verify the accepted executable instructions in the new observation' };
  const truncated = option(accepted.truncated_proposals ?? []) ?? [];
  return { ...observation, scope, truncated: truncated.some(id => scope.includes(id)),
    response: { ...observation.response, outcome: { Ok: {
      ...accepted, matches: accepted.matches.filter(match => scope.includes(match.proposal)),
    } } } };
}

export function acceptScopedActivity(previous, observation, evidence, references) {
  if (!observation || (previous?.attempt ?? -1) >= (observation.attempt ?? 0)) return previous;
  const next = scopedActivity(observation, evidence, references);
  return next.error && previous?.response?.outcome?.Ok
    ? { ...previous, attempt: next.attempt, stale: true, error: next.error }
    : next;
}
