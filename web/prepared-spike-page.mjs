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

export async function mountPreparedOverview(connection) {
  const selection = { current: 0 };
  const notice = el('p', 'Opening Saved reviews…');
  notice.setAttribute('role', 'status');
  const placeholder = el('details');
  placeholder.className = 'card saved-reviews';
  placeholder.append(el('summary', 'Saved reviews'), notice);
  saved.append(placeholder);
  let reviews;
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
  status.before(el('p', 'Public proposals awaiting a decision or accepting votes. '
    + 'Proposals ineligible for voting rewards are excluded.'));
  status.after(refresh);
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
      status.textContent = catalogue.complete_discovery ? 'Governance scan complete for this scope.'
        : 'Governance scan incomplete. Additional proposals may be missing.';
      if (catalogue.scanned_at_ns[0]) status.append(' Last scan ', catalogueTime(catalogue.scanned_at_ns[0]), '.');
      const [service] = catalogue.service;
      if (service) status.append(service.enabled ? ' ' + service.state + '.' : ' Preparation is paused.');
      const list = el('ul');
      list.className = 'proposals';
      list.setAttribute('role', 'list');
      list.setAttribute('aria-label', 'Prepared proposals');
      const actions = new Map();
      for (const row of catalogue.rows) {
        const family = row.family[0] || 'Proposal';
        const observed = row.observed[0];
        const decision = ['Awaiting decision', 'Rejected', 'Adopted', 'Executed', 'Failed'][observed?.decision_status - 1]
          || 'Decision status unverified';
        const card = el('li');
        const decisionStatus = el('p', decision);
        if (observed) decisionStatus.append(' · Observed ', catalogueTime(observed.received_at_ns));
        card.append(el('h2', '#' + row.id + ' · ' + (row.title[0] || family)),
          decisionStatus, votingNote(observed), el('p', row.state));
        if (row.result_sha256[0]) {
          const [basis] = row.evidence_basis;
          if (basis) {
            const [pin] = basis.registry_version;
            const [revalidation] = basis.revalidation;
            const expired = BigInt(Date.now()) * 1_000_000n >= basis.refresh_after_ns;
            const evidence = el('p', pin === undefined ? 'Registry pin unavailable' : 'Registry ' + pin);
            evidence.append(' · Evidence prepared ', catalogueTime(basis.prepared_at_ns));
            if (revalidation) evidence.append(' · Pin confirmed ', catalogueTime(revalidation.checked_at_ns));
            if (expired && observed?.decision_status === 1) evidence.append(' · Evidence refresh due');
            card.append(evidence);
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
              const [reply, openReview] = await Promise.all([
                connection.result(row.id, row.result_sha256[0]), loadReviews(),
              ]);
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
        }
        list.append(card);
      }
      const empty = !catalogue.scanned_at_ns.length ? 'Discovery has not run yet.'
        : catalogue.complete_discovery ? 'No proposals were found in this scope.'
          : 'No proposals were found in this partial scan.';
      results.replaceChildren(list.childElementCount ? list : el('p', empty));
      updateVotingNotes();
      if (focus) {
        const action = actions.get(focus.control.dataset.proposal);
        (action ?? refresh).focus({ preventScroll: true });
        if (action) restoreResultPosition(action, focus.top);
      }
    } catch {
      if (ticket === selection.current) status.textContent = 'The proposal list could not be verified.';
    } finally {
      refresh.removeAttribute('aria-disabled');
      if (ticket !== selection.current && status.textContent === loading) status.replaceChildren(...previousStatus);
    }
  }
  await loadCatalogue();
}
