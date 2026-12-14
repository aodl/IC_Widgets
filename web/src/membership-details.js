import { assignmentComplete, resolveReviewEvidence } from './review-evidence.js';
import { boundaryNote, countryLabel } from './country-presentation.js';
import { dashboardLink, proposalHeading } from './dashboard.js';
import { assignmentCoverage, calculationNote, comparisonCaption, criteriaNote, distanceHelp, distanceTitle, distributionTables,
  geographyNote, governanceText, metricDelta, replayRegistryText, reviewModel, reviewReadiness,
  scenarioName, shortIds, thresholdNote } from './detail-model.js';
import { terminalOutcome } from './terminal-outcome.js';
import { captureSubnetSnapshot } from './review-capture.js';
import { saveReviewCase } from './review-case-store.js';
import { markdownEditor } from './review-export.js';
import { help } from './review-help.js';
import { nodeTables } from './node-table.js';
import { proposalNodeSelection } from './node-snapshot.js';
import { proposerStatement, statements } from './proposer-statement.js';
import { reportSnapshot } from './review-markdown.js';
import { acceptScopedActivity, activityWindow, discoveryScope, nextActivityAttempt, reviewCheckSummary, reviewChecksView } from './review-checks.js';
import { liveError, result } from './client.js';
import { affectedNodes, comparisonEvidence, createReviewSession, receiptStage, stageLabel } from './review-session.js';
import { action, branch, deltaNode, el, hex, number, option, principal, saveFile, styled, table, time, words } from './view.js';

const disclosure = (title, ...content) => el('details', el('summary', title), ...content);
// Scoped to this inspector document. The exact accepted executable hashes and
// projected node roles bind reuse. A new payload, replay or failed scan misses.
const discoveryCache = new Map();
const discoveryFreshFor = 120_000;

const subnetTypes = { 1: 'Application subnet', 2: 'System subnet', 4: 'Verified application subnet', 5: 'Cloud Engine subnet' };

function replace(node, ...children) {
  const name = item => item.getAttribute('aria-label') || item.textContent.trim();
  const focused = node.contains(document.activeElement) ? name(document.activeElement) : undefined;
  const open = new Set([...node.querySelectorAll('details[open] > summary')].map(name));
  node.replaceChildren(...children.flat().filter(child => child != null));
  for (const summary of node.querySelectorAll('details > summary')) summary.parentElement.open = open.has(name(summary));
  if (focused) [...node.querySelectorAll('a, button, input, summary, select, textarea, [tabindex="-1"]')]
    .find(item => name(item) === focused)?.focus({ preventScroll: true });
}

function selector(label, entries, value, changed) {
  const select = el('select', entries.map(([key, title]) => Object.assign(el('option', title), { value: key })));
  select.value = value;
  select.setAttribute('aria-label', label);
  select.addEventListener('change', () => changed(select.value));
  return el('label', label, select);
}

function registryRole(state, replay) {
  const role = state.role;
  const id = option(role?.nns_subnet ?? []);
  return el('div', replay?.roleSupplement ? el('p', 'Synthetic NNS-role supplement · ' + replay.roleSupplement) : null,
    id ? el('p', 'Registry nns_subnet_id · Mutation version ' + number(option(role.mutation_version)), el('br'),
      dashboardLink('subnet', principal(id), el('code', principal(id))))
      : el('p', state.roleFailure ?? option(role?.issue ?? []) ?? (state.work === 'settled' ? 'NNS role unavailable.' : 'NNS role pending.')));
}

function reviewReceipts(live, session, replay) {
  const stages = [{ type: 'Membership', response: live }, ...session.receipts];
  const rows = stages.flatMap(({ type, response, error, keys }) => response
    ? response.receipts.map((row, index) => [
      stageLabel(receiptStage(type, response, index)) + ' · ' + row.id + (option(row.reused ?? []) ? ' · Reused' : ''), el('span', row.method, ' ', el('code', row.item), el('br'), el('code', principal(row.source))),
      time(row.observed_at), option(row.reply_hash) ? el('code', hex(option(row.reply_hash))) : option(row.reject) ?? 'Unavailable',
    ]) : [[stageLabel(type), keys.join(', '), '—', error]]);
  return disclosure('Source receipts and timings',
    table(['Stage', 'Source read', replay ? 'Local replay delivery' : 'Observed at', 'Reply SHA-256 or issue'], rows),
    table(['Stage', 'Calls', 'Reply bytes', 'Elapsed ms', 'Instructions', 'Peak cycles reserved'],
      stages.filter(row => row.response).map(({ type, response: { usage } }) => [stageLabel(type), usage.calls, usage.source_bytes,
        (usage.finished_at - usage.started_at) / 1_000_000n, usage.instructions, usage.peak_batch_reservation])));
}

function evidenceView(live, state, session, context, model, replay) {
  const { report, assignments } = live.outcome.Ok;
  const records = report.manifest.registry.map(([key, value]) => {
    const kind = branch(key);
    const record = branch(value);
    const stamp = record === 'Unavailable' ? option(value.Unavailable.stamp) : value[record];
    return [
      words(kind), (() => {
        const id = key[kind]?.toText?.() ?? key[kind];
        const entity = { Subnet: 'subnet', Node: 'node', DataCenter: 'center' }[kind];
        return dashboardLink(entity, id, el('code', id ?? '—'));
      })(),
      ({ Present: 'Recorded', MissingAtBaseline: 'Not recorded on-chain at the pin', Deleted: 'Deleted', Unavailable: 'Could not load' })[record],
      stamp?.mutation_version ?? '—', stamp?.page_observation ?? '—',
    ];
  });
  const calculation = model?.calculation;
  return el('div',
    model?.notes.map(note => el('p', note)),
    context ? el('p', 'Selected subnet ', dashboardLink('subnet', principal(context.subnet), el('code', principal(context.subnet)))) : null,
    replay ? el('p', replayRegistryText(replay)) : null,
    disclosure('Pinned Registry role', registryRole(state, replay)),
    disclosure('Governance observations',
      el('p', 'Before detailed enrichment'),
      report.manifest.proposals.map(proposal => el('p', governanceText(proposal, replay, true), el('br'),
        'Executable payload SHA-256 ', el('code', hex(proposal.payload_hash)))),
      state.final ? el('div', el('p', 'After comparisons'), state.final.map(proposal => el('p', governanceText(proposal, replay, true)))) : null),
    disclosure('Assignment evidence', table(['Node', 'Observed assignment'], assignments.map(([id, row]) => [
      dashboardLink('node', principal(id), el('code', principal(id))),
      row.ListedSubnet ? dashboardLink('subnet', principal(row.ListedSubnet)) : ({
        ApiBoundary: 'Registered API boundary node', NodeAbsent: 'Node record absent',
        UnknownOutsideListedSubnets: 'No assignment found in the checked records',
      })[branch(row)],
    ]))),
    disclosure('Registry keys and records', table(['Record', 'Key', 'Coverage', 'Mutation', 'Observation'], records)),
    reviewReceipts(live, session, replay),
    disclosure('Method and exact inputs', el('p', thresholdNote), el('p', geographyNote + ' ' + boundaryNote), el('p', calculationNote),
      el('p', 'Preview revision ', el('code', hex(report.revision))),
      calculation ? el('p', 'Calculation input SHA-256 ', el('code', calculation.inputHash)) : null,
      calculation && model.finalVerified && model.work === 'settled' ? action('Download calculation input (Candid)', () =>
        saveFile('calculation-' + calculation.inputHash + '.didbin', calculation.bytes, 'application/octet-stream')) : null),
    disclosure('Proposal statements and decoded instructions',
      context?.scenario.steps.map(step => el('p', dashboardLink('proposal', step.proposal, '#' + step.proposal), ' · ' + words(branch(step.requested))
        + ' · ' + (branch(step.outcome) === 'Applied' ? 'Applied in simulation' : words(branch(step.outcome))), step.findings.map(finding => el('small', ' · ' + words(branch(finding.code)))))),
      (option(live.outcome.Ok.proposal_text ?? []) ?? []).map(proposal => el('div', el('h4', proposalHeading([proposal.id])),
        styled('pre', 'claim-text', proposal.summary)))),
    (context?.failures ?? []).map(item => el('p', item.type ? stageLabel(item.type) + ' · ' + item.key + ' · ' : '', item.reason)));
}

export function mountReviewWorkspace({ live, contexts, map, mapHost, active, call, progress, performance, replay, discovered, preferredSubnet, draftFor, rememberReview, onCapture }) {
  const body = live.outcome.Ok;
  const { report } = body;
  const { proposals, registry_version: version } = report.manifest;
  const contextLine = styled('div', 'proposal-meta');
  const proposalText = statements(body.proposal_text);
  const purpose = styled('div', 'proposal-purpose', proposalText.map(proposerStatement));
  const controls = styled('div', 'controls review-controls');
  const limit = styled('p', 'coverage-notice');
  const summary = styled('div', 'review-summary');
  const nodes = styled('div', 'review-node-tables');
  const verification = el('div');
  const topology = styled('section', 'topology-card');
  const narrow = matchMedia('(max-width: 44rem)');
  const inspector = styled('section', 'card inspector');
  inspector.hidden = true;
  const pane = styled('section', 'card review-pane');
  pane.hidden = true;
  const checks = el('div');
  const references = discoveryScope(report);
  const discoveryKey = replay ? undefined : JSON.stringify([
    proposals.map(row => [String(row.id), row.function, hex(row.payload_hash)]),
    references.map(([id, node, role]) => [String(id), principal(node), branch(role)]).sort(),
  ]);
  let activityRunning = false;
  let observation = acceptScopedActivity(undefined, discovered, proposals, references) ?? (replay && !replay.activity
    ? { error: 'This historical review has no bundled cross-proposal observation.' } : undefined);
  const tools = styled('div', 'actions review-tools');
  const header = styled('section', 'review-header',
    el('h2', proposalHeading(proposals.map(row => row.id))),
    contextLine);
  const overview = styled('section', 'review-overview', verification, controls, summary, purpose, limit, performance.filterControl);
  const grid = styled('div', 'review-grid', styled('div', 'map-card', mapHost, nodes), topology);
  const section = styled('div', 'workspace', header, tools, overview, inspector, checks, grid, pane);
  const session = createReviewSession({ live, contexts, active, call, progress, updated: render });
  const captureInput = () => [{ response: live }, ...session.receipts.filter(row => row.response),
    ...(selected?.assignmentScan ? [{ type: 'Incoming assignments', response: selected.assignmentScan }] : [])];
  const snapshotFor = () => {
    const snapshot = reportSnapshot(model, captureInput(),
      reviewCheckSummary(body.review_checks?.[0], model.order, observation), proposalText);
    if (!selected?.assignmentScan) return snapshot;
    return resolveReviewEvidence(undefined, undefined, undefined, {
      ...snapshot, assignmentCoverage: selected.assignmentScan.outcome.Ok,
    }).snapshot;
  };
  const assignmentToken = option(body.review_context ?? []);
  const executableSubnet = option(body.execution_subnet ?? []);
  const assignmentProgress = styled('p', 'status');
  assignmentProgress.setAttribute('role', 'status');
  const completeAssignments = action('Complete assignment check', async () => {
    const context = selected;
    if (!context || context.assignmentBusy || !active()) return;
    const current = () => active() && selected === context;
    context.assignmentBusy = true;
    context.assignmentMessage = 'Checking listed consensus memberships and API Boundary roles at Registry ' + version + '…';
    render();
    try {
      const reply = await call(current, client => client.check_membership_incoming_assignments(assignmentToken, context.subnet));
      if (!reply || !current()) return;
      const response = result(reply);
      if (option(response.registry_version) !== version) throw new Error('Assignment evidence belongs to a different Registry pin.');
      if ('Err' in response.outcome) {
        const error = response.outcome.Err;
        throw new Error('PublicBudget' in error
          ? 'Full assignment checks are temporarily limited. The scoped evidence is still available.' : liveError(error));
      }
      context.assignmentScan = response;
      context.assignmentMessage = '';
    } catch (error) {
      if (current()) context.assignmentMessage = error.message === 'another on-demand request is running'
        ? 'The reviewer is busy. Wait for the other request to finish before trying again.' : error.message;
    } finally {
      context.assignmentBusy = false;
      if (current()) render();
    }
  });
  const captureNotice = styled('p', 'status');
  const captureButton = action('Capture accepted evidence', async () => {
    if (exportReview.disabled || !active()) return;
    captureButton.disabled = true;
    try {
      await saveReviewCase(await captureSubnetSnapshot(snapshotFor(), live, session.section(), model, captureInput()));
      await onCapture?.();
      captureNotice.textContent = 'Accepted evidence saved in Saved reviews.';
    } catch (error) { captureNotice.textContent = error.message; }
    finally { captureButton.disabled = exportReview.disabled; }
  });
  function prepareReport() {
    if (exportReview.disabled || !active()) return;
    const snapshot = snapshotFor();
    const acceptedModel = model, acceptedState = session.section(), stages = captureInput();
    const capture = replay ? undefined : () => captureSubnetSnapshot(snapshot, live, acceptedState, acceptedModel, stages);
    const draft = inspection?.type === 'export' ? inspection.draft : draftFor?.(report, selected) ?? { draft: selected.draft };
    inspect({ type: 'export', snapshot, observation, draft, capture });
  }
  const exportReview = action('Generate review', prepareReport);
  const retry = action('Retry failed evidence', () => {
    session.retry();
    void loadActivity();
  });
  exportReview.classList.add('primary');
  tools.append(exportReview, ...(!replay ? [captureButton, captureNotice] : []), action('Sources & details', () => inspect({ type: 'sources' })), retry);
  narrow.addEventListener('change', renderTables);

  const sorting = { changes: {}, other: {} };
  let selected;
  let model;
  let published;
  let inspection;
  let trigger;
  let scenario = report.scenarios.find(row => branch(row.id) === 'AThenB') ?? report.scenarios[0];
  let subnet = preferredSubnet;

  function choose(next) {
    const activeElement = document.activeElement;
    if (next !== selected) nodes.querySelector('.other-nodes')?.removeAttribute('open');
    selected = next;
    inspection = undefined;
    trigger = undefined;
    published = undefined;
    performance.scope(undefined);
    session.select(next);
    if (activeElement instanceof HTMLSelectElement) controls.querySelector('select[aria-label="' +
      activeElement.getAttribute('aria-label') + '"]')?.focus({ preventScroll: true });
  }

  function chooseScope(index) {
    const candidates = contexts.filter(row => row.scenario === scenario);
    const subnets = [...new Set(candidates.map(row => principal(row.subnet)))];
    if (!subnets.includes(subnet)) subnet = subnets[0];
    const steps = candidates.filter(row => principal(row.subnet) === subnet && row.index);
    const next = steps.find(row => row.index === index) ?? steps.at(-1);
    const labels = shortIds(subnets);
    replace(controls,
      report.scenarios.length > 1 ? selector('Proposal order',
        report.scenarios.map(row => [branch(row.id), scenarioName(row)]), branch(scenario.id), id => {
          scenario = report.scenarios.find(row => branch(row.id) === id);
          chooseScope();
        }) : null,
      subnets.length > 1 ? selector('Subnet', subnets.map(id => [id, labels.get(id)]), subnet, id => {
        subnet = id;
        chooseScope();
      }) : null,
      steps.length > 1 ? selector('Membership state', steps.map(row => [String(row.index), 'After #'
        + scenario.steps[row.index - 1].proposal + (row.state ? '' : ' · Blocked')]), String(next.index), key => chooseScope(Number(key))) : null);
    choose(next);
  }

  function inspect(selection) {
    if (!inspector.contains(document.activeElement)) trigger = document.activeElement;
    inspection = selection;
    renderInspector();
    const first = selection.type === 'export' ? inspector.querySelector('.markdown-fields input') : inspector.querySelector('h3');
    first?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: 'center' });
  }

  function close() {
    inspection = undefined;
    inspector.hidden = true;
    (trigger?.isConnected ? trigger : tools.querySelector('button'))?.focus({ preventScroll: true });
  }
  inspector.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });

  function comparisonTable(headers, values) {
    if (!narrow.matches) return table(headers, [values]);
    return styled('div', 'table-wrap', el('table',
      el('thead', el('tr', ['Dimension', 'Value'].map(text => Object.assign(el('th', text), { scope: 'col' })))),
      el('tbody', headers.map((label, index) => el('tr', Object.assign(el('th', label), { scope: 'row' }), el('td', values[index]))))));
  }

  function distributions() {
    if (!model?.calculation) return null;
    return disclosure('Recorded distributions and maximum ties', model.dimensions.map(item => {
      const rows = model.composition.filter(row => row.key === item.key);
      const label = token => item.key === 'RegisteredCountry' ? countryLabel(token, undefined, true)
        : dashboardLink({ DataCenter: 'center', Provider: 'provider' }[item.key], token);
      const tied = list => list.length ? list.flatMap((group, i) => [i ? ', ' : '', label(group.label)]) : 'Unavailable';
      return disclosure(item.label, el('p', item.help),
        item.partial ? el('p', 'Members with missing grouping · ', deltaNode(item.unknown)) : null,
        el('p', 'Largest known groups before · ', tied(item.ties[0])),
        el('p', 'Largest known groups proposed · ', tied(item.ties[1])),
        table(['Recorded group', 'Subnet members'], rows.map(row => [label(row.group), deltaNode(row.delta)])));
    }));
  }

  function renderTables() {
    nodes.hidden = !model;
    replace(nodes, model ? nodeTables(model.members, { sorting }) : null);

    const state = session.section();
    const loading = !model?.calculation && ['running', 'idle', 'stopping'].includes(state.work);
    topology.setAttribute('aria-busy', String(loading));
    replace(topology, el('h3', 'Decentralisation'),
      !model?.calculation ? el('p', loading ? 'Loading' : state.work === 'stopped'
        ? 'Not loaded · Review stopped' : 'Could not calculate from the available evidence') : [
        el('p', comparisonCaption),
        distributionTables.map(({ key, title, help: explanation }) => el('section', el('h4', title, ' ', help(title, explanation)),
          comparisonTable(model.dimensions.map(item => item.label), model.dimensions.map(item => deltaNode(item[key]))),
          key === 'coefficient' ? (() => {
            const values = model.dimensions.find(item => item.thresholds?.some(value => value !== undefined))?.thresholds;
            return values ? el('p', 'Node threshold · ', deltaNode(metricDelta(...values))) : null;
          })() : null)),
        model.dimensions.some(item => item.partial) ? el('p', '≥ marks a recorded minimum. ',
          model.dimensions.filter(item => item.partial).map(item => item.label + ' members with missing grouping: ' + item.unknown.text).join(' · ')) : null,
        model.distances ? el('section', el('h4', distanceTitle, ' ', help(distanceTitle, distanceHelp)),
          comparisonTable(model.distances.columns.map(column => column.label), model.distances.columns.map(column => deltaNode(column.delta))),
          el('p', model.distances.coverage)) : null,
        styled('p', 'muted topology-status', criteriaNote),
      ].flat());
  }

  function readinessLine(state) {
    const result = reviewReadiness(selected, state);
    return styled('p', 'review-outcomes', 'Membership calculation · ', el('strong', result.calculation),
      ' · Selected-proposal verification · ', el('strong', result.governance),
      model?.finalVerified && model.calculation && state.work === 'settled' ? ' · Comparison ready to retain or prepare' : '');
  }

  function renderInspector() {
    inspector.hidden = !inspection;
    if (!inspection) return;
    const state = session.section();
    const { type, snapshot } = inspection;
    const title = type === 'sources' ? 'Sources & details' : 'Generate review';
    const heading = el('h3', title);
    heading.tabIndex = -1;
    let content;
    if (type === 'sources') content = [distributions(), evidenceView(live, state, session, selected, model, replay)];
    else {
      const isCurrent = () => active() && !exportReview.disabled && inspection?.snapshot === snapshot
        && model?.calculation?.inputHash === snapshot.scope.inputHash && model?.step === snapshot.scope.step
        && model?.order === snapshot.scope.order && model?.subnet === snapshot.scope.subnet;
      if (isCurrent()) {
        if (!inspection.editor) {
          const basis = snapshot.reviewChecks.interactions;
          const notice = styled('p', 'review-snapshot-basis', basis.observedAt
            ? 'Report cross-proposal checks observed ' + basis.observedAt + '.'
            : basis.overview);
          const latest = action('Update review checks', prepareReport);
          inspection.latest = latest;
          inspection.editor = el('div', styled('div', 'review-snapshot-notice', notice, latest),
            markdownEditor(snapshot, inspection.draft.draft, isCurrent, inspection.draft.changed, { capture: inspection.capture, packageSaved: onCapture }));
        }
        inspection.latest.hidden = inspection.observation === observation;
        content = inspection.editor;
      } else content = el('p', 'Generate the review again after the selected calculation and final Governance verification settle.');
    }
    const readiness = ({ Finished: 'Membership calculation complete', Provisional: 'Provisional · Governance check failed',
      Stopped: state.work === 'stopping' ? 'Stopping' : 'Stopped', Blocked: 'Review blocked' })[state.stage] ?? 'Review in progress';
    if (type === 'export' && inspection.editor === content && inspector.contains(content)) return;
    replace(inspector, styled('div', 'inspector-heading', heading, action('Close details', close)),
      styled('p', 'inspector-readiness', readiness), selected?.state ? readinessLine(state) : null, content);
  }

  function render() {
    const state = session.section();
    const canSimulate = selected?.state && !state.consistency?.blocked;
    const evidence = canSimulate ? selected.calculation?.evidence ?? comparisonEvidence(state.records,
      [...selected.before.members, ...selected.state.members]) : undefined;
    model = canSimulate ? reviewModel(live, selected, evidence, state, replay) : undefined;
    const title = proposalText.map(row => row.title).filter(Boolean).join(' · ');
    const activity = observation?.response?.outcome?.Ok;
    const votes = proposals.flatMap(proposal => {
      const row = activity?.proposals.find(item => item.id === proposal.id);
      if (!row) return [];
      const deadline = option(row.deadline);
      const voting = option(row.voting_open);
      return [styled('small', 'voting-observation', '#' + row.id + ' · '
        + (voting === true ? 'Voting open' : voting === false ? 'Voting closed' : 'Voting status unavailable')
        + (deadline ? ' · Vote by ' + time(deadline * 1_000_000_000n) : '')
        + ' · Observed ' + time(row.observed_at))];
    });
    replace(contextLine, title ? styled('strong', 'proposal-title', title) : null,
      el('span', (state.final ?? proposals).map(row => governanceText(row, replay)).join(' · ')), votes);
    const nns = option(state.role?.nns_subnet ?? []);
    const selectedSubnet = selected ? principal(selected.subnet) : undefined;
    const kind = selected?.rules?.kind;
    const subnetLabel = selectedSubnet && (nns?.toText() === selectedSubnet ? 'NNS' : subnetTypes[kind] ?? 'Subnet')
      + ' · ' + shortIds([selectedSubnet]).get(selectedSubnet);
    const canComplete = !replay && assignmentToken && executableSubnet && selected?.index === 1
      && principal(selected.subnet) === principal(executableSubnet) && selected.state.added.length > 0
      && state.work === 'settled' && model?.finalVerified;
    const coverage = selected?.assignmentScan?.outcome.Ok;
    completeAssignments.disabled = !!selected?.assignmentBusy;
    assignmentProgress.textContent = selected?.assignmentMessage ?? '';
    const scopeLabel = coverage ? coverage.checked + '/' + coverage.listed + ' listed subnets checked at Registry ' + version
      : assignmentCoverage(live, selected);
    replace(limit, el('span', 'Incoming assignment coverage · ', scopeLabel, ' ',
      help('Assignment coverage', 'Initial comparison: ' + assignmentCoverage(live, selected)
        + '. Preparation readiness and the incoming-node check are separate.')),
      model?.evidenceNotes.map(note => el('span', ' ', note)),
      canComplete && !assignmentComplete(coverage) ? completeAssignments : null,
      assignmentProgress.textContent ? assignmentProgress : null);
    const steps = selected?.scenario.steps.slice(0, selected.index) ?? [];
    const terminal = model ? [] : proposals.filter(proposal => steps.some(step => step.proposal === proposal.id))
      .flatMap(proposal => {
        const outcome = terminalOutcome(proposal);
        return outcome ? [el('p', el('strong', '#' + proposal.id + ' · ' + outcome.label), ' · ' + outcome.explanation)] : [];
      });
    grid.hidden = terminal.length > 0;
    limit.hidden = grid.hidden;
    exportReview.hidden = grid.hidden;
    replace(summary,
      model ? [el('strong', model.membership), el('p', model.summary)] : terminal.length ? terminal : el('strong', 'Proposed membership unavailable'),
      model?.dimensions.filter(item => item.coefficient?.direction && !item.partial).slice(0, 2).map(item =>
        el('p', item.label + ' concentration coefficient · ', deltaNode(item.coefficient))),
      subnetLabel && !terminal.length ? el('span', dashboardLink('subnet', selectedSubnet, subnetLabel), ' · Registry ' + number(version), ' ',
        model ? '· ' + (model.ids.length > 1 ? model.scenario + ' · ' : '') + model.stateLabel + ' ' : '',
        help('Registry snapshot', 'The version used for every Registry record in this review. Governance has its own observation times.')) : null,
      state.consistency?.reason ? el('p', state.consistency.blocked ? state.consistency.reason
        : 'Provisional · ' + state.consistency.reason) : null,
      model?.previousAccepted ? el('p', 'Previous accepted comparison · ' + (state.work === 'running' ? 'Retry in progress' : 'Replacement unavailable')) : null,
      selected?.status === 'outside' ? el('p', 'Detail checks are outside this review’s work budget.') : null);
    replace(verification, selected?.state ? readinessLine(state) : null);
    const reviewChecks = reviewCheckSummary(body.review_checks?.[0], selected ? branch(selected.scenario.id) : undefined, observation);
    const assignment = model && resolveReviewEvidence(undefined, undefined, undefined, {
      scope: { subnet: model.subnet, registry: String(model.version) }, members: model.members, reviewChecks,
      assignmentCoverage: coverage,
    }).assignment;
    const verdict = assignmentComplete(coverage)
      ? coverage.assignments.every(([, row]) => 'RegisteredUnassigned' in row)
        ? 'Assignment check passed.' : 'Assignment check found a condition that fails the unassigned requirement.'
      : undefined;
    replace(checks, reviewChecksView(reviewChecks), assignment ? el('p', assignment.summary) : null,
      verdict ? el('p', verdict) : null, assignment?.findings.map(text => el('p', text)), activityRunning ? el('p', 'Cross-proposal search in progress.') : null, !replay ? refreshActivityButton() : null);
    renderTables();
    map?.update(model && { key: [model.order, ...model.ids, model.subnet, model.step, model.version].join('/'),
      members: model.members, countries: model.countries }, state.consistency?.blocked ? 'Review blocked · Governance changed'
      : 'Map unavailable · Required membership evidence');
    const ready = model?.calculation && model.finalVerified && state.work === 'settled';
    // Historical fixture reporting keeps its established, deterministic evidence gates.
    exportReview.disabled = !ready || (!!replay && !replay.compositionFixture && !observation);
    captureButton.disabled = exportReview.disabled;
    exportReview.title = exportReview.disabled ? 'Requires a settled calculation and selected-proposal verification.' : '';
    exportReview.setAttribute('aria-describedby', 'review-readiness');
    verification.id = 'review-readiness';
    if (!ready && published) {
      published = undefined;
      performance.scope(undefined);
    } else if (ready && published !== model.calculation.inputHash) {
      published = model.calculation.inputHash;
      rememberReview?.({
        title: proposalText.map(row => row.title).filter(Boolean).join(' · '),
        proposalIds: model.ids.map(String), subnet: model.subnet, registry: String(model.version), order: model.order,
        step: model.step, digest: model.calculation.inputHash, payloads: proposals.map(row => hex(row.payload_hash)),
        observed: state.final.map(row => time(row.observed_at_nanos)), comparison: model.membership, summary: model.summary,
      });
      const wire = body.scopes.find(row => branch(row.scenario) === model.order && principal(row.subnet) === model.subnet);
      performance.scope(proposalNodeSelection(model, selected, affectedNodes(selected, wire),
        [live, ...session.receipts.flatMap(row => row.response ? [row.response] : [])], live.outcome.Ok.assignments), model, activityRunning);
    } else if (ready && !activityRunning) {
      performance.releaseFilter?.();
    }
    retry.hidden = !state.retryable;
    if (inspection) renderInspector();
    else inspector.hidden = true;
  }

  function refreshActivityButton() {
    const button = action(activityRunning ? 'Refreshing discovery…' : 'Refresh review checks', () => void loadActivity(true));
    button.disabled = activityRunning;
    return button;
  }

  async function loadActivity(refresh = false) {
    if ((!refresh && observation) || activityRunning) return;
    const attempt = nextActivityAttempt();
    activityRunning = true;
    if (refresh) render();
    const checkActive = () => active() && session.section().work !== 'stopped';
    const accept = next => { observation = acceptScopedActivity(observation, { attempt, ...next }, proposals, references); };
    try {
      await session.settled();
      if (!checkActive()) return;
      const cached = discoveryCache.get(discoveryKey);
      if (!refresh && cached && Date.now() - cached.observed < discoveryFreshFor) {
        accept({ response: cached.response });
        return;
      }
      const requested = references.length && (!replay || replay.compositionFixture) ? [references] : [];
      const method = !refresh && requested.length && (!replay || replay.compositionFixture) ? 'subnet_activity_cached' : 'subnet_activity';
      const reply = await call(checkActive, client => client[method](proposals.map(row => row.id), requested));
      if (!checkActive() || !reply) return;
      const response = result(reply);
      accept('Err' in response.outcome ? { response, error: 'Refresh failed · ' + liveError(response.outcome.Err) } : { response });
      if (discoveryKey && observation?.response?.outcome?.Ok && !observation.stale && observation.attempt === attempt) {
        discoveryCache.delete(discoveryKey);
        discoveryCache.set(discoveryKey, { response, observed: Number(activityWindow(response)[1] / 1_000_000n) });
        while (discoveryCache.size > 4) discoveryCache.delete(discoveryCache.keys().next().value);
      }
    } catch (error) {
      if (checkActive()) accept({ error: 'Refresh failed · ' + error.message });
    } finally {
      activityRunning = false;
      if (checkActive()) render();
    }
  }

  return { section, session, loadActivity, references, acceptActivity(next) {
    if (active()) { observation = acceptScopedActivity(observation, next, proposals, references); render(); }
  }, dispose: () => narrow.removeEventListener('change', renderTables), start: chooseScope, inspect, openPerformance() {
    if (!pane.contains(performance.section)) pane.replaceChildren(performance.section);
    pane.hidden = false;
    performance.useMembership();
    performance.visible(true);
  } };
}
