export const overview = document.querySelector('#overview');
export const detail = document.querySelector('#review');
export const results = document.querySelector('#results');
export const saved = document.querySelector('#saved');
export const status = document.querySelector('#status');
const votingNotes = new WeakMap();
let votingTimer;
let disposeMembership;

export function onDetailDisposed(dispose) {
  disposeMembership = dispose;
}

export function replaceDetail(...children) {
  disposeMembership?.();
  disposeMembership = undefined;
  detail.replaceChildren(...children);
}

export function overviewReturn(trigger) {
  const position = { left: scrollX, top: scrollY, behavior: 'instant' };
  return fallback => {
    detail.hidden = true;
    replaceDetail();
    overview.hidden = false;
    updateVotingNotes();
    const control = trigger?.isConnected ? trigger : fallback?.();
    control?.focus({ preventScroll: true });
    scrollTo(position);
  };
}

export function revealPendingReview() {
  overview.hidden = true;
  detail.hidden = false;
  detail.tabIndex = -1;
  detail.setAttribute('aria-label', 'Proposal review');
  detail.focus({ preventScroll: true });
  updateVotingNotes();
}

export function el(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

export function button(label, handler) {
  const node = el('button', label);
  node.type = 'button';
  node.addEventListener('click', () => {
    if (node.getAttribute('aria-disabled') !== 'true') handler();
  });
  return node;
}

export function date(ns) {
  return new Date(Number(ns / 1_000_000n)).toISOString();
}

function voteLabel(observed, now) {
  if (!observed || now < observed.received_at_ns || now - observed.received_at_ns > 30_000_000_000n) {
    return { text: 'Voting information needs a fresh Governance observation.' };
  }
  const staleAt = observed.received_at_ns + 30_000_000_001n;
  const [reward] = observed.reward_status;
  const [deadline] = observed.deadline_seconds;
  const deadlineNs = deadline === undefined ? undefined : deadline * 1_000_000_000n;
  if (reward === 1 && deadlineNs !== undefined && deadlineNs !== 0n) {
    return now < deadlineNs ? {
      phase: 'accepting', text: 'Accepting votes at the last Governance observation.',
      updateAt: deadlineNs < staleAt ? deadlineNs : staleAt,
    } : { text: 'The last observed deadline has passed. Voting status is unverified.', updateAt: staleAt };
  }
  if ((reward === 2 || reward === 3) && deadline && deadline <= observed.received_at_ns / 1_000_000_000n) {
    return { phase: 'closed', text: 'Voting closed at the last Governance observation.', updateAt: staleAt };
  }
  return { text: 'Voting window unverified.', updateAt: staleAt };
}

export function votingNote(observed) {
  const note = el('p');
  note.dataset.preparedVoting = '';
  votingNotes.set(note, observed);
  return note;
}

export function resultFocus() {
  const control = document.activeElement;
  if (results.contains(control) && control.dataset.proposal) {
    return { control, top: control.getBoundingClientRect().top };
  }
}

export function restoreResultPosition(control, top) {
  const shift = control.getBoundingClientRect().top - top;
  if (shift) scrollBy({ top: shift, behavior: 'instant' });
}

export function updateVotingNotes() {
  clearTimeout(votingTimer);
  const focus = resultFocus();
  const now = BigInt(Date.now()) * 1_000_000n;
  let next;
  let accepting = 0;
  let unverified = 0;
  // Only attached notes in the catalogue and the current review contribute.
  for (const note of document.querySelectorAll('[data-prepared-voting]')) {
    const { text, updateAt, phase } = voteLabel(votingNotes.get(note), now);
    if (results.contains(note)) {
      if (phase === 'accepting') accepting++;
      else if (phase !== 'closed') unverified++;
    }
    if (note.textContent !== text) note.textContent = text;
    if (updateAt !== undefined && (next === undefined || updateAt < next)) next = updateAt;
  }
  const votingCount = document.getElementById('accepting-count');
  if (votingCount) votingCount.textContent = String(accepting);
  const unknownCount = document.getElementById('unverified-count');
  if (unknownCount) unknownCount.textContent = unverified ? unverified + ' unverified' : '';
  if (next !== undefined) {
    votingTimer = setTimeout(updateVotingNotes, Number((next - now + 999_999n) / 1_000_000n));
  }
  if (focus) restoreResultPosition(focus.control, focus.top);
}
