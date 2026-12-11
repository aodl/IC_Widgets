import { IDL } from '@icp-sdk/core/candid';
import { mountPreparedMembership, preparedMembershipMaps } from './src/prepared-membership-profile.js';
import { preparedRead, readPreparedCatalogue, readPreparedReply, routingDiscoveryReceipt } from './prepared-spike-client.mjs';
import { reviewZip } from './src/review-export.js';
import { saveFile } from './src/view.js';
import { caseRecord, insertCaseRow, readCases } from './src/review-case-store.js';
import { mountReviewLibrary } from './src/review-library.js';
import { mountSplitInspector } from './src/split-inspector.js';
import { mountSubnetOperation, subnetOperationRecord } from './src/subnet-operation-review.js';
import { mountBoundaryInspector } from './src/boundary-inspector.js';
import { captureBoundaryResponse } from './src/review-capture.js';
import { mountAdministration } from './src/administration-inspector.js';
import { administrationKeys, preparedAdministrationRecord } from './src/administration-review.js';
import { firewallCaseRecord, renderFirewallReview } from './src/firewall-review.js';
import { openPreparedPublication } from './prepared-spike-publication.mjs';

const overview = document.querySelector('#overview');
const detail = document.querySelector('#review');
const results = document.querySelector('#results');
const saved = document.querySelector('#saved');
const status = document.querySelector('#status');
const votingNotes = new WeakMap();
let votingTimer;
let disposeMembership;

function replaceDetail(...children) {
  disposeMembership?.();
  disposeMembership = undefined;
  detail.replaceChildren(...children);
}

function overviewReturn(trigger) {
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

function revealPendingReview() {
  overview.hidden = true;
  detail.hidden = false;
  detail.tabIndex = -1;
  detail.setAttribute('aria-label', 'Proposal review');
  detail.focus({ preventScroll: true });
  updateVotingNotes();
}

function el(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

function button(label, handler) {
  const node = el('button', label);
  node.type = 'button';
  node.addEventListener('click', () => {
    if (node.getAttribute('aria-disabled') !== 'true') handler();
  });
  return node;
}

function date(ns) {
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
      text: 'Accepting votes at the last Governance observation.',
      updateAt: deadlineNs < staleAt ? deadlineNs : staleAt,
    } : { text: 'The last observed deadline has passed. Voting status is unverified.', updateAt: staleAt };
  }
  if ((reward === 2 || reward === 3) && deadline && deadline <= observed.received_at_ns / 1_000_000_000n) {
    return { text: 'Voting closed at the last Governance observation.', updateAt: staleAt };
  }
  return { text: 'Voting window unverified.', updateAt: staleAt };
}

function votingNote(observed) {
  const note = el('p');
  note.dataset.preparedVoting = '';
  votingNotes.set(note, observed);
  return note;
}

function resultFocus() {
  const control = document.activeElement;
  if (results.contains(control) && control.dataset.proposal) {
    return { control, top: control.getBoundingClientRect().top };
  }
}

function restoreResultPosition(control, top) {
  const shift = control.getBoundingClientRect().top - top;
  if (shift) scrollBy({ top: shift, behavior: 'instant' });
}

function updateVotingNotes() {
  clearTimeout(votingTimer);
  const focus = resultFocus();
  const now = BigInt(Date.now()) * 1_000_000n;
  let next;
  // Only attached notes in the catalogue and the current review contribute.
  for (const note of document.querySelectorAll('[data-prepared-voting]')) {
    const { text, updateAt } = voteLabel(votingNotes.get(note), now);
    if (note.textContent !== text) note.textContent = text;
    if (updateAt !== undefined && (next === undefined || updateAt < next)) next = updateAt;
  }
  if (next !== undefined) {
    votingTimer = setTimeout(updateVotingNotes, Number((next - now + 999_999n) / 1_000_000n));
  }
  if (focus) restoreResultPosition(focus.control, focus.top);
}

function downloadSources(data, wire) {
  const { review, sourceReplies, receipts, sources, revision, reviewer, version } = data;
  const files = [['certified-snapshot.didbin', wire]];
  const manifest = {
    schema: 'ic-widgets-prepared-source-evidence/1', reviewer, revision, analysisVersion: version,
    registry: data.split?.data.pin ?? data.operation?.pin ?? data.administration?.pin
      ?? (data.boundary ? String(data.boundary.registry_version[0] ?? '') : data.firewall ? data.firewall.registry
        : review && String(review.report.manifest.registry_version)),
    governance: sources.governance.toText(), registryCanister: sources.registry.toText(),
    observations: [],
  };
  const byId = new Map(receipts.map(row => [row.id, row]));
  for (const source of sourceReplies) {
    const receipt = byId.get(source.observation);
    const prefix = 'sources/' + source.observation;
    const request = prefix + '-argument.bin';
    files.push([request, source.argument]);
    const [reply] = source.reply;
    const response = reply === undefined ? undefined : prefix + '-reply.bin';
    if (response) files.push([response, reply]);
    manifest.observations.push({
      id: String(receipt.id), method: receipt.method, source: receipt.source.toText(),
      item: receipt.item, observedAt: date(receipt.observed_at), request, response,
      argumentSha256: new Uint8Array(receipt.argument_hash).toHex(),
      replySha256: receipt.reply_hash[0] && new Uint8Array(receipt.reply_hash[0]).toHex(),
      rejection: receipt.reject[0],
      ...(receipt.reused?.[0] && { reusedAtSamePin: true }),
    });
  }
  for (const receipt of data.operation ? receipts.filter(routingDiscoveryReceipt) : []) {
    manifest.observations.push({
      id: String(receipt.id), method: receipt.method, source: receipt.source.toText(), item: receipt.item,
      observedAt: date(receipt.observed_at), archive: 'receipt only', replyBytes: String(receipt.reply_bytes),
      argumentSha256: new Uint8Array(receipt.argument_hash).toHex(),
      replySha256: receipt.reply_hash[0] && new Uint8Array(receipt.reply_hash[0]).toHex(), rejection: receipt.reject[0],
    });
  }
  files.push(['manifest.json', new TextEncoder().encode(JSON.stringify(manifest, null, 2))]);
  const family = data.split ? 'split' : data.operation ? 'subnet-operation' : data.boundary ? 'boundary'
    : data.firewall ? 'firewall' : data.administration ? 'administration' : 'membership';
  saveFile(family + '-' + data.snapshot.proposal[0] + '-source-evidence.zip',
    reviewZip(files), 'application/zip');
}

function show(data, restore, wire, save, publication, maps = preparedMembershipMaps(data)) {
  const { review, sources, version, receipts, revision } = data;
  const [proposal] = review.report.manifest.proposals;
  const title = review.proposal_text[0]?.[0]?.title[0] || 'Membership change';
  const heading = el('h1', '#' + proposal.id + ' · ' + title);
  const note = save ? votingNote(data.votingObservation) : el('p', 'Saved evidence · Historical snapshot');
  const back = button('Back to proposals', restore);
  const membership = mountPreparedMembership(data, maps);
  replaceDetail(back, heading, note, membership.section);
  disposeMembership = membership.dispose;
  detail.append(el('p', 'Registry ' + review.report.manifest.registry_version
    + ' · Checked ' + review.listed_subnets + ' of '
    + (review.total_listed_subnets[0] ?? 'an unknown number of') + ' listed subnets.'));
  const evidence = el('details');
  evidence.append(el('summary', 'Technical evidence'), el('p', 'Analysis version ' + version + ' · Revision ' + revision),
    el('p', 'Governance ' + sources.governance.toText()), el('p', 'Registry ' + sources.registry.toText()),
    el('p', 'Proposal observed ' + date(proposal.observed_at_nanos)));
  const entries = el('ul');
  for (const receipt of receipts) {
    entries.append(el('li', receipt.method + ' · ' + date(receipt.observed_at) + ' · ' + receipt.reply_bytes + ' bytes'
      + (receipt.reused?.[0] ? ' · Reused at the same Registry pin' : '')));
  }
  evidence.append(entries);
  detail.append(evidence);
  evidence.append(button('Download certified snapshot', () => saveFile(
    'membership-' + proposal.id + '-certified-snapshot.didbin', wire, 'application/octet-stream')));
  if (data.sourceReplies) {
    evidence.append(button('Download source evidence', () => downloadSources(data, wire)));
  } else {
    evidence.append(el('p', 'This revision contains source receipts. Raw source replies are unavailable.'));
  }
  if (save) {
    const feedback = el('p');
    feedback.setAttribute('role', 'status');
    detail.append(button('Retain evidence', async () => {
      try {
        await save();
        feedback.textContent = 'Evidence saved in this browser.';
      } catch {
        feedback.textContent = 'The browser could not save this evidence.';
      }
    }), feedback);
  }
  if (publication) detail.append(publication);
  detail.hidden = false;
  heading.tabIndex = -1;
  heading.focus();
  overview.hidden = true;
  updateVotingNotes();
}

export async function mountPreparedOverview(connection) {
  let selection = 0;
  const legacyKey = 'prepared-membership-fixture/' + connection.trust.canister.toText();
  const caseKey = data => 'prepared-membership/' + data.reviewer + '/' + data.revision;
  async function retain(data, wire) {
    const [proposal] = data.review.report.manifest.proposals;
    const key = caseKey(data);
    const inserted = await insertCaseRow({
      key, revision: data.revision, proposal: String(proposal.id),
      registry: String(data.review.report.manifest.registry_version), wire, bytes: wire.length,
    });
    if (!inserted) {
      const existing = (await readCases()).find(row => row.key === key);
      if (!existing || caseKey(await verifyStored(existing.wire)) !== key) {
        throw new Error('The existing saved revision could not be verified.');
      }
    }
    return inserted;
  }
  async function verifyStored(wire) {
    if (!(wire instanceof Uint8Array) || wire.length > 340_000) throw new Error('Saved evidence unavailable.');
    const [reply] = IDL.decode([preparedRead], wire);
    const data = await readPreparedReply(reply, connection.trust, { historical: true });
    if (!data.review && !data.operation && !data.boundary && !data.firewall && !data.administration) throw new Error('This certified result type cannot be imported here.');
    return data;
  }
  function showSplit(restore, data, wire) {
    const back = () => {
      inspector.stop();
      restore();
    };
    const inspector = mountSplitInspector(undefined, { onSaved: () => library.refresh() });
    replaceDetail(button('Back to proposals', back), inspector.section);
    if (data) {
      const evidence = el('details');
      evidence.append(el('summary', 'Certified preparation evidence'), el('p', 'Revision ' + data.revision),
        button('Download source evidence', () => downloadSources(data, wire)));
      detail.append(votingNote(data.votingObservation), evidence);
    }
    revealPendingReview();
    return inspector;
  }
  function showOperation(restore, data, wire) {
    const owner = selection;
    const active = () => owner === selection && !detail.hidden;
    const back = () => {
      selection++;
      inspector.clear();
      restore();
    };
    const inspector = mountSubnetOperation({ back, backLabel: 'Back to proposals', onSaved: () => library.refresh() });
    replaceDetail(inspector.section, inspector.status);
    revealPendingReview();
    if (data && wire) {
      const evidence = el('details');
      evidence.append(el('summary', 'Certified preparation evidence'), el('p', 'Revision ' + data.revision));
      if (data.operation.merge) evidence.append(el('p', 'The routing discovery page is represented by its receipt. The archive includes the exact replies for the selected Registry shards.'));
      evidence.append(button('Download source evidence', () => downloadSources(data, wire)));
      detail.append(evidence);
    }
    return { inspector, active };
  }
  async function boundaryRecord(data, wire) {
    const proposal = String(data.snapshot.proposal[0]);
    const captured = await captureBoundaryResponse([proposal], data.boundary, true);
    return { ...captured, preparedWire: wire };
  }

  async function showBoundary(restore, data, wire, active, savedCase) {
    const id = String(data.snapshot.proposal[0]);
    const outcome = data.boundary.outcome.Ok;
    const step = outcome.scenarios[0]?.steps[0];
    let captured;
    if (savedCase || (outcome.pool[0] && outcome.final_verification[0]?.Ok && step?.comparison[0] && !step.issues.length)) {
      captured = await boundaryRecord(data, wire);
      if (savedCase && captured.id !== savedCase.id) throw new Error('The retained Boundary case does not match its certified result.');
      const existing = (await readCases()).find(row => row.key === 'case/' + captured.id);
      if (existing?.preparedWire && !savedCase) {
        const verified = await verifyStored(existing.preparedWire);
        if (!verified.boundary || verified.revision !== data.revision) {
          throw new Error('The existing Boundary case has a different certified revision.');
        }
        captured.preparedWire = existing.preparedWire;
      }
    }
    if (!active()) return;
    const inspector = mountBoundaryInspector(undefined, { local: true, onCapture: () => library.refresh() });
    const back = button('Back to proposals', () => {
      selection++;
      inspector.dispose();
      restore(() => saved.querySelector('[data-boundary-case="' + savedCase?.id + '"]'));
    });
    const evidence = el('details');
    evidence.append(el('summary', 'Certified preparation evidence'), el('p', 'Revision ' + data.revision),
      button('Download source evidence', () => downloadSources(data, captured?.preparedWire ?? wire)));
    replaceDetail(back, inspector.section, evidence);
    revealPendingReview();
    await inspector.openPrepared(id, data.boundary, captured, Boolean(savedCase));
    if (active()) {
      const heading = inspector.section.querySelector('h3') ?? inspector.section.querySelector('h2');
      heading.tabIndex = -1;
      heading.focus();
    }
  }

  async function showFirewall(restore, data, wire, active, savedCase) {
    let row = await firewallCaseRecord(data.firewall, 'Certified prepared Firewall evidence', wire);
    if (savedCase && row.id !== savedCase.id) throw new Error('The saved Firewall case differs from its certified result.');
    const existing = savedCase ?? (await readCases()).find(item => item.key === row.key);
    if (existing?.preparedWire && !savedCase) {
      const verified = await verifyStored(existing.preparedWire);
      if (!verified.firewall || verified.revision !== data.revision) throw new Error('The saved Firewall revision differs from this result.');
    }
    row = existing?.preparedWire ? existing : row;
    if (!active()) return;
    const review = el('section');
    const status = el('p');
    status.setAttribute('role', 'status');
    const back = button('Back to proposals', () => {
      selection++;
      restore(() => saved.querySelector('[data-firewall-case="' + savedCase?.id + '"]'));
    });
    const evidence = el('details');
    evidence.append(el('summary', 'Certified preparation evidence'), el('p', 'Revision ' + data.revision),
      button('Download source evidence', () => downloadSources(data, row.preparedWire)));
    await renderFirewallReview(review, status, data.firewall, row.provenance, row,
      { projection: data.firewallProjection, verifiedPrepared: true, active, onSaved: () => library.refresh() });
    if (!active()) return;
    replaceDetail(back, savedCase ? el('p', 'Saved certified Firewall evidence') : votingNote(data.votingObservation),
      review, status, evidence);
    overview.hidden = true;
    detail.hidden = false;
    const heading = review.querySelector('h2');
    heading.tabIndex = -1;
    heading.focus();
    updateVotingNotes();
  }
  async function showAdministration(restore, data, wire, active, savedCase) {
    const id = data.administration.record.caseSha256;
    if (savedCase && savedCase.key !== administrationKeys(id).case) {
      throw new Error('The saved Administration case differs from its certified result.');
    }
    if (!savedCase) {
      const existing = (await readCases()).find(row => row.key === administrationKeys(id).case);
      if (existing?.preparedWire) {
        const verified = await verifyStored(existing.preparedWire);
        if (!verified.administration || verified.revision !== data.revision) {
          throw new Error('The saved Administration revision differs from this result.');
        }
        wire = existing.preparedWire;
      }
    }
    if (!active()) return;
    const inspector = mountAdministration(undefined, { preparedOnly: true, savedCasesChanged: () => library.refresh() });
    const close = () => {
      inspector.stop();
      restore(() => saved.querySelector('[data-administration-case="' + id + '"]'));
    };
    const back = button('Back to proposals', () => {
      selection++;
      close();
    });
    const evidence = el('details');
    evidence.append(el('summary', 'Certified preparation evidence'), el('p', 'Revision ' + data.revision),
      button('Download source evidence', () => downloadSources(data, wire)));
    replaceDetail(back, inspector.section, evidence);
    revealPendingReview();
    try {
      await inspector.openPrepared(data.administration, wire);
    } catch (error) {
      if (active()) close();
      throw error;
    }
  }
  const library = mountReviewLibrary(async () => {
    throw new Error('Use a Review widget for interactive capture.');
  }, async () => {}, () => 'subnet', false, false, {
    openPreparedAdministration: async (row, trigger, isCurrent) => {
      const restore = overviewReturn(trigger);
      const ticket = ++selection;
      const active = () => ticket === selection && isCurrent();
      const data = await verifyStored(row.preparedWire);
      if (!data.administration) throw new Error('The saved certificate is for a different review family.');
      if (active()) await showAdministration(restore, data, row.preparedWire, active, row);
    },
    openPreparedFirewall: async (row, trigger, isCurrent) => {
      const restore = overviewReturn(trigger);
      const ticket = ++selection;
      const active = () => ticket === selection && isCurrent();
      const data = await verifyStored(row.preparedWire);
      if (!data.firewall) throw new Error('The saved certificate is for a different review family.');
      if (active()) await showFirewall(restore, data, row.preparedWire, active, row);
    },
    openPreparedBoundary: async (row, trigger, isCurrent) => {
      const restore = overviewReturn(trigger);
      const ticket = ++selection;
      const active = () => ticket === selection && isCurrent();
      const data = await verifyStored(row.preparedWire);
      if (!data.boundary) throw new Error('The saved certificate is for a different review family.');
      if (active()) await showBoundary(restore, data, row.preparedWire, active, row);
    },
    openSplit: (row, event) => {
      event.preventDefault();
      selection++;
      void showSplit(overviewReturn(event.currentTarget)).open(row);
    },
    openSubnetOperation: (row, event) => {
      event.preventDefault();
      const restore = overviewReturn(event.currentTarget);
      const ticket = ++selection;
      void (async () => {
        try {
          let data;
          if (row.preparedWire) {
            if (!(row.preparedWire instanceof Uint8Array) || row.preparedWire.length > 340_000) {
              throw new Error('The retained certified snapshot exceeds its size limit.');
            }
            const [reply] = IDL.decode([preparedRead], row.preparedWire);
            data = await readPreparedReply(reply, connection.trust, { historical: true });
            if (data.operation?.id !== row.proposal || data.operation.pin !== row.registry) {
              throw new Error('Saved evidence differs from its certified preparation.');
            }
          }
          if (ticket !== selection) return;
          const { inspector, active } = showOperation(restore, data, row.preparedWire);
          await inspector.open(row, active, data?.operation);
        } catch {
          if (ticket === selection) status.textContent = 'Saved subnet operation evidence could not be verified.';
        }
      })();
    },
    importPrepared: async file => {
      if (file.size > 340_000) throw new Error('The certified snapshot exceeds the size limit.');
      const wire = new Uint8Array(await file.arrayBuffer());
      const data = await verifyStored(wire);
      if (data.administration) return insertCaseRow(preparedAdministrationRecord(data.administration, wire));
      if (data.firewall) return insertCaseRow(await firewallCaseRecord(data.firewall, 'Certified prepared Firewall evidence', wire));
      if (data.boundary) return insertCaseRow(caseRecord(await boundaryRecord(data, wire), true));
      return data.operation ? insertCaseRow(await subnetOperationRecord(data.operation, { preparedWire: wire })) : retain(data, wire);
    },
    openPrepared: async (row, trigger, isCurrent) => {
      const restore = overviewReturn(trigger);
      const ticket = ++selection;
      const active = () => ticket === selection && isCurrent();
      try {
        const data = await verifyStored(row.wire);
        if (caseKey(data) !== row.key
            || String(data.snapshot.proposal[0]) !== row.proposal
            || String(data.review.report.manifest.registry_version) !== row.registry) {
          throw new Error('Saved evidence does not match this library entry.');
        }
        const maps = preparedMembershipMaps(data);
        const publication = await openPreparedPublication(data, row.wire, maps);
        if (active()) show(data, restore, row.wire, undefined, publication, maps);
      } catch {
        if (active()) throw new Error('Saved evidence could not be verified.');
      }
    },
  });
  library.section.querySelector('.capture-operations').hidden = true;
  saved.append(library.section);
  const legacy = localStorage.getItem(legacyKey);
  if (legacy) {
    try {
      if (legacy.length > 450_000) throw new Error('Saved evidence exceeds the retention limit.');
      const wire = Uint8Array.from(atob(legacy), character => character.charCodeAt(0));
      await retain(await verifyStored(wire), wire);
      localStorage.removeItem(legacyKey);
    } catch {
      const failure = el('p', 'The earlier browser copy could not be migrated to Saved reviews.');
      failure.setAttribute('role', 'status');
      saved.prepend(failure);
    }
  }
  await library.refresh();
  const refresh = button('Refresh proposal list', () => void loadCatalogue());
  refresh.setAttribute('aria-describedby', status.id);
  status.after(refresh);
  async function loadCatalogue() {
    const ticket = ++selection;
    const previousStatus = status.textContent;
    const loading = 'Checking the prepared proposal list…';
    refresh.setAttribute('aria-disabled', 'true');
    status.textContent = loading;
    try {
      const catalogue = await readPreparedCatalogue(await connection.catalogue(), connection.trust);
      if (ticket !== selection) return;
      const focus = resultFocus();
      status.textContent = catalogue.complete_discovery ? 'Governance scan complete in the selected public scope.'
        : 'Governance scan incomplete. Additional proposals may be missing.';
      if (catalogue.scanned_at_ns[0]) status.append(' Last scan ' + date(catalogue.scanned_at_ns[0]) + '.');
      const [service] = catalogue.service;
      if (service) status.append(service.enabled ? ' ' + service.state + '.' : ' Automatic preparation is paused.');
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
        card.append(el('h2', '#' + row.id + ' · ' + (row.title[0] || family)),
          el('p', decision + (observed ? ' · Observed ' + date(observed.received_at_ns) : '')),
          votingNote(observed), el('p', row.state));
        if (row.result_sha256[0]) {
          const [basis] = row.evidence_basis;
          if (basis) {
            const [pin] = basis.registry_version;
            const [revalidation] = basis.revalidation;
            const expired = BigInt(Date.now()) * 1_000_000n >= basis.refresh_after_ns;
            card.append(el('p', (pin === undefined ? 'Registry pin unavailable' : 'Registry ' + pin)
              + ' · Evidence prepared ' + date(basis.prepared_at_ns)
              + (revalidation ? ' · Registry pin confirmed ' + date(revalidation.checked_at_ns) : '')
              + (expired && observed?.decision_status === 1 ? ' · Evidence refresh due' : '')));
          }
          const feedback = el('p');
          feedback.id = 'prepared-result-status-' + row.id;
          feedback.setAttribute('role', 'status');
          const open = button('Open ' + family + ' proposal #' + row.id, async () => {
            const restore = overviewReturn(open);
            const active = ++selection;
            open.setAttribute('aria-disabled', 'true');
            feedback.textContent = 'Checking the prepared evidence…';
            try {
              const reply = await connection.result(row.id, row.result_sha256[0]);
              const data = await readPreparedReply(reply, connection.trust);
              if (active !== selection) return;
              if (data.snapshot.proposal[0] !== row.id || data.revision !== new Uint8Array(row.result_sha256[0]).toHex()) {
                throw new Error('Selected revision differs from the verified result.');
              }
              const wire = new Uint8Array(IDL.encode([preparedRead], [reply]));
              if (data.split) await showSplit(restore, data, wire).openPrepared(data.split);
              else if (data.operation) {
                const { inspector, active } = showOperation(restore, data, wire);
                await inspector.showPrepared(data.operation, active, wire);
              } else if (data.boundary) await showBoundary(restore, data, wire, () => active === selection);
              else if (data.firewall) await showFirewall(restore, data, wire, () => active === selection);
              else if (data.administration) await showAdministration(restore, data, wire, () => active === selection);
              else show(data, restore, wire, async () => {
                await retain(data, wire);
                await library.refresh();
              });
              feedback.textContent = '';
            } catch {
              if (active === selection) feedback.textContent = 'This result could not be opened. Refresh the proposal list and try again.';
            } finally {
              open.removeAttribute('aria-disabled');
              if (active !== selection) feedback.textContent = '';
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
        : catalogue.complete_discovery ? 'No proposals were found in the selected scope.'
          : 'No proposals were found in this partial scan.';
      results.replaceChildren(list.childElementCount ? list : el('p', empty));
      updateVotingNotes();
      if (focus) {
        const action = actions.get(focus.control.dataset.proposal);
        (action ?? refresh).focus({ preventScroll: true });
        if (action) restoreResultPosition(action, focus.top);
      }
    } catch {
      if (ticket === selection) status.textContent = 'The proposal list could not be verified.';
    } finally {
      refresh.removeAttribute('aria-disabled');
      if (ticket !== selection && status.textContent === loading) status.textContent = previousStatus;
    }
  }
  await loadCatalogue();
}
