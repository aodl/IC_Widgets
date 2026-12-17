import recorded from './firewall-recorded-145100.json';
import { activityWindow } from './review-checks.js';
import { connect, liveError, result } from './client.js';
import { analyzeFirewall, firewallFunctions } from './firewall-analysis.js';
import { evidenceLimit, firewallInput, inspectFirewall } from './firewall-evidence.js';
import { firewallCaseRecord as rowFor, renderFirewallReview } from './firewall-review.js';
import { sha256 } from './review-case.js';
import { deleteCaseRow, readCases, writeCaseRows } from './review-case-store.js';
import { proposalInput, proposalInputProfile } from './view-inputs.js';
import { acceptNexusHost } from './widget-frame.js';
import { action, branch, el, option, styled, time } from './view.js';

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

const details = (title, ...content) => el('details', el('summary', title), ...content);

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
    ...(selected.previousDiscovery?.publication && { publication: selected.previousDiscovery.publication }),
    previous: selected.previousDiscovery && { summary: selected.previousDiscovery.summary,
      observed: selected.previousDiscovery.observed, findings: selected.previousDiscovery.findings },
  };
  selected.previousDiscovery = details;
  await writeCaseRows({ key: 'firewall-notes/' + selected.row.id, value: details, bytes: encoder.encode(JSON.stringify(details)).length });
  statusNode.replaceChildren(el('p', selected.discovery.summary), el('ul', findings.map(text => el('li', text))));
  selected.refreshMarkdown();
}

function show(input, provenance, row) {
  return renderFirewallReview(review, status, input, row?.preparedWire ? 'Retained Firewall evidence' : provenance, row,
    { task, dependencyCheck });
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
