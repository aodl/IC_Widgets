import { IDL } from '@icp-sdk/core/candid';
import { committee } from '../prototypes/proposal-overview/committee.js';
import { connectPrepared, preparedRead, readPreparedReply } from './prepared-spike-client.mjs';
import { reviewZip } from './src/review-export.js';
import { saveFile } from './src/view.js';
import { insertCaseRow, readCases } from './src/review-case-store.js';
import { mountReviewLibrary } from './src/review-library.js';
import { mountSplitInspector } from './src/split-inspector.js';
import { openPreparedPublication } from './prepared-spike-publication.mjs';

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

function downloadSources(data, wire) {
  const { review, sourceReplies, receipts, sources, revision, reviewer, version } = data;
  const files = [['certified-snapshot.didbin', wire]];
  const manifest = {
    schema: 'ic-widgets-prepared-source-evidence/1', reviewer, revision, analysisVersion: version,
    registry: data.split?.data.pin ?? String(review.report.manifest.registry_version),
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
    });
  }
  files.push(['manifest.json', new TextEncoder().encode(JSON.stringify(manifest, null, 2))]);
  const family = data.split ? 'split' : 'membership';
  saveFile(family + '-' + data.snapshot.proposal[0] + '-source-evidence.zip',
    reviewZip(files), 'application/zip');
}

function show(data, trigger, wire, save, publication) {
  const { snapshot, review, sources, version, receipts, revision } = data;
  const [proposal] = review.report.manifest.proposals;
  const title = review.proposal_text[0]?.[0]?.title[0] || 'Membership change';
  const heading = el('h1', '#' + proposal.id + ' · ' + title);
  const note = save ? voteLabel(snapshot.observed[0]) : 'Saved evidence · Historical snapshot';
  const back = button('Back to proposals', () => {
    detail.hidden = true;
    detail.replaceChildren();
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
  const legacyKey = 'prepared-membership-fixture/' + config.canisterId;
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
    if (!data.review) throw new Error('Saved evidence has no analysis.');
    return data;
  }
  function showSplit(trigger, data, wire) {
    const back = () => {
      inspector.stop();
      detail.hidden = true;
      detail.replaceChildren();
      overview.hidden = false;
      trigger?.focus();
    };
    const inspector = mountSplitInspector(undefined, { onSaved: () => library.refresh() });
    detail.replaceChildren(button('Back to proposals', back), inspector.section);
    if (data) {
      const evidence = el('details');
      evidence.append(el('summary', 'Certified preparation evidence'), el('p', 'Revision ' + data.revision),
        button('Download source evidence', () => downloadSources(data, wire)));
      detail.append(el('p', voteLabel(data.snapshot.observed[0])), evidence);
    }
    overview.hidden = true;
    detail.hidden = false;
    return inspector;
  }
  const library = mountReviewLibrary(async () => {
    throw new Error('Use a Review widget for interactive capture.');
  }, async () => {}, () => 'subnet', false, false, {
    openSplit: (row, event) => {
      event.preventDefault();
      void showSplit(event.currentTarget).open(row);
    },
    importPrepared: async file => {
      if (file.size > 340_000) throw new Error('The certified snapshot exceeds the size limit.');
      const wire = new Uint8Array(await file.arrayBuffer());
      return retain(await verifyStored(wire), wire);
    },
    openPrepared: async (row, trigger, isCurrent) => {
      try {
        const data = await verifyStored(row.wire);
        if (caseKey(data) !== row.key
            || String(data.snapshot.proposal[0]) !== row.proposal
            || String(data.review.report.manifest.registry_version) !== row.registry) {
          throw new Error('Saved evidence does not match this library entry.');
        }
        const publication = await openPreparedPublication(data, row.wire);
        if (isCurrent()) show(data, trigger, row.wire, undefined, publication);
      } catch {
        if (isCurrent()) throw new Error('Saved evidence could not be verified.');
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
  const reply = await connection.read();
  const data = await readPreparedReply(reply, connection.trust);
  status.textContent = data.snapshot.complete_discovery ? data.snapshot.state : 'Governance scan incomplete. ' + data.snapshot.state;
  if (!data.review && !data.split) return;
  const proposal = data.snapshot.proposal[0];
  const wire = new Uint8Array(IDL.encode([preparedRead], [reply]));
  const open = data.split
    ? button('Open Split proposal #' + proposal, () => void showSplit(open, data, wire).openPrepared(data.split))
    : button('Open Membership proposal #' + proposal, () => show(data, open, wire, async () => {
      await retain(data, wire);
      await library.refresh();
    }));
  results.replaceChildren(el('p', voteLabel(data.snapshot.observed[0])), open);
}

start().catch(() => { status.textContent = 'Prepared results could not be verified.'; });
