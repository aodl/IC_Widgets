import { decisionLabel, discoveryComplete, discoveryRow } from './prepared-lifecycle.mjs';
import { readPreparedCatalogue } from './prepared-spike-catalogue.mjs';
import { results, saved, status, button, date, el, votingNote, updateVotingNotes, overviewReturn,
  resultFocus, restoreResultPosition } from './prepared-spike-view.mjs';

const catalogueDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
});

function catalogueTime(nanos) {
  const instant = date(nanos);
  return Object.assign(el('time', catalogueDate.format(new Date(instant)) + ' UTC'), {
    dateTime: instant, title: instant,
  });
}

export async function mountPreparedOverview(connection, { preview = false, discover } = {}) {
  const selection = { current: 0 };
  const notice = el('p', 'Opening Saved reviews…');
  notice.setAttribute('role', 'status');
  const placeholder = el('details');
  placeholder.className = 'card saved-reviews';
  placeholder.append(el('summary', 'Saved reviews'), notice);
  saved.append(placeholder);
  let reviews;
  let previewRequest;
  const previewResults = new Map();
  const latestDiscovery = new Map();
  let preparedLifecycle = [];
  const paintLifecycle = (target, row) => {
    const fresh = latestDiscovery.get(row.id);
    const observed = row.observed[0];
    if (fresh && (!observed || fresh.observed_at >= observed.received_at_ns)) {
      const label = el('p', decisionLabel(fresh.decision[0]) + ' · Observed ');
      label.append(catalogueTime(fresh.observed_at));
      if (fresh.deadline[0]) label.append(' · Voting deadline ', catalogueTime(fresh.deadline[0] * 1_000_000_000n));
      target.replaceChildren(label, votingNote({
        received_at_ns: fresh.observed_at, reward_status: fresh.reward_status ?? [], deadline_seconds: fresh.deadline,
      }));
      return;
    }
    const label = el('p', observed ? 'Last observed · ' + decisionLabel(observed.decision_status)
      : 'Decision status unavailable');
    if (observed) label.append(' · Observed ', catalogueTime(observed.received_at_ns));
    target.replaceChildren(label, votingNote(observed));
  };
  const showPreview = (target, value) => {
    if (!value?.changes.length) return;
    const changes = el('ul');
    for (const change of value.changes) changes.append(el('li', change));
    target.replaceChildren(changes, el('p', value.limitation));
    target.hidden = false;
  };
  async function previewResult(reply, target, row, revision) {
    const [valueReply, { readPreparedReply }, { preparedResultSummary }] = await Promise.all([
      reply, import('./prepared-spike-client.mjs'), import('./prepared-result-summary.mjs'),
    ]);
    const data = await readPreparedReply(valueReply, connection.trust);
    if (data.snapshot.proposal[0] !== row.id || data.revision !== revision) return;
    if (!target.isConnected) return;
    const value = preparedResultSummary(data);
    previewResults.set(revision, value);
    showPreview(target, value);
  }
  function loadReviews() {
    return reviews ??= import('./prepared-spike-review.mjs')
      .then(module => module.mountPreparedReviews(connection, selection, placeholder))
      .catch(error => {
        reviews = undefined;
        throw error;
      });
  }
  placeholder.addEventListener('toggle', () => {
    if (!placeholder.open || !placeholder.isConnected) return;
    notice.textContent = 'Opening Saved reviews…';
    void loadReviews().catch(() => {
      notice.textContent = 'Saved reviews could not be opened. Close and reopen this section to try again.';
    });
  });

  const refresh = button('Refresh proposal list', () => void loadCatalogue());
  refresh.setAttribute('aria-describedby', status.id);
  const scan = el('details');
  scan.className = 'catalogue-tools';
  const observation = el('p');
  scan.append(el('summary', 'Coverage and refresh'), el('p',
    'Public proposals awaiting a decision or accepting votes. Proposals ineligible for voting rewards are excluded.'),
  observation, refresh);
  const metrics = el('dl');
  metrics.className = 'catalogue-summary';
  metrics.hidden = true;
  function stat(label, id) {
    const value = Object.assign(el('strong'), { id });
    const description = el('dd');
    description.append(value);
    const group = el('div');
    group.append(el('dt', label), description);
    metrics.append(group);
    return value;
  }
  const awaiting = stat('Open in last preparation scan', 'awaiting-count');
  const voting = stat('Accepting votes in preparation list', 'accepting-count');
  const unknown = el('span');
  unknown.id = 'unverified-count';
  voting.parentElement.append(unknown);
  const ready = stat('Prepared results', 'prepared-count');
  ready.parentElement.append(Object.assign(el('span'), { id: 'result-count' }));
  status.before(metrics);
  status.after(scan);
  if (discover) {
    const inventory = el('section');
    inventory.setAttribute('aria-label', 'Current proposal discovery');
    const feedback = el('p', 'Check Governance for newer proposals without changing retained evidence.');
    feedback.setAttribute('role', 'status');
    const observed = el('div');
    const refreshDiscovery = button('Discover current proposals', async () => {
      refreshDiscovery.setAttribute('aria-disabled', 'true');
      feedback.textContent = 'Checking current Governance proposals…';
      try {
        const retained = preparedLifecycle.filter(([, row]) => row.result_sha256[0]).map(([, row]) => row.id);
        const payload = await discover(retained);
        const observedNow = new Map([...payload.proposals, ...(payload.retained_lifecycle?.[0] ?? [])]
          .map(row => [row.id, row]));
        for (const [, { id }] of preparedLifecycle) {
          const row = observedNow.get(id);
          if (row && (!latestDiscovery.has(id) || row.observed_at >= latestDiscovery.get(id).observed_at)) {
            latestDiscovery.set(id, row);
          }
        }
        for (const [target, row] of preparedLifecycle) paintLifecycle(target, row);
        updateVotingNotes();
        const observationWindow = payload.observation_window?.[0];
        feedback.replaceChildren('Discovery ' + (discoveryComplete(payload) ? 'complete for the searched decision and voting scopes'
          : 'incomplete. Other proposals may be missing'));
        if (observationWindow) feedback.append(' · Observed ', catalogueTime(observationWindow[1]));
        const unavailable = retained.filter(id => !observedNow.has(id)).length;
        if (unavailable) feedback.append(' · ' + unavailable + ' retained proposal lifecycle observations unavailable.');
        const rows = el('ul');
        for (const row of payload.proposals) {
          const view = discoveryRow(row);
          const item = el('li', '#' + row.id + ' · ' + (row.title[0] || 'Proposal'));
          item.append(el('p', view.decision + ' · ' + view.voting + ' · ' + view.support));
          const clock = el('p', 'Observed ');
          clock.append(catalogueTime(row.observed_at));
          if (row.deadline[0]) clock.append(' · Voting deadline ', catalogueTime(row.deadline[0] * 1_000_000_000n));
          item.append(clock);
          if (view.review) {
            const link = el('a', 'Open ' + view.review + ' review for #' + row.id);
            link.href = '/embed?proposal=' + row.id;
            if (window.top === window) Object.assign(link, { target: '_blank', rel: 'noopener' });
            item.append(link);
          }
          rows.append(item);
        }
        observed.replaceChildren(rows.childElementCount ? rows : el('p', 'No proposals returned in the searched scope.'));
      } catch (error) {
        feedback.textContent = 'Discovery failed. ' + (observed.hasChildNodes() ? 'Showing the last observed inventory. ' : '')
          + (error.message === 'another on-demand request is running'
            ? 'The reviewer is busy. Wait for the other request to finish before trying again.' : error.message);
      } finally {
        refreshDiscovery.removeAttribute('aria-disabled');
      }
    });
    inventory.append(refreshDiscovery, feedback, observed);
    status.after(inventory);
  }
  async function loadCatalogue() {
    const ticket = ++selection.current;
    const previousStatus = [...status.childNodes];
    const loading = 'Checking the prepared proposal list…';
    refresh.setAttribute('aria-disabled', 'true');
    status.textContent = loading;
    try {
      const catalogue = await readPreparedCatalogue(await connection.catalogue(), connection.trust);
      if (ticket !== selection.current) return;
      const focus = resultFocus();
      status.textContent = catalogue.complete_discovery ? 'Last Governance scan completed for this scope.'
        : 'Last Governance scan incomplete. Additional proposals may be missing.';
      observation.replaceChildren();
      if (catalogue.scanned_at_ns[0]) {
        status.append(' Observed ', catalogueTime(catalogue.scanned_at_ns[0]), '.');
        observation.append('Last scan ', catalogueTime(catalogue.scanned_at_ns[0]), '. ');
      }
      const [service] = catalogue.service;
      if (service) observation.append(service.enabled ? service.state + '.' : 'Preparation is paused.');
      awaiting.textContent = String(catalogue.rows.filter(row => row.observed[0]?.decision_status === 1).length);
      ready.textContent = String(catalogue.rows.filter(row => row.result_sha256[0]).length);
      ready.nextElementSibling.textContent = 'of ' + catalogue.rows.length + ' in the preparation list';
      metrics.hidden = !catalogue.scanned_at_ns.length;
      const list = el('ul');
      list.className = 'proposals';
      list.setAttribute('role', 'list');
      list.setAttribute('aria-label', 'Prepared proposals');
      const actions = new Map();
      const resultRevisions = new Set();
      const lifecycle = [];
      let firstPreview;
      const readyRows = catalogue.rows.filter(row => row.result_sha256[0]);
      const remainingRows = catalogue.rows.filter(row => !row.result_sha256[0]);
      for (const row of [...readyRows, ...remainingRows]) {
        const family = row.family[0] || 'Proposal';
        const observed = row.observed[0];
        const card = el('li');
        const decisionStatus = el('div');
        paintLifecycle(decisionStatus, row);
        lifecycle.push([decisionStatus, row]);
        card.append(el('h2', '#' + row.id + ' · ' + (row.title[0] || family)));
        if (row.result_sha256[0]) {
          const revision = new Uint8Array(row.result_sha256[0]).toHex();
          resultRevisions.add(revision);
          const excerpt = el('div');
          excerpt.className = 'prepared-preview';
          excerpt.hidden = true;
          showPreview(excerpt, previewResults.get(revision));
          if (!firstPreview && !previewResults.has(revision)) firstPreview = { row, revision, excerpt };
          card.append(excerpt);
          let evidence;
          const [basis] = row.evidence_basis;
          if (basis) {
            const [pin] = basis.registry_version;
            const [revalidation] = basis.revalidation;
            const expired = BigInt(Date.now()) * 1_000_000n >= basis.refresh_after_ns;
            evidence = el('p', pin === undefined ? 'Registry pin unavailable' : 'Registry ' + pin);
            evidence.append(' · Evidence prepared ', catalogueTime(basis.prepared_at_ns));
            if (revalidation) evidence.append(' · Pin confirmed ', catalogueTime(revalidation.checked_at_ns));
            if (expired && observed?.decision_status === 1) evidence.append(' · Evidence refresh due');
          }
          const feedback = el('p');
          feedback.id = 'prepared-result-status-' + row.id;
          feedback.setAttribute('role', 'status');
          const open = button('Open ' + family + ' proposal #' + row.id, async () => {
            const restore = overviewReturn(open);
            const active = ++selection.current;
            open.setAttribute('aria-disabled', 'true');
            feedback.textContent = 'Checking the prepared evidence…';
            try {
              const request = previewRequest?.revision === revision && previewRequest.reply && Date.now() < previewRequest.expires
                ? previewRequest.reply.catch(() => connection.result(row.id, row.result_sha256[0]))
                : connection.result(row.id, row.result_sha256[0]);
              const [reply, openReview] = await Promise.all([request, loadReviews()]);
              if (preview && !previewResults.has(revision)) void previewResult(reply, excerpt, row, revision).catch(() => {});
              if (active === selection.current) await openReview(reply, row, active, restore);
              feedback.textContent = '';
            } catch {
              if (active === selection.current) feedback.textContent = 'This result could not be opened. Refresh the proposal list and try again.';
            } finally {
              open.removeAttribute('aria-disabled');
              if (active !== selection.current) feedback.textContent = '';
            }
          });
          const key = String(row.id);
          open.dataset.proposal = key;
          open.setAttribute('aria-describedby', feedback.id);
          actions.set(key, open);
          card.append(open, feedback);
          if (evidence) card.append(evidence);
        }
        card.append(decisionStatus);
        if (!row.result_sha256[0]) card.append(el('p', row.state));
        list.append(card);
      }
      const empty = !catalogue.scanned_at_ns.length ? 'Discovery has not run yet.'
        : catalogue.complete_discovery ? 'No proposals are queued for preparation in this scope. Use on-demand review to inspect another proposal.'
          : 'This partial scan has no proposals queued for preparation yet. Use on-demand review to inspect another proposal.';
      results.replaceChildren(list.childElementCount ? list : el('p', empty));
      preparedLifecycle = lifecycle;
      const activeIds = new Set(lifecycle.map(([, row]) => row.id));
      for (const id of latestDiscovery.keys()) if (!activeIds.has(id)) latestDiscovery.delete(id);
      for (const revision of previewResults.keys()) if (!resultRevisions.has(revision)) previewResults.delete(revision);
      if (preview && firstPreview && !previewRequest) {
        // One result query per page load, after the catalogue is visible. This reads prepared bytes only.
        const { row, revision, excerpt } = firstPreview;
        previewRequest = { revision, expires: Date.now() + 8_000, reply: connection.result(row.id, row.result_sha256[0]) };
        void previewResult(previewRequest.reply, excerpt, row, revision).catch(() => {});
        setTimeout(() => { delete previewRequest.reply; }, 8_000);
      }
      updateVotingNotes();
      if (focus) {
        const action = actions.get(focus.control.dataset.proposal);
        (action ?? refresh).focus({ preventScroll: true });
        if (action) restoreResultPosition(action, focus.top);
      }
    } catch {
      if (ticket === selection.current) {
        status.textContent = 'The proposal list could not be verified.';
        metrics.hidden = true;
      }
    } finally {
      refresh.removeAttribute('aria-disabled');
      if (ticket !== selection.current && status.textContent === loading) status.replaceChildren(...previousStatus);
    }
  }
  await loadCatalogue();
}
