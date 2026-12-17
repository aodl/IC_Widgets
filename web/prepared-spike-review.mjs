import { IDL } from '@icp-sdk/core/candid';
import { mountPreparedMembership, preparedMembershipMaps } from './src/prepared-membership-profile.js';
import { preparedRead, readPreparedReply, routingDiscoveryReceipt } from './prepared-spike-client.mjs';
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
import { overview, detail, saved, status, button, date, el, votingNote, updateVotingNotes, overviewReturn,
  replaceDetail, revealPendingReview, onDetailDisposed } from './prepared-spike-view.mjs';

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
  const coverage = el('p', 'Registry ' + review.report.manifest.registry_version
    + ' · Checked ' + review.listed_subnets + ' of '
    + (review.total_listed_subnets[0] ?? 'an unknown number of') + ' listed subnets.');
  replaceDetail(back, heading, note, coverage, membership.section);
  onDetailDisposed(membership.dispose);
  const further = el('details');
  further.append(el('summary', 'Investigate beyond this evidence'),
    el('p', 'The prepared result is limited to the records checked at this pin. In Nexus, open Workspace, choose Activity review and use the Membership inspector. Enter proposal #' + proposal.id + ' to request a separate inspection. Compare its Registry pin before carrying findings across.'));
  detail.append(further);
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

export async function mountPreparedReviews(connection, selection, placeholder) {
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
    const owner = selection.current;
    const active = () => owner === selection.current && !detail.hidden;
    const back = () => {
      selection.current++;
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
      selection.current++;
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
      selection.current++;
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
      selection.current++;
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
      const ticket = ++selection.current;
      const active = () => ticket === selection.current && isCurrent();
      const data = await verifyStored(row.preparedWire);
      if (!data.administration) throw new Error('The saved certificate is for a different review family.');
      if (active()) await showAdministration(restore, data, row.preparedWire, active, row);
    },
    openPreparedFirewall: async (row, trigger, isCurrent) => {
      const restore = overviewReturn(trigger);
      const ticket = ++selection.current;
      const active = () => ticket === selection.current && isCurrent();
      const data = await verifyStored(row.preparedWire);
      if (!data.firewall) throw new Error('The saved certificate is for a different review family.');
      if (active()) await showFirewall(restore, data, row.preparedWire, active, row);
    },
    openPreparedBoundary: async (row, trigger, isCurrent) => {
      const restore = overviewReturn(trigger);
      const ticket = ++selection.current;
      const active = () => ticket === selection.current && isCurrent();
      const data = await verifyStored(row.preparedWire);
      if (!data.boundary) throw new Error('The saved certificate is for a different review family.');
      if (active()) await showBoundary(restore, data, row.preparedWire, active, row);
    },
    openSplit: (row, event) => {
      event.preventDefault();
      selection.current++;
      void showSplit(overviewReturn(event.currentTarget)).open(row);
    },
    openSubnetOperation: (row, event) => {
      event.preventDefault();
      const restore = overviewReturn(event.currentTarget);
      const ticket = ++selection.current;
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
          if (ticket !== selection.current) return;
          const { inspector, active } = showOperation(restore, data, row.preparedWire);
          await inspector.open(row, active, data?.operation);
        } catch {
          if (ticket === selection.current) status.textContent = 'Saved subnet operation evidence could not be verified.';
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
      const ticket = ++selection.current;
      const active = () => ticket === selection.current && isCurrent();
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
  const disclosure = library.section.querySelector('.saved-reviews');
  disclosure.open = placeholder.open;
  const restoreFocus = placeholder.contains(document.activeElement);
  placeholder.replaceWith(library.section);
  if (restoreFocus) disclosure.querySelector('summary').focus({ preventScroll: true });
  return async (reply, row, active, restore) => {
    const data = await readPreparedReply(reply, connection.trust);
    if (active !== selection.current) return;
    if (data.snapshot.proposal[0] !== row.id || data.revision !== new Uint8Array(row.result_sha256[0]).toHex()) {
      throw new Error('Selected revision differs from the verified result.');
    }
    const wire = new Uint8Array(IDL.encode([preparedRead], [reply]));
    if (data.split) await showSplit(restore, data, wire).openPrepared(data.split);
    else if (data.operation) {
      const { inspector, active } = showOperation(restore, data, wire);
      await inspector.showPrepared(data.operation, active, wire);
    } else if (data.boundary) await showBoundary(restore, data, wire, () => active === selection.current);
    else if (data.firewall) await showFirewall(restore, data, wire, () => active === selection.current);
    else if (data.administration) await showAdministration(restore, data, wire, () => active === selection.current);
    else show(data, restore, wire, async () => {
      await retain(data, wire);
      await library.refresh();
    });
  };
}
