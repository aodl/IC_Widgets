import { mountAdministration } from './administration-inspector.js';
import { captureSelection } from './capture-selection.js';
import { mountReviewLibrary } from './review-library.js';
import { boundarySubjectProfile, isBoundaryMode } from './boundary-scope.js';
import { mountBoundaryInspector } from './boundary-inspector.js';
import { mountSplitInspector } from './split-inspector.js';
import { liveSubnetOperation, mountSubnetOperation, recordedSubnetOperation } from './subnet-operation-review.js';
import { mountActivityNavigator } from './activity-navigator.js';
import { activeReplay, bundledCase, connect, liveError, missingUpdateMethod, replays, result, testCases } from './client.js';
import { proposalHeading } from './dashboard.js';
import { proposerStatement } from './proposer-statement.js';
import { replayLabel } from './detail-model.js';
import { mountReviewWorkspace } from './membership-details.js';
import { mountPerformance } from './performance.js';
import { nodeMap } from './map-interaction.js';
import { nodeOutput } from './node-evidence.js';
import { mountSubnetOverview } from './subnet-overview.js';
import { inspectionSubjectProfile, proposalInput, proposalInputProfile, readInspectionSubject, subnetInput, subnetInputProfile } from './view-inputs.js';
import { comparisonFilterLabels, composedOutputs, hasProfile, isSplitMode, mapSceneProfile, readNodeFilter, readReviewMode } from './composed-scope.js';
import { acceptNexusHost } from './widget-frame.js';
import { reviewDrafts } from './review-drafts.js';
import { reviewContexts, serializeCalls } from './review-session.js';
import { showTestCatalogue } from './case-catalogue.js';
import { acceptScopedActivity, nextActivityAttempt, reviewCheckSummary, reviewChecksView } from './review-checks.js';
import { terminalOutcome, terminalSummary } from './terminal-outcome.js';
import { action, branch, el, hex, option, principal, sourceReceipts, styled, time } from './view.js';

const search = document.querySelector('#search');
const discoveryProposal = EMBED_WIDGET?.view === 'inspector'
  ? new URLSearchParams(location.search).get('proposal') : null;
const standaloneInspection = discoveryProposal && /^[1-9][0-9]{0,19}$/.test(discoveryProposal)
  && BigInt(discoveryProposal) <= 18_446_744_073_709_551_615n;
const framedDiscoveryInspection = standaloneInspection && window.top !== window;
const widget = standaloneInspection ? null : EMBED_WIDGET;
const inspectorWidget = widget?.view === 'inspector';
const subnetFrame = widget?.view === 'subnet' && window.top !== window;
const compositionFixture = LOCAL_REPLICA && inspectorWidget ? { compositionFixture: true } : undefined;
const connectedReview = inspectorWidget || widget?.view === 'proposal';
const reportStatus = document.querySelector('#report-status');
const elapsed = document.querySelector('#review-elapsed');
const stop = document.querySelector('#stop-review');
const reportContainer = document.querySelector('#report');
const progressRow = document.querySelector('#review-progress');
const progressBar = progressRow.querySelector('progress');
const progressCounts = document.querySelector('#review-counts');
const notice = document.querySelector('#local-notice');
notice.hidden = !LOCAL_REPLICA;
if (FIXTURE_REPLAY && activeReplay) {
  notice.textContent = replayLabel(activeReplay) + (activeReplay.roleSupplement ? ' · Synthetic NNS-role supplement' : '');
  const selector = el('select', replays.cases.map(row => Object.assign(el('option', row.name), { value: row.id })));
  selector.value = activeReplay.id;
  const label = el('label', 'Replay scenario', selector);
  label.className = 'local-note replay-selector';
  notice.after(label, styled('p', 'local-note replay-purpose', activeReplay.purpose));
  selector.addEventListener('change', () => {
    const next = new URL(location.href);
    next.searchParams.set('case', selector.value);
    location.assign(next);
  });
  search.elements.first.value = activeReplay.proposalIds[0];
  search.elements.second.value = activeReplay.proposalIds[1] ?? '';
}

let generation = 0;
let activeView = 'proposal';
let connection;
let current;
let currentMap;
let previewTask;
let timer;
let request;
const serialize = serializeCalls();
function remote(active, run) {
  return serialize(active, async () => {
    connection ??= connect().catch(error => {
      connection = undefined;
      throw error;
    });
    const client = await connection;
    return active() ? run(client) : undefined;
  });
}
const performance = mountPerformance(async (active, run) => {
  while (active()) {
    if (activeView === 'subnet') {
      await overview.settled();
      if (activeView === 'subnet') return remote(active, run);
      continue;
    }
    const task = previewTask;
    await task;
    const session = current?.session;
    await session?.settled();
    if (task === previewTask && session === current?.session) return remote(active, run);
  }
}, { connected: widget?.view === 'performance' });
performance.visible(true);
let publishScope;
let latestOutputs;
let publishSelectedNode = false;
function publishOutputs(outputs) {
  latestOutputs = outputs;
  publishScope?.(outputs);
}
function publishEvidence(selection, scene, issue, filterScope, deferFilter) {
  const state = issue ? { kind: 'unavailable', retryable: true, reason: issue.slice(0, 240) }
    : { kind: 'waiting', message: 'Waiting for accepted membership evidence' };
  const outputs = selection ? composedOutputs(selection, scene, filterScope) : { filter: state, scene: { ...state } };
  if (selection && deferFilter) outputs.filter = { kind: 'loading', message: 'Waiting for the inspector’s cross-proposal search' };
  if (publishSelectedNode) outputs.node = nodeOutput();
  publishOutputs(outputs);
}
const overview = mountSubnetOverview({ call: remote, performance, replay: compositionFixture ?? activeReplay,
  publish: (inspectorWidget || subnetFrame) ? publishEvidence : undefined,
  publishNode: subnetFrame ? evidence => {
    if (!latestOutputs || !publishSelectedNode) return false;
    publishOutputs({ ...latestOutputs, node: nodeOutput(evidence) });
    return true;
  } : undefined });
const connectedFilter = el('select', Object.entries(comparisonFilterLabels).map(([value, label]) =>
  Object.assign(el('option', label), { value })));
const connectedFilterControl = el('label', 'Connected Performance scope', connectedFilter);
connectedFilterControl.hidden = true;
let connectedEvidence;
let filterDeferred = false;
connectedFilter.addEventListener('change', () => {
  if (connectedEvidence) publishEvidence(...connectedEvidence, undefined, connectedFilter.value, filterDeferred);
});
const membershipPerformance = connectedReview ? { ...performance, filterControl: connectedFilterControl,
  scope(selection, scene, deferFilter) {
    filterDeferred = !!deferFilter;
    connectedEvidence = selection ? [selection, scene] : undefined;
    connectedFilterControl.hidden = !selection;
    publishEvidence(selection, scene, undefined, connectedFilter.value, filterDeferred);
  },
  releaseFilter() {
    if (!filterDeferred || !connectedEvidence) return;
    filterDeferred = false;
    publishEvidence(...connectedEvidence, undefined, connectedFilter.value);
  },
} : performance;

const phases = {
  Identifying: 'Identifying proposal',
  Preview: 'Proposal and membership · Reading pinned evidence',
  Execution: 'Reading pinned Registry evidence, calculating and checking Governance',
  Nodes: 'Registered nodes · Loading node records',
  Operators: 'Registered nodes · Loading operator records',
  DataCenters: 'Loading data centers',
  Role: 'Reading the pinned Registry role',
  Comparison: 'Comparison · Calculating supported states',
  Lifecycle: 'Comparison · Checking Governance again',
  Finished: 'Membership calculation complete', Provisional: 'Provisional · Governance check failed',
  Observed: 'Proposal outcome recorded', Blocked: 'Could not produce a review', Stopped: 'Stopped',
};

function status({ work, stage, counts, reason, remaining, selectedReady }) {
  const working = work === 'running' || work === 'stopping';
  const label = work === 'stopping' ? 'Stopping · Waiting for an accepted call to settle' : phases[stage];
  const message = [label, reason].filter(Boolean).join(' · ');
  if (reportStatus.textContent !== message) reportStatus.textContent = message;
  reportStatus.classList.toggle('error', stage === 'Blocked');
  reportStatus.classList.toggle('review-finished', ['Finished', 'Provisional', 'Observed'].includes(stage));
  stop.hidden = work !== 'running';
  progressRow.hidden = !working;
  progressBar.setAttribute('aria-label', label ?? 'Current review phase');
  if (counts?.planned) {
    progressBar.max = counts.planned;
    progressBar.value = counts.settled;
  } else progressBar.removeAttribute('value');
  const tally = counts?.planned ? counts.settled + ' of ' + counts.planned + (stage === 'Comparison' ? ' comparisons settled'
    : ' records settled · ' + counts.present + ' present · ' + counts.absent + ' absent · ' + counts.failed + ' failed') : '';
  progressCounts.textContent = tally + (stage === 'Comparison' && selectedReady && remaining ? ' · Selected comparison is ready' : '');
  const tick = () => {
    if (request) {
      const running = request.segment === undefined ? 0 : Date.now() - request.segment;
      elapsed.textContent = Math.floor((request.elapsed + running) / 1000) + ' s elapsed';
    }
  };
  if (working && timer === undefined) {
    request.segment ??= Date.now();
    tick();
    timer = setInterval(tick, 1000);
  }
  if (!working && timer !== undefined) {
    if (request) {
      request.elapsed += Date.now() - request.segment;
      request.segment = undefined;
      tick();
    }
    clearInterval(timer);
    timer = undefined;
  }
}

function idsForSearch() {
  const fields = new FormData(search);
  return proposalInput(fields.get('first'), fields.get('second')).value.map(BigInt);
}

stop.addEventListener('click', () => {
  if (current) current.session.stop();
  else if (request) {
    request.stopped = true;
    status({ work: 'stopping', stage: 'Stopped' });
  }
});

search.addEventListener('submit', event => {
  event.preventDefault();
  try {
    startReview(idsForSearch());
  } catch (error) {
    document.querySelector('#search-error').textContent = error.message;
  }
});

const draftFor = reviewDrafts();
const recentReviews = new Map();
const recentFor = 5 * 60_000;
function activityHint(input, proposal) {
  const hint = input?.display;
  if (!hint || hint.proposal !== proposal || typeof hint.title !== 'string' || hint.title.length > 400
      || typeof hint.observed !== 'string' || !/^\d{1,19}$/.test(hint.observed)) return;
  const deadline = typeof hint.deadline === 'string' && /^\d{1,11}$/.test(hint.deadline)
    ? time(BigInt(hint.deadline) * 1_000_000_000n) : undefined;
  return { title: hint.title, label: ['Activity queue · observed ' + time(BigInt(hint.observed)),
    deadline && 'Recorded voting deadline ' + deadline].filter(Boolean).join(' · ') };
}

function startReview(ids, discovered, preferredSubnet, hint) {
  dismissHistorical();
  document.querySelector('#search-error').textContent = '';
  const key = JSON.stringify([ids.map(String), preferredSubnet]);
  const previous = connectedReview ? recentReviews.get(key) : undefined;
  const recent = previous && Date.now() - previous.saved < recentFor ? previous : undefined;
  let prior;
  function rememberReview(snapshot) {
    recentReviews.delete(key);
    recentReviews.set(key, { ...snapshot, saved: Date.now() });
    while (recentReviews.size > 4) recentReviews.delete(recentReviews.keys().next().value);
    prior?.remove();
  }
  const ticket = ++generation;
  const active = () => generation === ticket;
  current?.session.stop();
  current?.dispose();
  currentMap?.dispose();
  current = undefined;
  const thisRequest = request = { ids, preferredSubnet, discovered, segment: Date.now(), elapsed: 0, stopped: false };
  performance.scope(undefined);
  performance.visible(false);
  const map = currentMap = connectedReview ? undefined : nodeMap();
  const mapHost = map?.section;
  map?.update();
  reportContainer.replaceChildren(styled('div', 'workspace waiting-workspace',
    styled('section', 'review-header', el('h2', proposalHeading(ids)),
      hint?.title ? styled('p', 'proposal-title', hint.title) : null,
      hint ? styled('p', 'muted', hint.label) : null),
    mapHost ? styled('div', 'review-grid', styled('div', 'map-card', mapHost)) : null));
  if (recent) {
    prior = styled('section', 'card recent-review',
      el('h3', 'Previous accepted review · rechecking current evidence'),
      el('p', recent.title), el('p', recent.comparison), el('p', recent.summary),
      el('small', 'Registry ' + recent.registry + ' · Last verified ' + recent.observed.join(', ')));
    reportContainer.prepend(prior);
  }
  clearInterval(timer);
  timer = undefined;
  const identifying = connectedReview && ids.length === 1 && !bundledCase && !activeReplay;
  status({ work: 'running', stage: identifying ? 'Identifying' : 'Preview' });
  if (inspectorWidget && !bundledCase && ids.length === 1) {
    // This query reads a recent, source-observed statement from the reviewer
    // without acquiring any sources or blocking the concurrent live preview.
    // The returned text never enters the accepted review or report snapshot.
    connection ??= connect().catch(error => {
      connection = undefined;
      throw error;
    });
    const header = reportContainer.querySelector('.review-header');
    void connection.then(client => client.observed_proposal_purpose(ids[0])).then(reply => {
      const cached = option(reply);
      if (!cached || !active() || !header.isConnected || thisRequest.stopped) return;
      const row = cached.proposal;
      header.append(styled('p', 'muted', 'Earlier Governance observation · ' + time(cached.observed_at)),
        proposerStatement({ id: String(row.id), title: option(row.title), text: row.summary, truncated: row.truncated }));
    }).catch(() => { /* The regular Membership preview still acquires the statement. */ });
  }
  previewTask = (async () => {
    const waiting = () => active() && !thisRequest.stopped;
    try {
      let response = await remote(waiting, client => client.begin_membership_review(ids));
      if (response?.Err === 'another on-demand request is running' && waiting()) {
        reportStatus.textContent = 'Waiting for the reviewer to finish another request…';
        await new Promise(resolve => setTimeout(resolve, 1800));
        if (waiting()) response = await remote(waiting, client => client.begin_membership_review(ids));
      }
      if (!active() || !response || thisRequest.stopped) return;
      const live = result(response);
      if ('Err' in live.outcome) {
        if (ids.length === 1 && live.outcome.Err.InvalidEvidence?.UnsupportedAction && !bundledCase && !activeReplay) {
          status({ work: 'running', stage: 'Identifying' });
          const outcome = await dispatchProposal(ids[0], waiting);
          if (!waiting() || outcome.kind === 'handled' || outcome.kind === 'stale') return;
          if (outcome.kind === 'failed') {
            status({ work: 'settled', stage: 'Blocked', reason: outcome.message });
            unavailable(outcome.message);
            return;
          }
        }
        status({ work: 'settled', stage: 'Blocked', reason: liveError(live.outcome.Err) });
        unavailable(liveError(live.outcome.Err));
        map?.update(undefined, 'Map unavailable · Required membership evidence');
        reportContainer.append(styled('section', 'card', el('h3', 'Evidence'), sourceReceipts(live)));
        return;
      }
      const body = live.outcome.Ok;
      const proposals = body.report.manifest.proposals;
      const reviewReplay = compositionFixture ? {
        ...compositionFixture, activity: true, registryVersion: String(body.report.manifest.registry_version),
      } : activeReplay;
      if (proposals.length && proposals.every(terminalOutcome)) {
        map?.dispose();
        const titles = option(body.proposal_text ?? []) ?? [];
        const indexedFailure = (FIXTURE_REPLAY || bundledCase) && activeReplay?.proposalIds.length === 1 ? activeReplay.failureReason : undefined;
        reportContainer.replaceChildren(styled('section', 'card terminal-outcome',
          proposals.map(proposal => terminalSummary(proposal,
            option(titles.find(row => row.id === proposal.id)?.title ?? []),
            (FIXTURE_REPLAY || bundledCase) && activeReplay?.proposalIds[0] === String(proposal.id) ? indexedFailure : undefined, reviewReplay)),
          sourceReceipts(live, { replay: !!activeReplay })));
        if (thisRequest.discovered || !activeReplay || activeReplay.activity) {
          const checks = el('div');
          reportContainer.append(checks);
          let observation;
          const accept = next => {
            if (!active()) return;
            observation = acceptScopedActivity(observation, next, proposals);
            checks.replaceChildren(reviewChecksView(reviewCheckSummary([], undefined, observation)));
          };
          thisRequest.acceptActivity = accept;
          if (thisRequest.discovered) accept(thisRequest.discovered);
          else {
            const attempt = nextActivityAttempt();
            void (async () => {
              try {
                const reply = await remote(active, client => client.subnet_activity(proposals.map(row => row.id), []));
                if (!reply || !active()) return;
                const response = result(reply);
                accept('Err' in response.outcome ? { response, attempt, error: liveError(response.outcome.Err) } : { response, attempt });
              } catch (error) {
                accept({ attempt, error: error.message });
              }
            })();
          }
        }
        status({ work: 'settled', stage: 'Observed' });
        unavailable('This proposal has a terminal outcome.');
        return;
      }
      const contexts = reviewContexts(body.report, option(body.subnet_rules ?? []) ?? []);
      if (inspectorWidget && preferredSubnet && !contexts.some(row => row.index && row.subnet.toText() === preferredSubnet)) {
        const reason = 'Accepted Membership evidence does not identify the requested target subnet.';
        status({ work: 'settled', stage: 'Blocked', reason });
        unavailable(reason);
        reportContainer.append(styled('section', 'card', el('h3', 'Evidence'), sourceReceipts(live)));
        return;
      }
      current = mountReviewWorkspace({ live, contexts, map, mapHost, active, call: remote,
        progress: state => {
          if (!active()) return;
          status(state);
          if (['Blocked', 'Stopped', 'Provisional'].includes(state.stage)) {
            unavailable(state.reason);
            if (prior?.isConnected) prior.querySelector('h3').textContent = 'Previous accepted review · current verification unavailable';
          }
        }, performance: membershipPerformance, replay: reviewReplay, discovered: thisRequest.discovered, preferredSubnet,
        draftFor, onCapture: library?.refresh, rememberReview: connectedReview ? rememberReview : undefined });
      thisRequest.acceptActivity = current.acceptActivity;
      // Keep the previous result visible only while a matching executable proposal
      // is being recalculated. This snapshot can never supply a map, filter, or export.
      if (prior && recent.payloads.every((hash, i) => proposals[i] && hex(proposals[i].payload_hash) === hash)) {
        reportContainer.replaceChildren(prior, current.section);
      } else reportContainer.replaceChildren(current.section);
      current.start();
      void current.loadActivity();
    } catch (error) {
      if (!active() || thisRequest.stopped) return;
      if (prior?.isConnected) prior.querySelector('h3').textContent = 'Previous accepted review · current verification unavailable';
      map?.update(undefined, 'The map needs supported membership evidence for this review.');
      status({ work: 'settled', stage: 'Blocked', reason: error.message });
      reportContainer.append(action('Retry selected review', () => startReview(ids, discovered, preferredSubnet, hint)));
      unavailable(error.message);
    } finally {
      if (active() && thisRequest.stopped) {
        map?.update(undefined, 'Not loaded · Review stopped');
        status({ work: 'stopped', stage: 'Stopped' });
      }
    }
  })();
}

const switches = {
  proposal: document.querySelector('#proposal-view'),
  subnet: document.querySelector('#subnet-view'),
};
function changeView(view, focus = true, reset = false) {
  dismissHistorical();
  if (activeView === view && !reset) return;
  if (view !== 'administration' && administration) {
    administration.stop();
    administration = undefined;
    if (library) reportContainer.before(library.section);
  }
  if (view !== 'split' && split) {
    split.stop();
    split = undefined;
    if (library) {
      reportContainer.before(library.section);
      secondaryLibrary.remove();
      secondaryLibrary.open = false;
    }
  }
  if (view !== 'subnet-operation' && subnetOperation) {
    subnetOperation.stop();
    subnetOperation = undefined;
  }
  activeView = view;
  for (const [name, button] of Object.entries(switches)) button.setAttribute('aria-pressed', String(view === name));
  generation++;
  request = undefined;
  current?.session.stop();
  current?.dispose();
  currentMap?.dispose();
  current = currentMap = undefined;
  clearInterval(timer);
  timer = undefined;
  document.querySelector('main').append(performance.section);
  performance.visible(false);
  overview.clear();
  performance.scope(undefined);
  performance.useIndependent();
  reportContainer.replaceChildren();
  status({ work: 'settled' });
  elapsed.textContent = '';
  document.querySelector('#proposal-search').hidden = view !== 'proposal';
  document.querySelector('#subnet-overview').hidden = view !== 'subnet';
  if (focus) (view === 'proposal' ? search.elements.first : document.querySelector('#subnet-search input')).focus();
}
for (const [view, button] of Object.entries(switches)) button.addEventListener('click', () => changeView(view));

const independent = document.querySelector('#open-performance');
independent.addEventListener('click', () => {
  if (current) {
    current.openPerformance();
  } else {
    if (activeView === 'subnet') performance.useMembership();
    if (!performance.section.isConnected) document.querySelector('main').append(performance.section);
    performance.visible(true);
  }
  performance.section.scrollIntoView({ block: 'nearest' });
  performance.section.querySelector('h2').focus({ preventScroll: true });
});

function unavailable(reason) {
  publishEvidence(undefined, undefined, reason ?? 'Membership evidence is unavailable.');
}

let boundaryMode = false, historicalBoundary, savedReview, resumeSubnet, split, leaveBoundary, administration, subnetOperation, resumeConnectedOperations;
let enterBoundary;
const proposalSearch = document.querySelector('#proposal-search');
const subnetOverview = document.querySelector('#subnet-overview');

function dismissHistorical() {
  library?.dismiss();
  if (!savedReview) return;
  const { searchWasHidden, overviewWasHidden } = savedReview;
  savedReview = undefined;
  reportContainer.hidden = false;
  proposalSearch.hidden = searchWasHidden;
  subnetOverview.hidden = overviewWasHidden;
}

function openHistorical(snapshot, id) {
  if (administration || split || subnetOperation) {
    administration?.stop();
    split?.stop();
    subnetOperation?.stop();
    administration = split = undefined;
    subnetOperation = undefined;
    if (library) reportContainer.before(library.section);
    secondaryLibrary.remove();
    secondaryLibrary.open = false;
    activeView = 'proposal';
  }
  savedReview ??= { searchWasHidden: proposalSearch.hidden, overviewWasHidden: subnetOverview.hidden };
  generation++;
  if (request) request.stopped = true;
  current?.session.stop();
  current?.dispose();
  currentMap?.dispose();
  current = currentMap = request = undefined;
  status({ work: 'settled' });
  elapsed.textContent = '';
  reportContainer.hidden = proposalSearch.hidden = subnetOverview.hidden = true;
  overview.clear();
  connectedEvidence = undefined;
  performance.visible(false);
  if (historicalBoundary) return historicalBoundary.showHistorical(snapshot?.scope.pool ? snapshot : undefined, id);
  reportContainer.replaceChildren();
  if (!inspectorWidget) return;
  const filter = { kind: 'waiting', message: 'Select a live comparison for Performance.' };
  const scene = snapshot?.scope.subnet ? { kind: 'ready', profile: mapSceneProfile, revision: 'historical/' + id,
    value: JSON.parse(JSON.stringify({ kind: 'comparison', subnet: snapshot.scope.subnet, registryVersion: snapshot.scope.registry,
      label: 'Historical Subnet Membership · ' + snapshot.stateLabel, members: snapshot.members, countries: snapshot.countries })) }
    : { kind: 'waiting', message: 'No verified map for this retained review.' };
  publishOutputs({ scene, filter });
}

function returnToLive() {
  dismissHistorical();
  if (historicalBoundary || resumeSubnet) {
    if (historicalBoundary) historicalBoundary.returnToLive();
    else resumeSubnet();
    library?.section.querySelector('.saved-reviews > summary').focus();
  } else if (activeView === 'subnet') document.querySelector('#subnet-search input').focus();
  else search.elements.first.focus();
}

let enterAdministration = row => openAdministrationView(() => changeView('proposal'), row);
let enterSplit = row => openSplitView(row);
const library = (!widget || inspectorWidget) && !bundledCase && !activeReplay ? mountReviewLibrary(remote, async () => {
  const pending = current?.session;
  if (request?.stopped === false) request.stopped = true;
  pending?.stop();
  await previewTask;
  await pending?.settled();
}, () => boundaryMode ? 'boundary' : 'subnet', LOCAL_REPLICA, false, {
  openHistorical, returnToLive, openAdministration: row => enterAdministration(row), openSplit: row => enterSplit(row),
  openSubnetOperation: row => openSubnetOperations().open(row),
  importAdministration: record => enterAdministration().importRecord(() => record),
  importSplit: record => enterSplit().importRecord(() => record),
}) : undefined;
if (library) reportContainer.before(library.section);
const secondaryLibrary = el('details', el('summary', 'Review library and capture queue'));
function showSplit() {
  if (library) {
    secondaryLibrary.append(library.section);
    reportContainer.after(secondaryLibrary);
  }
}

function openAdministrationView(exit, row, returnToConnected) {
  if (administration) { if (row) void administration.open(row); return administration; }
  library?.pause();
  leaveBoundary?.();
  changeView('administration', false);
  administration = mountAdministration(remote, { local: LOCAL_REPLICA, exit, returnToConnected,
    savedCasesChanged: () => { void library?.refresh(); } });
  reportStatus.textContent = '';
  reportContainer.hidden = false;
  reportContainer.replaceChildren(administration.section);
  if (row) void administration.open(row);
  else administration.section.querySelector('input[inputmode=numeric]').focus();
  if (library) reportContainer.after(library.section);
  return administration;
}

function openSplitView(row, options = {}) {
  if (!split) {
    library?.pause();
    leaveBoundary?.();
    changeView('split', false);
    split = mountSplitInspector(remote, { local: LOCAL_REPLICA, onSaved: library?.refresh, ...options });
    reportContainer.hidden = false;
    reportStatus.textContent = '';
    reportContainer.replaceChildren(split.section);
    showSplit();
  }
  if (row) void split.open(row);
  return split;
}

function openSubnetOperations(proposal = '') {
  if (subnetOperation) return subnetOperation;
  leaveBoundary?.();
  library?.pause();
  changeView('subnet-operation', false);
  unavailable('Subnet operation evidence has no Membership or Performance scope.');
  const editor = mountSubnetOperation({
    ...(framedDiscoveryInspection ? {
      back: () => location.assign('/proposals'),
      backLabel: 'Back to proposal overview',
    } : { back: () => changeView('proposal', false) }),
    onSaved: () => void library?.refresh(),
  });
  reportContainer.hidden = false;
  const input = Object.assign(el('input'), { inputMode: 'numeric', maxLength: 20, value: proposal });
  let latestInput = proposal, pendingId;

  function select() {
    const ticket = ++generation;
    editor.clear();
    pendingId = undefined;
    updateInspect();
    return () => ticket === generation;
  }
  const returnLive = action('Return to live review', () => {
    select();
    returnLive.hidden = true;
    controls.hidden = false;
    if (!latestInput && resumeConnectedOperations?.()) return;
    input.value = latestInput || input.value;
    input.focus();
  });
  returnLive.hidden = true;

  function openCase(state, show) {
    const active = select();
    const live = state === 'Live';
    returnLive.hidden = live;
    controls.hidden = !live;
    void show(active);
  }
  const inspect = action('Inspect proposal ID', () => {
    try {
      const [id] = proposalInput(input.value, '').value.map(BigInt);
      void inspectLive(id, true);
    } catch (error) { editor.status.textContent = error.message; }
  });
  function updateInspect() {
    inspect.disabled = pendingId !== undefined && input.value.trim() === String(pendingId);
  }
  async function inspectLive(id, manual = false) {
    if (pendingId === id) return;
    if (manual) latestInput = input.value = String(id);
    else if (!latestInput) input.value = String(id);
    const active = select();
    returnLive.hidden = true;
    controls.hidden = false;
    pendingId = id;
    updateInspect();
    editor.status.textContent = 'Waiting for the reviewer…';
    try {
      const outcome = await dispatchProposal(id, active, () => {
        editor.status.textContent = 'Identifying proposal #' + id + '…';
      });
      if (!active()) return;
      if (outcome.kind === 'membership' || (manual && outcome.kind === 'predecessor')) {
        changeView('proposal', false);
        search.elements.first.value = String(id);
        search.elements.second.value = '';
        startReview([id]);
      } else if (outcome.kind === 'failed' || outcome.kind === 'predecessor') {
        editor.status.textContent = 'Inspection failed · ' + outcome.message;
      }
    } finally {
      if (active()) {
        pendingId = undefined;
        updateInspect();
      }
    }
  }
  input.addEventListener('input', updateInspect);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); inspect.click(); }
  });
  const recorded = el('details', el('summary', 'Recorded subnet operation cases'),
    [['145487', 'Merge qj5wi into pae4o'], ['145483', 'Cool down qj5wi'], ['145484', 'Halt qj5wi at CUP height'],
      ['145485', 'Halt pae4o at CUP height']].map(([id, label]) => action('#' + id + ' · ' + label,
      () => openCase('Recorded', active => editor.show(recordedSubnetOperation(id), 'Recorded', active)))));
  subnetOperation = {
    stop: editor.clear,
    open: row => openCase('Saved', active => editor.open(row, active)),
    show: (data, link) => {
      if (!latestInput) input.value = data.id;
      openCase('Live', active => editor.show(data, 'Live', active, link));
    },
    inspect: inspectLive,
  };
  editor.section.querySelector('h2').after(returnLive);
  const controls = styled('div', 'controls', el('label', 'Live proposal ID', input), inspect);
  reportContainer.replaceChildren(controls, editor.status, editor.section, recorded);
  return subnetOperation;
}

async function dispatchProposal(id, active, running) {
  try {
    const reply = await remote(active, client => {
      running?.();
      return client.inspect_proposal_operation(id);
    });
    if (!active() || !reply) return { kind: 'stale' };
    const response = result(reply);
    if (!response.outcome.Ok) return { kind: 'failed', message: liveError(response.outcome.Err) };
    const row = response.outcome.Ok;
    const family = branch(row.kind);
    if (family === 'SubnetOperation' && !option(row.operation) && !option(row.creation ?? [])) {
      return { kind: 'failed', message: row.issues[0] ?? 'The subnet operation instruction could not be interpreted.' };
    }
    let link;
    switch (family) {
      case 'Administration': void enterAdministration().inspect(String(id)); return { kind: 'handled' };
      case 'Split': void enterSplit().inspectProposal(String(id)); return { kind: 'handled' };
      case 'Boundary':
        if (enterBoundary) { enterBoundary(String(id)); return { kind: 'handled' }; }
        break;
      case 'Firewall':
        link = el('a', 'Open Firewall Review for #' + id);
        link.href = (widget ? 'https://s45ab-wiaaa-aaaar-qcifq-cai.icp.net' : '') + '/firewall?proposal=' + id;
        if (widget) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
        break;
      case 'Membership': return { kind: 'membership' };
    }
    const operation = await liveSubnetOperation(response);
    if (!active()) return { kind: 'stale' };
    openSubnetOperations().show(operation, link);
    return { kind: 'handled' };
  } catch (error) {
    if (!active()) return { kind: 'stale' };
    if (missingUpdateMethod(error)) {
      return { kind: 'predecessor', message: 'Specialist inspection is unavailable on this Reviewer version.' };
    }
    return { kind: 'failed', message: error.message };
  }
}

if (widget) {
  document.body.classList.add('embedded', 'embed-' + widget.view);
  document.querySelector('.masthead').hidden = true;
  document.querySelector('#view-switch').hidden = true;
  if (inspectorWidget) {
    if (LOCAL_REPLICA) notice.textContent = 'Disposable rehearsal · fixture evidence, not live observations.';
    search.hidden = true;
    document.querySelector('#subnet-search').hidden = true;
    performance.visible(false);
    let subjectKey, boundary, hostValues, hostPublish, administrationSelection, centralSplit;
    const clearMaps = publish => {
      const empty = { kind: 'waiting', message: 'Provider and operator review has no map or performance scope.' };
      publish?.({ scene: empty, filter: empty });
    };
    enterAdministration = row => {
      administrationSelection = JSON.stringify(hostValues ?? {});
      publishScope = undefined;
      const back = () => {
        changeView('proposal', false, true);
        subjectKey = undefined;
        resumeFocus = true;
        if (hostValues) configure(hostValues, hostPublish);
      };
      const editor = openAdministrationView(back, row, () => {
      if (hostValues?.subject?.kind !== 'ready' && administrationSelection === JSON.stringify(hostValues ?? {})) return false;
        back();
        return true;
      });
      clearMaps(hostPublish);
      return editor;
    };
    enterSplit = row => {
      if (isSplitMode(hostValues?.splitMode)) return openSplitView(row, { embedded: true });
      centralSplit = true;
      clearMaps(hostPublish);
      return openSplitView(row, { returnToConnected: () => {
        centralSplit = false;
        changeView('proposal', false, true);
        subjectKey = undefined;
        resumeFocus = true;
        configure(hostValues, hostPublish);
        return true;
      } });
    };
    const reviewAdministration = action('Provider and operator review', () => enterAdministration());
    const reviewOperations = action('Subnet operations review', () => openSubnetOperations());
    let resumeFocus = false;
    resumeConnectedOperations = () => {
      if (readReviewMode(hostValues?.reviewMode) || hostValues?.subject?.kind !== 'ready') return false;
      changeView('proposal', false, true);
      subjectKey = undefined;
      resumeFocus = true;
      configure(hostValues, hostPublish);
      return true;
    };
    reportContainer.before(reviewAdministration, reviewOperations);
    acceptNexusHost(widget.host, configure);
    function configure(values = {}, publish) {
      hostValues = values;
      hostPublish = publish;
      if (subnetOperation) {
        publishScope = publish;
        if (latestOutputs) publish(latestOutputs);
        return;
      }
      const mode = readReviewMode(values.reviewMode);
      if (mode) {
        reviewAdministration.hidden = reviewOperations.hidden = true;
        if (mode === 'administration') {
          if (!administration) openAdministrationView(() => { changeView('proposal', false); configure(values, publish); });
        } else if (!subnetOperation) {
          openSubnetOperations();
        }
        return;
      }
      if (administration) {
        if (administration.isSaved() || administrationSelection === JSON.stringify(values)) {
          clearMaps(publish);
          return;
        }
        changeView('proposal', false, true);
        subjectKey = undefined;
      }
      if (split && centralSplit) { clearMaps(publish); return; }
      reviewAdministration.hidden = isSplitMode(values.splitMode) || isBoundaryMode(values.boundaryMode);
      reviewOperations.hidden = reviewAdministration.hidden;
      if (isSplitMode(values.splitMode)) {
        if (!split) {
          library?.pause();
          historicalBoundary?.clear();
          historicalBoundary = boundary = undefined;
          openSplitView(undefined, { embedded: true });
        }
        split.configure(publish);
        return;
      }
      if (split) changeView('proposal', false);
      boundaryMode = isBoundaryMode(values.boundaryMode);
      try {
        const profile = boundaryMode ? boundarySubjectProfile : inspectionSubjectProfile;
        const proposals = captureSelection(values.subject, profile, boundaryMode ? 'boundary' : 'subnet');
        if (proposals) {
          void library?.addObserved(proposals);
          return;
        }
      } catch (error) {
        reportStatus.textContent = error.message;
        return;
      }
      if (boundaryMode) {
        if (!boundary) {
          changeView('proposal', false, true);
          reportStatus.textContent = '';
          boundary = mountBoundaryInspector(remote, { embedded: true, local: LOCAL_REPLICA, onCapture: library?.refresh });
          reportContainer.replaceChildren(boundary.section);
          historicalBoundary = boundary;
          subjectKey = undefined;
        }
        boundary.configure(values.subject, publish);
        return;
      }
      if (boundary) {
        boundary.clear();
        boundary = historicalBoundary = undefined;
      }
      const input = values.subject;
      let subject, issue;
      try {
        if (input?.kind === 'ready') subject = readInspectionSubject(input);
        if (input?.kind === 'unavailable') issue = input.reason;
      } catch (error) {
        issue = error.message;
      }
      const key = subject && JSON.stringify(subject);
      resumeSubnet = () => selectSubnet(true);
      if (savedReview) {
        publishScope = publish;
        if (latestOutputs) publish(latestOutputs);
        return;
      }
      selectSubnet();
      function selectSubnet(resume = false) {
        if (!resume && key && key === subjectKey) {
          publishScope = publish;
          if (latestOutputs) publish(latestOutputs);
          return;
        }
        subjectKey = key;
        library?.pause();
        publishScope = undefined;
        connectedEvidence = undefined;
        connectedFilter.value = 'membership-union';
        changeView(subject?.kind === 'subnet' ? 'subnet' : 'proposal', false, true);
        if (resumeFocus) {
          resumeFocus = false;
          if (!reviewAdministration.hidden) reviewAdministration.focus();
        }
        publishScope = publish;
        if (!subject) {
          reportStatus.textContent = issue ?? 'Select a proposal or subnet to inspect.';
          publishEvidence(undefined, undefined, issue);
          return;
        }
        const loading = { kind: 'loading', message: 'Resolving authoritative membership evidence' };
        publishOutputs({ scene: loading, filter: loading });
        if (subject.kind === 'subnet') overview.load(subject.subnet);
        else startReview(subject.proposalIds.map(BigInt), undefined, subject.subnet,
          activityHint(input, subject.proposalIds.length === 1 ? subject.proposalIds[0] : undefined));
      }
    }
  } else if (widget.view === 'performance') {
    document.querySelector('#proposal-search').hidden = true;
    acceptNexusHost(widget.host, values => {
      const input = values.filter;
      let selection;
      try {
        if (input?.kind === 'ready') selection = readNodeFilter(input);
        performance.follow(selection, input?.kind === 'unavailable' ? input.reason : input?.message);
      } catch (error) {
        performance.follow(undefined, error.message);
      }
    });
  } else if (widget.view === 'subnet') {
    document.querySelector('#proposal-search').hidden = true;
    document.querySelector('#subnet-overview').hidden = false;
    performance.visible(false);
    const form = document.querySelector('#subnet-search');
    let supplied;
    acceptNexusHost(widget.host, (values, publish, configuration) => {
      const input = values.subnet;
      let next;
      let issue = input?.kind === 'unavailable' ? input.reason : undefined;
      if (input?.kind === 'ready') {
        try {
          if (!hasProfile(input, subnetInputProfile) || typeof input.value !== 'string') throw new Error();
          next = subnetInput(input.value).value;
        } catch {
          issue = 'The connected input did not supply a valid subnet principal.';
        }
      }

      publishScope = undefined;
      publishSelectedNode = configuration?.nodeDetails === 1;
      const changed = supplied !== next;
      supplied = next;
      if (changed || issue) {
        overview.clear();
        if (!next) form.elements.subnet.value = '';
      }
      form.hidden = !!next;
      publishScope = publish;
      if (issue) {
        document.querySelector('#subnet-status').textContent = issue;
        unavailable(issue);
      } else if (changed && next) {
        overview.load(next);
      } else if (latestOutputs) {
        const { node, ...outputs } = latestOutputs;
        if (publishSelectedNode) outputs.node = node ?? nodeOutput();
        publishOutputs(outputs);
      } else {
        publishEvidence();
      }
    });
  } else {
    performance.visible(false);
    search.hidden = true;
    acceptNexusHost(widget.host, (values, publish) => {
      publishScope = undefined;
      generation++;
      current?.session.stop();
      current?.dispose();
      currentMap?.dispose();
      current = currentMap = undefined;
      reportContainer.replaceChildren();
      clearInterval(timer);
      timer = undefined;
      status({ work: 'settled' });
      publishScope = publish;
      const anchor = values.proposals;
      if (anchor?.kind !== 'ready') {
        reportStatus.textContent = 'Waiting for proposal IDs.';
        return;
      }
      try {
        if (!hasProfile(anchor, proposalInputProfile)
          || !Array.isArray(anchor.value) || anchor.value.length > 2 || anchor.value.some(id => typeof id !== 'string')) {
          throw new Error('The view must supply one or two proposal IDs.');
        }
        const input = proposalInput(anchor.value[0] ?? '', anchor.value[1] ?? '');
        [search.elements.first.value, search.elements.second.value = ''] = input.value;
        startReview(input.value.map(BigInt));
      } catch (error) {
        reportStatus.textContent = error.message;
        unavailable(error.message);
      }
    });
  }
}

if (testCases.length) {
  showTestCatalogue(testCases, bundledCase);
  if (bundledCase?.asset && !bundledCase.boundary) {
    search.elements.first.value = bundledCase.proposalIds[0];
    search.elements.second.value = bundledCase.proposalIds[1] ?? '';
    search.elements.first.readOnly = true;
    search.elements.second.readOnly = true;
    if (bundledCase.proposalIds[1]) document.querySelector('#review-options').open = true;
    performance.visible(false);
  }
}

if (!widget && !bundledCase && !FIXTURE_REPLAY && !location.pathname.startsWith('/test-cases')) {
  const button = el('button', 'Subnet Activity');
  button.type = 'button';
  const narrow = matchMedia('(width < 68rem)');
  let listPosition, listScroll;
  const back = action('Back to subnet list', () => {
    layout.classList.remove('activity-inspecting');
    window.scrollTo(0, listPosition ?? 0);
    navigator.section.scrollTop = listScroll ?? 0;
    const target = navigator.section.querySelector('.activity-selection-focus') ?? button;
    target.focus({ preventScroll: true });
  });
  const navigator = mountActivityNavigator(remote, {
    capture: rows => void library?.addObserved(rows.map(row => ({ ...row, domain: 'subnet' }))),
    open(id, subnet, observation, row) {
      if ([7, 16, 23, 56, 59].includes(option(row?.function ?? []))) {
        void openSubnetOperations().inspect(id);
        return;
      }
      changeView('proposal', false);
      search.elements.first.value = String(id);
      search.elements.second.value = '';
      if (!request?.stopped && request?.ids.length === 1 && request.ids[0] === id
          && request.preferredSubnet === subnet && current) return;
      startReview([id], observation, subnet);
    },
    inspectSubnet(subnet) {
      changeView('subnet', false);
      overview.load(subnet);
    },
    showReview() {
      if (!layout.classList.contains('activity-inspecting')) {
        listPosition = window.scrollY;
        listScroll = navigator.section.scrollTop;
      }
      layout.classList.add('activity-inspecting');
      if (narrow.matches) {
        back.focus({ preventScroll: true });
        window.scrollTo(0, layout.offsetTop);
      }
    },
    references: () => activeView === 'proposal' ? current?.references : undefined,
    refreshed(observation) {
      if (activeView !== 'proposal' || !request || request.stopped) return;
      if (!request.discovered || request.discovered.attempt < observation.attempt) request.discovered = observation;
      request.acceptActivity?.(observation);
    },
  });
  back.classList.add('activity-back');
  const searchShell = document.querySelector('#proposal-search');
  const reviewArea = styled('div', 'activity-review', back);
  const layout = styled('div', 'activity-layout', navigator.section, reviewArea);
  searchShell.before(layout);
  reviewArea.append(searchShell, reportContainer, document.querySelector('#subnet-overview'));
  document.querySelector('.masthead-row').append(button);
  button.addEventListener('click', () => {
    layout.classList.remove('activity-inspecting');
    navigator.show();
  });
}

if (!widget && !bundledCase && !activeReplay && !location.pathname.startsWith('/test-cases')) {
  const openSplit = action('Subnet Split', () => {
    enterSplit().section.querySelector('input[inputmode=numeric]').focus();
  });
  document.querySelector('#view-switch').append(openSplit, action('Provider and operator review', () =>
    openAdministrationView(() => changeView('proposal'))), action('Subnet operations review', () => openSubnetOperations()));
}

if (!widget && (bundledCase?.boundary || (!activeReplay && !location.pathname.startsWith('/test-cases')))) {
  const boundary = mountBoundaryInspector(remote, { local: LOCAL_REPLICA, onCapture: library?.refresh, replay: bundledCase?.boundary ? bundledCase : undefined });
  let navigator;
  leaveBoundary = () => {
    boundaryMode = false;
    navigator?.dispose();
    navigator = undefined;
    boundary.clear();
    historicalBoundary = undefined;
  };
  const openBoundary = () => {
    boundaryMode = true;
    if (navigator) return;
    changeView('proposal', false, true);
    document.querySelector('#proposal-search').hidden = true;
    reportStatus.textContent = '';
    navigator = mountActivityNavigator(remote, {
      ...(library && { capture: rows => void library.addObserved(rows.map(row => ({ ...row, domain: 'boundary' }))) }),
      inspectPool: () => boundary.select([]),
      open: id => boundary.select([String(id)]),
      combine: (first, second) => boundary.select([String(first), String(second)]),
    });
    reportContainer.replaceChildren(navigator.section, boundary.section);
    historicalBoundary = boundary;
    notice.textContent = '';
    navigator.show();
  };
  enterBoundary = id => {
    openBoundary();
    boundary.select([id]);
  };
  if (bundledCase?.boundary) {
    document.querySelector('#view-switch').hidden = true;
    document.querySelector('#proposal-search').hidden = true;
    performance.visible(false);
    openBoundary();
  } else {
    for (const button of Object.values(switches)) button.addEventListener('click', leaveBoundary);
    document.querySelector('#view-switch').append(action('API Boundary Membership', openBoundary));
  }
}

if (standaloneInspection && !activeReplay) {
  if (framedDiscoveryInspection) {
    document.body.classList.add('embedded', 'embed-inspector');
    document.querySelector('.masthead').hidden = true;
    document.querySelector('#view-switch').hidden = true;
    acceptNexusHost(EMBED_WIDGET.host, () => {}, { fileOffers: true });
    openSubnetOperations(discoveryProposal);
  } else {
    openSubnetOperations().inspect(BigInt(discoveryProposal));
  }
}
