import recorded from './firewall-recorded-145100.json';
import { activityWindow } from './review-checks.js';
import { connect, liveError, result } from './client.js';
import { analyzeFirewall, firewallFunctions } from './firewall-analysis.js';
import { evidenceLimit, firewallInput, inspectFirewall, lifecycle } from './firewall-evidence.js';
import { sha256 } from './review-case.js';
import { deleteCaseRow, readCases, writeCaseRows } from './review-case-store.js';
import { reviewZip } from './review-export.js';
import { proposalInput, proposalInputProfile } from './view-inputs.js';
import { acceptNexusHost } from './widget-frame.js';
import { action, branch, el, option, saveFile, styled, table, time } from './view.js';

const prefix = 'firewall/';
const encoder = new TextEncoder();
const app = document.querySelector('main');
const status = styled('p', 'status');
status.setAttribute('role', 'status');
const selector = Object.assign(el('input'), { type: 'text', inputMode: 'numeric', maxLength: 20, autocomplete: 'off' });
const observedList = el('ul');
const savedList = el('ul');
const review = el('section');
const inputFile = Object.assign(el('input'), { type: 'file', accept: 'application/json,.json' });
let connection, running = false, discovered;
const client = () => connection ??= connect().catch(error => { connection = undefined; throw error; });
const task = run => {
  if (running) return;
  running = true;
  Promise.resolve().then(run).catch(error => { status.textContent = error.message; }).finally(() => { running = false; });
};

function callReport(reply) {
  const response = result(reply);
  if (response.outcome.Err !== undefined) throw new Error(liveError(response.outcome.Err));
  return response;
}

function description(row) {
  return [
    row.ipv4_prefixes.join(', ') || 'None', row.ipv6_prefixes.join(', ') || 'None', row.ports.join(', ') || 'None',
    ['Unspecified', 'Allow', 'Deny', 'Reject'][row.action],
    row.direction === undefined ? 'Omitted (included inbound)' : ['Unspecified (included inbound)', 'Inbound', 'Outbound'][row.direction],
    row.user === undefined ? 'Omitted' : JSON.stringify(row.user), row.comment,
  ];
}
const headers = ['Position', 'IPv4 prefixes', 'IPv6 prefixes', 'Ports', 'Action', 'Direction', 'Local user', 'Comment'];
const details = (title, ...content) => el('details', el('summary', title), ...content);
const unchanged = (old, newRule) => JSON.stringify(description(old)) === JSON.stringify(description(newRule));
const limitations = 'This review covers the selected Registry scope. At the inspected revision the Registry rules compile as TCP, with omitted or unspecified direction included inbound. The ReplicaNodes scope also includes relevant unassigned and CloudEngine roles. Other scopes, generated rules, user qualifiers, templates, defaults, software versions and catch-up can change effective access. Prefix and port overlap alone does not decide reachability, ownership, authentication or operational need.';
const markdownField = text => String(text).replace(/[–—]/g, '-').replace(/[\\`*_\[\]<>#|]/g, '\\$&').replace(/[\r\n]+/g, ' ');

async function rowFor(input, provenance) {
  const body = JSON.stringify(input);
  const id = await sha256(encoder.encode(body));
  return { key: prefix + id, id, body, bytes: encoder.encode(body).length, proposal: input.id, registry: input.registry, provenance };
}

async function stored() {
  const rows = (await readCases()).filter(row => row.key.startsWith(prefix));
  savedList.replaceChildren(...rows.map(row => el('li', '#' + row.proposal + (row.registry ? ' - Registry ' + row.registry : ''),
    el('span', ' (' + row.provenance + ') '),
    action('Open saved review', () => task(() => openStored(row))),
    ' ', action('Delete local case', () => task(async () => {
      if (!globalThis.confirm('Delete this local firewall review case?')) return;
      await deleteCaseRow(row.key);
      await stored();
    })))));
}

async function openStored(row) {
  if (await sha256(encoder.encode(row.body)) !== row.id) throw new Error('The saved firewall evidence digest has changed.');
  await show(JSON.parse(row.body), row.provenance, row);
}

async function acquire(id) {
  selector.value = id;
  status.textContent = 'Capturing individual Governance and pinned Registry evidence for #' + id + '.';
  const response = callReport(await (await client()).capture_firewall_review(BigInt(id)));
  const input = firewallInput(response);
  const row = await rowFor(input, LOCAL_REPLICA ? 'Disposable fixture observation' : 'Retained reviewer observation');
  await writeCaseRows(row);
  await show(input, row.provenance, row);
  await stored();
  status.textContent = 'Retained evidence for #' + id + ' on this browser.';
}

async function discover() {
  status.textContent = 'Checking supported Governance activity.';
  const scanned = callReport(await (await client()).subnet_activity_cached([], []));
  const { proposals, coverage, complete } = scanned.outcome.Ok;
  const [from, to] = activityWindow(scanned);
  const candidates = proposals.filter(row => firewallFunctions.has(option(row.function))
    && ['Open', 'AdoptedPendingExecution'].includes(branch(row.lifecycle)));
  discovered = { from: time(from), to: time(to), complete, candidates, coverage };
  observedList.replaceChildren(...candidates.map(row => el('li',
    action('#' + row.id + ' - ' + (option(row.title) ?? firewallFunctions.get(option(row.function)) + ' firewall rules'),
      () => task(() => acquire(String(row.id)))),
    ' - ' + (branch(row.lifecycle) === 'Open' ? 'Open' : 'Adopted, awaiting execution'))));
  status.textContent = (candidates.length ? candidates.length + ' observed firewall proposals.' : 'No supported firewall proposals observed.')
    + ' ' + (complete ? 'Shared discovery completed within supported evidence.' : 'Shared discovery was incomplete.')
    + ' Observed ' + discovered.from + ' to ' + discovered.to + '.';
}

async function dependencyCheck(selected, statusNode) {
  if (!discovered) await discover();
  const observed = discovered;
  const others = observed.candidates.filter(row => String(row.id) !== selected.input.id);
  const findings = [];
  let failed = 0, sameScope = 0;
  for (const row of others.slice(0, 3)) {
    try {
      const next = firewallInput(callReport(await (await client()).capture_firewall_review(row.id)));
      const inspected = await inspectFirewall(next);
      if (!inspected.instruction) { failed++; continue; }
      if (inspected.instruction.registryKey !== selected.findings.instruction.registryKey) continue;
      sameScope++;
      if (!inspected.comparison) { failed++; continue; }
      if (next.registry !== selected.input.registry || inspected.comparison.baselineHash !== selected.findings.comparison.baselineHash) {
        findings.push('Proposal #' + row.id + ' changes the same scope. Its baseline differs; index and hash dependencies remain unverified.');
        continue;
      }
      const order = async (first, second) => {
        if (!first.comparison.matched) return 'the first expected hash differs';
        try {
          const following = await analyzeFirewall(second.instruction, { entries: first.comparison.after.map(row => row.rule) });
          return following.matched ? 'both expected hashes match' : 'the second expected hash differs';
        } catch (error) { return error.message; }
      };
      findings.push('Proposal #' + row.id + ' changes the same scope. Other first: ' + await order(inspected, selected.findings)
        + '. Selected first: ' + await order(selected.findings, inspected) + '. A later replacement can conceal a prior change in the result hash.');
    } catch { failed++; }
  }
  const incomplete = !observed.complete || others.length > 3 || failed > 0;
  selected.discovery = {
    observed: observed.to, inspected: Math.min(others.length, 3), sameScope, failed, incomplete, findings,
    summary: (incomplete ? 'Same-scope discovery was incomplete.' : 'Same-scope discovery completed within supported evidence.')
      + ' Checked ' + Math.min(others.length, 3) + ' candidates, observed ' + observed.to + '.',
  };
  const draft = selected.draft;
  const details = { ...selected.discovery, draft,
    previous: selected.previousDiscovery && { summary: selected.previousDiscovery.summary,
      observed: selected.previousDiscovery.observed, findings: selected.previousDiscovery.findings },
  };
  selected.previousDiscovery = details;
  await writeCaseRows({ key: 'firewall-notes/' + selected.row.id, value: details, bytes: encoder.encode(JSON.stringify(details)).length });
  statusNode.replaceChildren(el('p', selected.discovery.summary), el('ul', findings.map(text => el('li', text))));
  selected.refreshMarkdown();
}

async function show(input, provenance, row) {
  const findings = await inspectFirewall(input);
  const { initial, final, instruction, comparison, registry, limitation } = findings;
  row ??= await rowFor(input, provenance);
  const notes = (await readCases()).find(item => item.key === 'firewall-notes/' + row.id)?.value;
  const state = { input, findings, row, discovery: notes, previousDiscovery: notes, draft: notes?.draft ?? '' };
  const observationTimes = input.receipts.filter(row => row.method === 'get_proposal_info').map(row => time(BigInt(row.observedNs)));
  const sourceLabel = provenance + '. Initial lifecycle ' + (lifecycle[initial.state] ?? initial.state)
    + (observationTimes[0] ? ' at ' + observationTimes[0] : '') + (final ? '. Final lifecycle '
      + (lifecycle[final.state] ?? final.state) + ' at ' + observationTimes.at(-1) : '') + '.';
  const basis = instruction ? instruction.operation + ' firewall rules - ' + instruction.registryKey : 'Firewall instruction unavailable';
  const statusLine = limitation ?? ((comparison.matched ? 'Expected result hash matches.' : 'Expected result hash differs.')
    + ' ' + registry.entries.length + ' to ' + comparison.after.length + ' ordered rules at Registry ' + input.registry + '.');
  const ranked = comparison?.permissions.slice().sort((a, b) => (a.comparison === 'New scoped allowance' ? -1 : 0)
    - (b.comparison === 'New scoped allowance' ? -1 : 0)) ?? [];
  const permissionText = row => row.comparison + ': ' + row.address + ' / TCP ' + row.port
    + (row.overlappingIndices.length ? ' (overlap at positions ' + row.overlappingIndices.join(', ') + ')' : '')
    + (row.conflictingIndices.length ? ' (contains deny or reject overlap)' : '') + '.';
  const markdown = () => [
    '# Firewall review - Proposal [' + input.id + '](https://dashboard.internetcomputer.org/proposal/' + input.id + ')',
    markdownField(basis), markdownField(sourceLabel), markdownField(statusLine),
    ...ranked.slice(0, 24).map(row => '- ' + markdownField(permissionText(row))),
    ranked.length > 24 ? 'The full scoped comparison is in the evidence package.' : '',
    markdownField(state.discovery?.summary ?? 'Same-scope discovery has not been run.'),
    ...(state.discovery?.findings ?? []).map(finding => '- ' + markdownField(finding)),
    limitations, '## Reviewer judgement', state.draft.trim() || 'No judgement recorded.',
  ].filter(Boolean).join('\n\n') + '\n';
  const draft = Object.assign(el('textarea'), { value: state.draft, rows: 5, maxLength: 16000 });
  const report = Object.assign(el('textarea'), { value: markdown(), readOnly: true, rows: 14 });
  const sourceText = details('Review Markdown', report);
  const copy = action('Copy Markdown', () => task(async () => {
    try {
      await navigator.clipboard.writeText(report.value);
      status.textContent = 'Review Markdown copied.';
    } catch {
      const wasOpen = sourceText.open;
      sourceText.open = true;
      report.focus();
      report.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch { /* Keep the selected text available. */ }
      if (copied) {
        sourceText.open = wasOpen;
        copy.focus({ preventScroll: true });
        status.textContent = 'Review Markdown copied.';
      } else status.textContent = 'Copy the selected review Markdown from the field.';
    }
  }));
  state.refreshMarkdown = () => { report.value = markdown(); };
  draft.addEventListener('input', () => { state.draft = draft.value; state.refreshMarkdown(); });
  draft.addEventListener('change', () => task(async () => {
    const value = { ...state.previousDiscovery, draft: state.draft };
    await writeCaseRows({ key: 'firewall-notes/' + row.id, value, bytes: encoder.encode(JSON.stringify(value)).length });
  }));
  const discoverStatus = el('div', el('p', notes?.summary ?? 'Same-scope discovery has not been run.'),
    el('ul', (notes?.findings ?? []).map(text => el('li', text))));
  const exportZip = async () => {
    const files = [['review.md', encoder.encode(markdown())], ['case.json', encoder.encode(JSON.stringify({ id: row.id, body: row.body }))]];
    if (state.discovery?.summary) files.push(['discovery.json', encoder.encode(JSON.stringify(state.previousDiscovery))]);
    const manifest = { schema: 'ic-widgets-firewall-package/1', caseSha256: row.id, proposalId: input.id, registryVersion: input.registry,
      scope: input.key, analysis: input.analysis, provenance, baselineSha256: comparison?.baselineHash, expectedSha256: instruction?.expectedHash,
      resultSha256: comparison?.resultHash, matched: comparison?.matched, limitation,
      files: Object.fromEntries(await Promise.all(files.map(async ([name, bytes]) => [name, await sha256(bytes)]))) };
    saveFile('firewall-review-' + input.id + '.zip', reviewZip([...files, ['manifest.json', encoder.encode(JSON.stringify(manifest, null, 2))]]), 'application/zip');
    status.textContent = 'Evidence package handed to the browser download mechanism.';
  };
  const replaced = new Map(comparison?.after.filter(item => item.beforeIndex !== undefined).map((item) => [item.beforeIndex, item]) ?? []);
  const changes = comparison && [
    ...registry.entries.flatMap((old, index) => {
      const next = replaced.get(index);
      return next && unchanged(old, next.rule) ? [] : [['Before ' + index, ...description(old)]];
    }),
    ...comparison.after.flatMap(({ rule, beforeIndex, instructionIndex }, index) => instructionIndex !== undefined
      && (beforeIndex === undefined || !unchanged(registry.entries[beforeIndex], rule)) ? [['After ' + index, ...description(rule)]] : []),
  ];
  review.replaceChildren(
    el('h2', 'Proposal #' + input.id), el('p', basis), el('p', sourceLabel), el('p', el('strong', statusLine)),
    ranked.length ? el('ul', ranked.slice(0, 24).map(row => el('li', permissionText(row)))) : null,
    el('p', limitations),
    details('Operational interpretation', el('p', 'The proposer’s service and ownership descriptions are attributed. Approval depends on operational need, credentials and the effective deployed configuration.')),

    details('Attributed proposer rationale', el('p', initial.description ?? 'Unavailable')),
    comparison && details('Indexed rule changes and complete ordered result',
      el('p', 'Requested zero-based positions: ' + instruction.positions.join(', ')),
      table(headers, changes), el('h3', 'Before'), table(headers, registry.entries.map((row, index) => [index, ...description(row)])),
      el('h3', 'Result'), table(headers, comparison.after.map(({ rule }, index) => [index, ...description(rule)]))),
    details('Exact source evidence', el('p', 'Registry pin ' + (input.registry ?? 'unavailable') + ', last record mutation ' + (input.recordVersion ?? 'unavailable') + '.'),
      comparison && el('p', 'Baseline SHA-256 ' + comparison.baselineHash + '. Result SHA-256 ' + comparison.resultHash + '.'),
      instruction && el('p', 'Expected SHA-256 ' + instruction.expectedHash + '.'),
      el('pre', JSON.stringify(input.receipts, null, 2)),
      details('Raw wire bytes in hexadecimal', ...[['Initial Governance Candid', input.initial], ['Final Governance Candid', input.final],
        ['Pinned Registry protobuf', input.record]].filter(([, bytes]) => bytes).map(([label, bytes]) =>
        el('label', label, Object.assign(el('textarea'), { readOnly: true, rows: 4, value: bytes })) ))),
    el('h3', 'Same-scope discovery'), discoverStatus,
    comparison && action('Check up to three other observed firewall proposals', () => task(() => dependencyCheck(state, discoverStatus))),
    el('label', 'Reviewer judgement', draft),
    sourceText,
    styled('div', 'actions', copy, action('Download evidence ZIP', () => task(exportZip)),
    action('Export portable case', () => saveFile('firewall-case-' + input.id + '.json', JSON.stringify({ id: row.id, body: row.body }), 'application/json'))));
}

// Nexus omits allow-forms. Capture is a read-only button action in both contexts.
const captureSelected = () => task(() => acquire(proposalInput(selector.value, '').value[0]));
const selectorControls = styled('div', 'actions', el('label', 'Proposal ID', selector),
  action('Capture proposal', captureSelected));
selector.addEventListener('keydown', event => {
  if (event.key === 'Enter') { event.preventDefault(); captureSelected(); }
});
inputFile.addEventListener('change', () => task(async () => {
  const file = inputFile.files[0];
  inputFile.value = '';
  if (!file || file.size > evidenceLimit * 2) throw new Error('Provide a bounded firewall case JSON.');
  const encoded = JSON.parse(await file.text());
  if (typeof encoded.body !== 'string' || await sha256(encoder.encode(encoded.body)) !== encoded.id) throw new Error('The imported case digest does not match.');
  const input = JSON.parse(encoded.body);
  await inspectFirewall(input);
  const existing = (await readCases()).find(item => item.key === prefix + encoded.id);
  const row = existing ?? await rowFor(input, 'Imported case - source authenticity unverified');
  if (!existing) await writeCaseRows(row);
  await openStored(row);
  await stored();
}));

const selectedProposal = new URLSearchParams(location.search).get('proposal');
if (selectedProposal && /^[1-9][0-9]{0,19}$/.test(selectedProposal)) selector.value = selectedProposal;
app.append(el('h1', 'Firewall Review'), selectorControls, styled('div', 'actions',
  action('Discover firewall proposals', () => task(discover)),
  action('Open recorded #145100', () => task(async () => {
    const row = await rowFor(recorded, 'Recorded signed observations');
    await writeCaseRows(row);
    await openStored(row);
    await stored();
  }))), status, observedList, details('Saved firewall reviews', savedList, el('label', 'Import portable case JSON', inputFile),
    el('p', 'Use the JSON from Export portable case.')), review);
task(stored);

let boundId;
if (window.parent !== window) acceptNexusHost(EMBED_WIDGET.host, values => {
  const input = values.proposals;
  if (input?.kind !== 'ready' || input.profile?.id !== proposalInputProfile.id
    || input.profile.major !== proposalInputProfile.major
    || !Array.isArray(input.value) || input.value.length !== 1 || typeof input.value[0] !== 'string') {
    if (selector.value === boundId) selector.value = '';
    boundId = undefined;
    return;
  }
  try {
    const id = proposalInput(input.value[0], '').value[0];
    if (id === input.value[0] && id !== boundId) selector.value = boundId = id;
  } catch {
    if (selector.value === boundId) selector.value = '';
    boundId = undefined;
  }
});
