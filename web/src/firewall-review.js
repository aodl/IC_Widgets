import { inspectFirewall, lifecycle } from './firewall-evidence.js';
import { publicationChoices, publicationOptions, publicationReview } from './publication-preparation.js';
import { pendingVote, summaryPrompt } from './review-drafts.js';
import { sha256 } from './review-case.js';
import { insertCaseRow, readCases, writeCaseRowsIf } from './review-case-store.js';
import { reviewZip } from './review-export.js';
import { reviewDecision } from './review-markdown.js';
import { action, el, saveFile, styled, table, time } from './view.js';

const prefix = 'firewall/';
const encoder = new TextEncoder();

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

export async function firewallCaseRecord(input, provenance, preparedWire) {
  const body = JSON.stringify(input);
  const id = await sha256(encoder.encode(body));
  return { key: prefix + id, id, body, bytes: encoder.encode(body).length + (preparedWire?.length ?? 0),
    ...(preparedWire && { preparedWire }), proposal: input.id, registry: input.registry, provenance };
}
export async function renderFirewallReview(review, status, input, provenance, row,
  { task, dependencyCheck, projection, verifiedPrepared = false, active = () => true, onSaved } = {}) {
  const findings = await inspectFirewall(input, projection);
  const { initial, final, instruction, comparison, registry, limitation } = findings;
  row ??= await firewallCaseRecord(input, provenance);
  const rows = await readCases();
  if (!active()) return;
  const certified = verifiedPrepared && row.preparedWire;
  const run = task ?? (operation => void Promise.resolve().then(operation).catch(error => {
    if (active()) status.textContent = error.message;
  }));
  const draftKey = 'firewall-notes/' + row.id;
  const notes = rows.find(item => item.key === draftKey)?.value;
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
  const publication = { ...notes?.publication };
  const template = rows.find(item => item.key === 'publication')?.value?.template;
  const vote = certified && Object.assign(el('input'), { value: publication.vote ?? pendingVote, maxLength: 80 });
  const choices = certified && publicationChoices(publication, changed);
  const markdown = (decision, style = {}) => [
    '# ' + (style.heading ? markdownField(style.heading) : 'Firewall review') + ' - Proposal [' + input.id + '](https://dashboard.internetcomputer.org/proposal/' + input.id + ')',
    style.attribution && markdownField(style.attribution),
    ...(style.links ?? []).map(({ label, url }) => '[' + markdownField(label) + '](' + url + ')'),
    ...(decision ? reviewDecision(decision) : []),
    markdownField(basis), markdownField(sourceLabel), markdownField(statusLine),
    ...ranked.slice(0, 24).map(row => '- ' + markdownField(permissionText(row))),
    ranked.length > 24 ? 'The full scoped comparison is in the evidence package.' : '',
    markdownField(state.discovery?.summary ?? 'Same-scope discovery has not been run.'),
    ...(state.discovery?.findings ?? []).map(finding => '- ' + markdownField(finding)),
    limitations, !decision && '## Reviewer judgement', !decision && (state.draft.trim() || 'No judgement recorded.'), style.footer,
  ].filter(Boolean).join('\n\n') + '\n';
  const draft = Object.assign(el('textarea'), { value: state.draft, rows: 5, maxLength: 16000,
    ...(certified && { placeholder: summaryPrompt }) });
  const report = Object.assign(el('textarea'), { readOnly: true, rows: 14 });
  report.setAttribute('aria-label', 'Generated Firewall Markdown');
  const sourceText = details('Review Markdown', report);
  const copy = action('Copy Markdown', () => run(async () => {
    if (!active() || !report.value) return;
    try {
      await navigator.clipboard.writeText(report.value);
      if (active()) status.textContent = 'Review Markdown copied.';
    } catch {
      if (!active()) return;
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
  state.refreshMarkdown = () => {
    try {
      if (!certified) { report.value = markdown(); return; }
      const options = publicationOptions(publication, template);
      choices.show(options);
      report.value = publicationReview((_, decision, style) => markdown(decision, style), input,
        { vote: vote.value, summary: state.draft }, options.template);
    } catch (error) {
      report.value = '';
      status.textContent = error.message;
    }
  };
  state.refreshMarkdown();
  async function persistDraft() {
    const value = { ...state.previousDiscovery, draft: state.draft, ...(certified && { publication: { ...publication } }) };
    await writeCaseRowsIf(active, { key: draftKey, value, bytes: encoder.encode(JSON.stringify(value)).length });
  }
  function changed() {
    if (!active()) return;
    publication.vote = vote.value;
    state.refreshMarkdown();
    void persistDraft().catch(error => { if (active()) status.textContent = error.message; });
  }
  draft.addEventListener('input', () => {
    state.draft = draft.value;
    if (certified) changed();
    else state.refreshMarkdown();
  });
  if (certified) vote.addEventListener('input', changed);
  else draft.addEventListener('change', () => run(persistDraft));
  const discoverStatus = el('div', el('p', notes?.summary ?? 'Same-scope discovery has not been run.'),
    el('ul', (notes?.findings ?? []).map(text => el('li', text))));
  const packagePrefix = 'firewall-package/' + row.id + '/';
  const revisions = el('div');
  function showRevisions(stored) {
    revisions.replaceChildren(...stored.filter(item => item.key.startsWith(packagePrefix)).sort((a, b) => b.preparedAt - a.preparedAt)
      .map(item => action('Download prepared Firewall ZIP ' + item.revision.slice(0, 12), () => {
        if (active()) saveFile('firewall-review-' + input.id + '-' + item.revision.slice(0, 12) + '.zip', item.zip, 'application/zip');
      })));
  }
  if (certified) showRevisions(rows);
  const exportZip = async () => {
    if (!active() || !report.value) return;
    const files = [['review.md', encoder.encode(report.value)], ['case.json', encoder.encode(JSON.stringify({ id: row.id, body: row.body }))]];
    if (certified) files.push(['certified-snapshot.didbin', certified]);
    if (state.discovery?.summary) files.push(['discovery.json', encoder.encode(JSON.stringify(state.previousDiscovery))]);
    const manifest = { schema: 'ic-widgets-firewall-package/1', caseSha256: row.id, proposalId: input.id, registryVersion: input.registry,
      scope: input.key, analysis: input.analysis, provenance, baselineSha256: comparison?.baselineHash, expectedSha256: instruction?.expectedHash,
      resultSha256: comparison?.resultHash, matched: comparison?.matched, limitation,
      files: Object.fromEntries(await Promise.all(files.map(async ([name, bytes]) => [name, await sha256(bytes)]))) };
    const manifestBytes = encoder.encode(JSON.stringify(manifest, null, 2));
    const zip = reviewZip([...files, ['manifest.json', manifestBytes]]);
    if (!active()) return;
    if (certified) {
      const revision = await sha256(manifestBytes);
      await insertCaseRow(row, active);
      await insertCaseRow({ key: packagePrefix + revision, caseKey: row.key, proposal: input.id, registry: input.registry,
        revision, zip, bytes: zip.size, preparedAt: Date.now() }, active);
      if (!active()) return;
      showRevisions(await readCases());
      await onSaved?.();
    }
    if (!active()) return;
    saveFile('firewall-review-' + input.id + '.zip', zip, 'application/zip');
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
    comparison && dependencyCheck && action('Check up to three other observed firewall proposals', () => run(() => dependencyCheck(state, discoverStatus))),
    certified && el('label', 'Vote', vote), el('label', certified ? 'Reviewer summary' : 'Reviewer judgement', draft),
    ...(choices?.fields ?? []),
    sourceText,
    styled('div', 'actions', copy, action('Download evidence ZIP', event => {
      const button = event.currentTarget;
      if (button.disabled) return;
      run(async () => {
        button.disabled = true;
        try { await exportZip(); } finally { button.disabled = false; }
      });
    }), certified && !rows.some(item => item.key === row.key) && action('Retain Firewall evidence', () => run(async () => {
      await insertCaseRow(row, active);
      if (active()) { await onSaved?.(); status.textContent = 'Firewall evidence saved in this browser.'; }
    })),
    certified && revisions,
    action('Export portable case', () => saveFile('firewall-case-' + input.id + '.json', JSON.stringify({ id: row.id, body: row.body }), 'application/json'))));
}
