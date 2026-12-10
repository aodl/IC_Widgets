import { IDL } from '@icp-sdk/core/candid';
import { committee } from '../prototypes/proposal-overview/committee.js';
import { connectPrepared, preparedRead, readPreparedReply } from './prepared-spike-client.mjs';

const overview = document.querySelector('#overview');
const detail = document.querySelector('#review');
const results = document.querySelector('#results');
const saved = document.querySelector('#saved');
const status = document.querySelector('#status');

function el(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

function button(label, handler) {
  const node = el('button', label);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}

function date(ns) {
  return new Date(Number(ns / 1_000_000n)).toISOString();
}

function voteLabel(observed) {
  const now = BigInt(Date.now()) * 1_000_000n;
  if (!observed || now < observed.received_at_ns || now - observed.received_at_ns > 30_000_000_000n) {
    return 'Voting information needs a fresh Governance observation.';
  }
  const [reward] = observed.reward_status;
  const [deadline] = observed.deadline_seconds;
  if (reward === 1 && deadline !== undefined && now / 1_000_000_000n < deadline) {
    return 'Accepting votes at the last Governance observation.';
  }
  if ((reward === 2 || reward === 3) && deadline && deadline <= observed.received_at_ns / 1_000_000_000n) {
    return 'Voting closed at the last Governance observation.';
  }
  return 'Voting window unverified.';
}

function show(data, trigger, save) {
  const { snapshot, review, sources, version, receipts, revision } = data;
  const [proposal] = review.report.manifest.proposals;
  const title = review.proposal_text[0]?.[0]?.title[0] || 'Membership change';
  const heading = el('h1', '#' + proposal.id + ' · ' + title);
  const note = save ? voteLabel(snapshot.observed[0]) : 'Saved evidence · Historical snapshot';
  const back = button('Back to proposals', () => {
    detail.hidden = true;
    overview.hidden = false;
    trigger.focus();
  });
  detail.replaceChildren(back, heading, el('p', note), el('h2', 'Proposed committee changes'));
  for (const [subnet, comparison] of review.report.scenarios[0]?.subnets ?? []) {
    const projected = comparison.after_steps[0]?.[0];
    const committees = el('ul');
    committees.className = 'committees';
    committees.setAttribute('role', 'list');
    committees.append(committee({
      label: 'Observed committee', count: comparison.baseline.member_count,
      changed: projected?.removed.length ?? 0, changeLabel: 'leaving',
    }));
    if (projected) committees.append(committee({
      label: 'Projected committee', count: projected.member_count,
      changed: projected.added.length, changeLabel: 'joining',
    }));
    detail.append(el('h3', subnet.toText()), committees,
      el('p', projected
        ? projected.added.length + ' added · ' + projected.removed.length + ' removed. Outlined dots mark those members.'
        : 'Projected committee unavailable.'));
  }
  detail.append(el('p', 'Registry ' + review.report.manifest.registry_version
    + ' · Checked ' + review.listed_subnets + ' of '
    + (review.total_listed_subnets[0] ?? 'an unknown number of') + ' listed subnets.'));
  const evidence = el('details');
  evidence.append(el('summary', 'Technical evidence'), el('p', 'Analysis version ' + version + ' · Revision ' + revision),
    el('p', 'Governance ' + sources.governance.toText()), el('p', 'Registry ' + sources.registry.toText()),
    el('p', 'Proposal observed ' + date(proposal.observed_at_nanos)));
  const entries = el('ul');
  for (const receipt of receipts) {
    entries.append(el('li', receipt.method + ' · ' + date(receipt.observed_at) + ' · ' + receipt.reply_bytes + ' bytes'));
  }
  evidence.append(entries);
  detail.append(evidence);
  if (save) {
    const feedback = el('p');
    feedback.setAttribute('role', 'status');
    detail.append(button('Retain evidence', () => {
      try {
        save();
        feedback.textContent = 'Evidence saved in this browser.';
      } catch {
        feedback.textContent = 'The browser could not save this evidence.';
      }
    }), feedback);
  }
  overview.hidden = true;
  detail.hidden = false;
  heading.tabIndex = -1;
  heading.focus();
}

async function start() {
  const config = await fetch('/fixture.json').then(reply => reply.json());
  const connection = await connectPrepared({
    ...config, rootKey: Uint8Array.from(config.rootKey),
  });
  const key = 'prepared-membership-fixture/' + config.canisterId;
  function showSaved() {
    if (!localStorage.getItem(key)) return;
    const open = button('Open saved Membership evidence', async () => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw || raw.length > 450_000) throw new Error('Saved evidence unavailable.');
        const [reply] = IDL.decode([preparedRead], Uint8Array.from(atob(raw), character => character.charCodeAt(0)));
        const data = await readPreparedReply(reply, connection.trust, { historical: true });
        if (!data.review) throw new Error('Saved evidence has no analysis.');
        show(data, open);
      } catch {
        status.textContent = 'Saved evidence could not be verified.';
      }
    });
    saved.replaceChildren(open);
  }
  showSaved();
  const reply = await connection.read();
  const data = await readPreparedReply(reply, connection.trust);
  status.textContent = data.snapshot.complete_discovery ? data.snapshot.state : 'Governance scan incomplete. ' + data.snapshot.state;
  if (!data.review) return;
  const proposal = data.snapshot.proposal[0];
  const open = button('Open Membership proposal #' + proposal, () => show(data, open, () => {
    const wire = new Uint8Array(IDL.encode([preparedRead], [reply]));
    localStorage.setItem(key, wire.toBase64());
    showSaved();
  }));
  results.replaceChildren(el('p', voteLabel(data.snapshot.observed[0])), open);
}

start().catch(() => { status.textContent = 'Prepared results could not be verified.'; });
