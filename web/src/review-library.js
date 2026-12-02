import { templatePanel } from './publication-preparation.js';
import { action, el, saveFile, styled, time } from './view.js';
import { boundaryTechnical } from './boundary-report.js';
import { captureQueuedProposal, capturedDiscoveryBinding, checkCapturedDiscovery, continueQueuedProposal, observeQueuedBaseline, verifyCapturedAssignments } from './review-capture.js';
import { maxCaseBytes, proposalQueue, sha256, verifyCase } from './review-case.js';
import { caseRecord, deleteCaseRow, readCases, writeCaseRows } from './review-case-store.js';
import { assignmentStatus, diagnosisMarkdown, evidenceJSON, evidenceStatus } from './review-diagnosis.js';
import { publicationCoverage, technicalMarkdown } from './review-markdown.js';
import { markdownEditor, membershipPublication, publicationRevision, publicationVariant, reviewZip, savePreparedPackage } from './review-export.js';

const encoder = new TextEncoder();
const discoveryMarkdown = observation => {
  const checks = observation?.summary ?? { state: 'pending', findings: [] };
  return [publicationCoverage(checks), ...checks.findings.map(finding =>
    '- [Proposal #' + finding.proposal + '](https://dashboard.internetcomputer.org/proposal/' + finding.proposal + ') - '
    + (finding.publication ?? finding.text))];
};

function assignmentPrincipal(value) {
  return value?.toText?.() ?? value?.__principal__ ?? value;
}

function assignmentLabel(value) {
  if ('OtherSubnet' in value) return 'assigned to ' + assignmentPrincipal(value.OtherSubnet);
  return { TargetSubnet: 'assigned to the target subnet', ApiBoundary: 'registered API Boundary node',
    RegisteredUnassigned: 'registered and unassigned', Absent: 'absent', Incomplete: 'incomplete', Inconsistent: 'inconsistent' }[Object.keys(value)[0]];
}
function withDiscovery(snapshot, discovery) {
  if (!discovery) return { ...snapshot };
  return snapshot.reviewChecks
    ? { ...snapshot, reviewChecks: { ...snapshot.reviewChecks, interactions: discovery.summary } }
    : { ...snapshot, interactions: discovery.summary };
}

export function publicationSnapshot(report, assignment, discovery) {
  const snapshot = withDiscovery(report, discovery);
  if (assignmentStatus(assignment) === 'Complete' && snapshot.reviewChecks) {
    snapshot.reviewChecks = { ...snapshot.reviewChecks, instructions: snapshot.reviewChecks.instructions.map(item => !item.publication ? item : ({
      ...item, publication: { ...item.publication, concerns: item.publication.concerns.filter(text => text !== 'Incoming assignments outside the checked Registry records remain unverified.') },
    })) };
  }
  if (assignment) {
    const { coverage } = JSON.parse(assignment.details ?? '{}');
    const unresolved = assignmentStatus(assignment) !== 'Complete';
    const concerns = (coverage?.assignments ?? []).flatMap(([node, value]) =>
      'RegisteredUnassigned' in value ? [] : ['Incoming assignment concern for ' + assignmentPrincipal(node) + ': ' + assignmentLabel(value) + '.']);
    snapshot.publicationConcerns = [
      ...(unresolved ? ['Incoming assignment coverage is incomplete.'] : []), ...concerns,
    ];
  }
  return snapshot;
}

const caseKey = id => 'case/' + id;
const caseSubject = row => row.ids.map(id => '#' + id).join(' → ')
  + (row.ids.length > 1 ? ' · after #' + row.ids[(row.scope?.step ?? 1) - 1] : '');
const caseLabel = row => {
  const counts = row.beforeCount === undefined ? '' : ' · ' + row.beforeCount
    + (row.beforeCount === row.selectedCount ? '' : ' → ' + row.selectedCount) + ' roles';
  return caseSubject(row) + ' · Registry ' + row.registry + counts;
};
export function mountReviewLibrary(call, stopLive, activeDomain, fixture = false, legacyReplay = false, { openHistorical, returnToLive } = {}) {
  const form = el('input');
  form.placeholder = '145052, 145053';
  form.maxLength = 750;
  const domain = el('select', el('option', 'Subnet Membership'), el('option', 'API Boundary Membership'));
  const upload = Object.assign(el('input'), { type: 'file', accept: '.json,application/json' });
  const message = styled('p', 'status');
  message.setAttribute('role', 'status');
  const cases = el('ul');
  const jobs = el('ol');
  const partial = el('ul');
  const editor = styled('section', 'card active-saved-review');
  editor.hidden = true;
  const publicationPreferences = templatePanel();
  const selection = new Map();
  let queueWrites = Promise.resolve();
  let observedPackages = new Set();
  let jobsRecord, running = false, preparing = false, generation = 0, renderTicket = 0, selectedCase;

  function addRows(rows) {
    const next = queueWrites.then(() => mergeRows(rows));
    queueWrites = next.catch(() => {});
    return next;
  }

  async function mergeRows(rows) {
    if (running) throw new Error('Pause the active capture before adding proposals.');
    const current = new Map(((await readCases()).find(row => row.key === 'queue')?.jobs ?? [])
      .map(job => [job.domain + '/' + job.id, job]));
    for (const row of rows) {
      const key = row.domain + '/' + row.id;
      if (!current.has(key)) current.set(key, { ...row, state: 'Awaiting capture' });
    }
    if (current.size > 32) throw new Error('Clear pending entries before adding more than 32 proposals.');
    const risk = row => row.lifecycle === 'AdoptedPendingExecution' ? 0 : 1;
    await persist([...current.values()].sort((a, b) => risk(a) - risk(b)
      || (BigInt(a.deadline ?? '18446744073709551615') < BigInt(b.deadline ?? '18446744073709551615') ? -1
        : BigInt(a.deadline ?? '18446744073709551615') > BigInt(b.deadline ?? '18446744073709551615') ? 1 : 0)));
    message.textContent = 'Queue saved on this browser.';
  }
  const enqueue = action('Add to capture queue', async () => {
    if (running) return;
    await attempt(async () => {
      const name = domain.selectedIndex === 1 ? 'boundary' : 'subnet';
      const ids = proposalQueue(form.value);
      await addRows(ids.map(id => ({ id, domain: name })));
      form.value = '';
    });
  });
  const start = action('Capture or resume', () => void run());
  const pause = action('Pause after current request', () => { generation++; message.textContent = 'Pausing. Waiting for dispatched work to settle.'; });
  pause.disabled = true;
  const prepare = action('Prepare selected reviews', () => void prepareSelected());
  const stopPreparation = action('Pause package preparation', () => { renderTicket++; });
  stopPreparation.disabled = true;
  const clear = action('Clear queue', async () => {
    if (running) return;
    await attempt(async () => { await queueWrites; if (running) return; await deleteCaseRow('queue'); jobsRecord = undefined; renderJobs(); });
  });
  const bulk = action('Download completed reviews', () => void attempt(async () => {
    const stored = await readCases();
    const rows = stored.filter(row => row.key.startsWith('package/') && selection.get(row.id) !== false);
    if (!rows.length) throw new Error('Prepare at least one review package first.');
    const files = [], index = [];
    for (const row of rows) {
      const folder = 'proposal-' + row.ids.join('-') + '/' + row.id;
      files.push([folder + '/review.md', new Uint8Array(await row.markdown.arrayBuffer())],
        [folder + '/manifest.json', encoder.encode(row.manifest)]);
      if (row.map) files.push([folder + '/map.png', new Uint8Array(await row.map.arrayBuffer())]);
      if (row.discovery) files.push([folder + '/discovery.json', encoder.encode(row.discovery)]);
      if (row.evidence) files.push([folder + '/baseline.json', encoder.encode(row.evidence)]);
      if (row.assignment) files.push([folder + '/assignments.json', encoder.encode(row.assignment)]);
      if (row.technical) files.push([folder + '/technical-evidence.md', encoder.encode(row.technical)]);
      index.push({ folder, manifest: JSON.parse(row.manifest) });
    }
    const excluded = stored.filter(row => /^(?:case|diagnosis)\//.test(row.key) && !rows.some(pkg => pkg.id === row.id))
      .map(row => ({ proposalIds: row.ids, caseSha256: row.id,
        state: selection.get(row.id) === false ? 'Not selected' : 'Package pending' }));
    files.push(['batch-index.json', encoder.encode(JSON.stringify({ completed: index, excluded, queue: jobsRecord?.jobs ?? [] }, null, 2) + '\n')]);
    saveFile('completed-review-packages.zip', reviewZip(files), 'application/zip');
    message.textContent = 'Bulk package sent to the browser’s download mechanism.';
  }));
  const saved = styled('details', 'card saved-reviews', el('summary', 'Saved reviews'),
    el('label', 'Import historical review case', upload), cases, styled('div', 'actions', prepare, stopPreparation, bulk), publicationPreferences.panel);
  const capture = styled('details', 'card capture-operations', el('summary', 'Capture queue'),
    el('p', 'Capture proposals before execution. Adoption or execution can occur before the voting deadline.'),
    el('label', 'Proposal IDs from Activity', form), el('label', 'Review domain', domain),
    styled('div', 'actions', enqueue, start, pause, clear), jobs, partial);
  const section = styled('div', 'review-library', editor, saved, capture, message);
  saved.addEventListener('toggle', () => { if (saved.open) void attempt(refresh); });
  capture.addEventListener('toggle', () => {
    if (capture.open) {
      domain.selectedIndex = activeDomain() === 'boundary' ? 1 : 0;
      void attempt(refresh);
    }
  });
  upload.addEventListener('change', () => void attempt(async () => {
    const file = upload.files[0];
    upload.value = '';
    if (!file) return;
    if (file.size > maxCaseBytes * 2 + 1024) throw new Error('Review case file is too large.');
    const captured = await verifyCase(JSON.parse(await file.text()));
    const existing = (await readCases()).some(row => row.key === caseKey(captured.id));
    if (!existing) await writeCaseRows(caseRecord(captured, true));
    await refresh();
    message.textContent = 'Historical case imported. Imported evidence has not been verified live.';
  }));

  async function attempt(run) {
    try { await run(); }
    catch (error) { message.textContent = error.message; }
  }

  function renderJobs(packages = observedPackages) {
    jobs.replaceChildren(...(jobsRecord?.jobs ?? []).map(job => el('li',
      '#' + job.id + ' · ' + (job.domain === 'boundary' ? 'API Boundary' : 'Subnet') + ' · '
      + job.state,
      el('small', ' · Baseline: ' + (job.baseline ? 'retained' : job.partial ? 'partial' : job.caseId ? 'retained in saved case' : 'unavailable')
        + ' · Assignment: ' + (job.assignmentState ?? (job.assignmentsComplete ? 'Complete (retained)' : 'pending or unavailable'))
        + ' · Discovery: ' + (job.discoveryState ?? 'pending') + ' · Package: ' + (packages.has(job.caseId) ? 'saved' : 'not prepared')),
      job.registry ? el('small', ' Original Registry ' + job.registry) : null,
      job.lifecycle ? el('small', ' · Observed ' + (job.lifecycle === 'AdoptedPendingExecution' ? 'adopted, awaiting execution' : 'open')
        + (job.deadline ? ' · Voting deadline ' + time(BigInt(job.deadline) * 1_000_000_000n) : '')) : null,
      !running && !job.caseId && (job.baseline || job.partial || job.attempted) ? action('Start new live capture', () => void attempt(async () => {
        await persist(jobsRecord.jobs.map(row => row === job
          ? { id: row.id, domain: row.domain, subnet: row.subnet, state: 'Awaiting new live capture', restart: true } : row));
        message.textContent = 'A new live capture will obtain a new baseline if the proposal is still eligible.';
      })) : null)));
  }

  async function persist(items, captured, extra) {
    const queue = { key: 'queue', jobs: items, bytes: encoder.encode(JSON.stringify(items)).length };
    await writeCaseRows(queue, ...(captured ? [caseRecord(captured)] : []), ...(extra ? [extra] : []));
    jobsRecord = queue;
    renderJobs();
    if (captured || extra?.key.startsWith('diagnosis/')) await refresh();
  }

  async function refresh() {
    const rows = await readCases();
    jobsRecord = rows.find(row => row.key === 'queue');
    const packages = new Map(rows.filter(row => row.key.startsWith('package/')).map(row => [row.id, row]));
    observedPackages = new Set(packages.keys());
    renderJobs();
    const stored = rows.filter(row => /^(?:case|diagnosis)\//.test(row.key));
    const byKey = new Map(rows.map(row => [row.key, row]));
    partial.replaceChildren(...rows.filter(row => row.key.startsWith('before/')).map(row => el('li',
      '#' + row.value.proposalIds.join(' + #') + ' · Registry ' + row.value.registry + ' · ' + (stored.some(item => item.registry === row.value.registry && item.ids.includes(row.value.proposalIds[0]))
        ? 'Retained preview' : 'Retained before-state only'),
      styled('div', 'actions',
        action('Export before-state', () => saveFile('review-before-' + row.value.proposalIds.join('-') + '.json',
          JSON.stringify(row.value, null, 2), 'application/json')),
        action('Delete before-state', () => void attempt(async () => {
          if (!globalThis.confirm('Delete this local before-state?')) return;
          await deleteCaseRow(row.key);
          await refresh();
        }))))));
    partial.append(...rows.filter(row => row.key.startsWith('boundary-before/')).map(row => el('li',
      caseLabel(row) + ' · Original roster checkpoint. This is not a verified comparison.',
      action('Export Boundary checkpoint', () => saveFile('boundary-checkpoint-' + row.ids.join('-') + '.json',
        row.evidence, 'application/json')))));
    cases.replaceChildren(...stored.map(row => {
      const prepared = packages.has(row.id);
      const selected = Object.assign(el('input'), { type: 'checkbox', checked: selection.get(row.id) !== false });
      selected.addEventListener('change', () => selection.set(row.id, selected.checked));
      const stages = evidenceStatus(row, byKey.get('assignments/' + row.id), byKey.get('discovery/' + row.id));
      const versions = rows.filter(item => item.key.startsWith('package-version/' + row.id + '/'));
      return el('li', el('label', selected, row.scope?.pool ? ' ' + caseLabel(row) + ' · ' + stages.comparison
        : ' #' + row.ids.join(' + #') + ' · ' + stages.baseline + ' · ' + stages.comparison),
        el('p', 'Assignment: ' + stages.assignments + ' · Discovery: ' + stages.discovery + ' · Package: ' + (prepared ? 'saved' : 'not prepared')),
        styled('div', 'actions',
          action('Open historical review', () => void attempt(() => row.evidence ? openDiagnosis(row) : open(row))),
          action('Export case', () => saveFile('review-case-' + row.id + '.json', row.evidence ?? JSON.stringify({ id: row.id, body: row.body }), 'application/json')),
          prepared ? action('Download prepared package', () => saveFile('review-' + row.ids.join('-') + '.zip', packages.get(row.id).zip, 'application/zip')) : null,
          action('Delete local case', () => void attempt(async () => {
            if (!globalThis.confirm('Delete this local case? Export a portable copy first if you need to keep it.')) return;
            await deleteCaseRow(row.key);
            if (selectedCase === row.id) leaveHistorical();
            await refresh();
          })),
          prepared && packages.get(row.id).forum ? action('Download forum Markdown', () =>
            saveFile('proposal-' + row.ids.join('-') + '-forum.md', packages.get(row.id).forum, 'text/markdown')) : null,
          versions.length ? el('details', el('summary', 'Earlier prepared versions (' + versions.length + ')'),
            versions.map((version, index) => el('div',
              action('Download earlier version ' + (index + 1), () => saveFile('review-version-' + (index + 1) + '.zip', version.zip, 'application/zip')),
              action('Delete earlier version ' + (index + 1), () => void attempt(async () => {
                if (!globalThis.confirm('Delete this local package version?')) return;
                await deleteCaseRow(version.key);
                await refresh();
              }))))) : null,
          prepared ? action('Delete local package', () => void attempt(async () => {
            if (!globalThis.confirm('Delete this local review package?')) return;
            await deleteCaseRow(packages.get(row.id).key);
            await refresh();
          })) : null));
    }));
  }

  let openTicket = 0, activeTicket;
  function dismiss() {
    openTicket++;
    selectedCase = activeTicket = undefined;
    editor.hidden = true;
    editor.replaceChildren();
  }
  function leaveHistorical() {
    dismiss();
    returnToLive?.();
    if (!returnToLive) {
      saved.open = true;
      saved.querySelector('summary').focus();
    }
  }
  function showHistorical(row, ticket, snapshot, heading, ...children) {
    activeTicket = ticket;
    selectedCase = row.id;
    const map = openHistorical?.(snapshot, row.id);
    const title = el('h3', heading);
    title.tabIndex = -1;
    editor.replaceChildren(title, el('p', 'Registry ' + row.registry + (snapshot ? ' · Comparison ready' : ' · Retained diagnosis')),
      action('Return to live review', leaveHistorical), ...children.filter(Boolean), ...(map ? [map] : []));
    editor.hidden = false;
    saved.open = capture.open = false;
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'nearest' });
  }

  async function openDiagnosis(row) {
    const ticket = ++openTicket;
    if (await sha256(encoder.encode(row.evidence)) !== row.id) throw new Error('The retained baseline digest does not match.');
    const rows = await readCases();
    if (ticket !== openTicket) return;
    const isCurrent = () => ticket === activeTicket;
    const assignment = rows.find(item => item.key === 'assignments/' + row.id);
    const discovery = rows.find(item => item.key === 'discovery/' + row.id);
    const conclusion = Object.assign(el('textarea'), {
      value: rows.find(item => item.key === 'draft/' + row.id)?.draft.conclusion ?? '', maxLength: 16000,
    });
    const text = Object.assign(el('textarea'), { readOnly: true, rows: 14 });
    const markdown = () => diagnosisMarkdown(row, assignment, discoveryMarkdown(discovery), conclusion.value);
    text.value = markdown();
    conclusion.addEventListener('input', () => { text.value = markdown(); });
    conclusion.addEventListener('change', () => void attempt(() => writeCaseRows({
      key: 'draft/' + row.id, draft: { conclusion: conclusion.value }, bytes: encoder.encode(conclusion.value).length,
    })));
    showHistorical(row, ticket, undefined, 'Retained review - #' + row.ids[0], el('p', row.state),
      el('p', 'Original observation: ' + row.observed),
      el('ul', row.findings.map(finding => el('li', finding))),
      el('p', assignment?.summary ?? 'Incoming assignment coverage is unavailable.'),
      el('p', discoveryMarkdown(discovery)[0]),
      el('label', 'Reviewer conclusion', conclusion), el('label', 'Review Markdown', text),
      styled('div', 'actions',
        action('Copy Markdown', () => void attempt(() => isCurrent() && navigator.clipboard.writeText(markdown()))),
        action('Download review package', () => void attempt(async () => {
          const pkg = await diagnosisPackage(row, markdown(), assignment, discovery);
          if (!isCurrent()) return;
          await savePreparedPackage(pkg);
          if (!isCurrent()) return;
          saveFile('review-' + row.ids[0] + '.zip', pkg.zip, 'application/zip');
          await refresh();
        }))));
  }

  async function diagnosisPackage(row, markdown, assignment, discovery) {
    const body = encoder.encode(markdown);
    const files = [['review.md', body], ['baseline.json', encoder.encode(row.evidence)]];
    if (assignment) files.push(['assignments.json', encoder.encode(assignment.details)]);
    if (discovery) files.push(['discovery.json', encoder.encode(discovery.details)]);
    const manifest = JSON.stringify({
      schema: 'ic-widgets-membership-diagnosis-package/1', publicationRevision: 'membership-diagnosis/1', proposalIds: row.ids, registryVersion: row.registry,
      scope: row.scope, observed: row.observed, caseSha256: row.id, checks: evidenceStatus(row, assignment, discovery),
      files: Object.fromEntries(await Promise.all(files.map(async ([name, content]) => [name, await sha256(content)]))),
    }, null, 2) + '\n';
    const zip = reviewZip([...files, ['manifest.json', encoder.encode(manifest)]]);
    return { key: 'package/' + row.id, id: row.id, ids: row.ids, zip, markdown: new Blob([body]), manifest,
      assignment: assignment?.details, discovery: discovery?.details, evidence: row.evidence,
      bytes: zip.size + body.length + encoder.encode(manifest + row.evidence + (assignment?.details ?? '') + (discovery?.details ?? '')).length };
  }

  async function open(row) {
    const ticket = ++openTicket;
    const captured = await verifyCase(row);
    const stored = await readCases();
    const discovery = stored.find(item => item.key === 'discovery/' + captured.id);
    const assignment = stored.find(item => item.key === 'assignments/' + captured.id);
    const snapshot = publicationSnapshot(captured.data.report, assignment, discovery);
    if (ticket !== openTicket) return;
    const isCurrent = () => ticket === activeTicket;
    const draft = stored.find(item => item.key === 'draft/' + captured.id)?.draft ?? {};
    const initialState = captured.data.initial.map(item => '#' + item.id + ' ' + ({ 1: 'Open', 3: 'Adopted' }[item.lifecycle])
      + ' at ' + time(BigInt(item.observedNs))).join(', ');
    const lifecycle = captured.data.final.map(item => '#' + item.id + ' ' + ({ 1: 'Open', 3: 'Adopted' }[item.lifecycle])
      + ' at ' + time(BigInt(item.observedNs))).join(', ');
    let lifecycleObservation;
    const status = el('p', 'Current lifecycle has not been checked.');
    const check = action('Check current lifecycle', async () => {
      check.disabled = true;
      try {
        const reply = await call(isCurrent, client =>
          client.subnet_activity_cached(snapshot.scope.ids.map(BigInt), []));
        const observed = reply?.Ok?.outcome?.Ok?.proposals ?? [];
        if (!isCurrent()) return;
        if (!snapshot.scope.ids.every(id => observed.some(item => String(item.id) === id))) throw new Error('Lifecycle evidence unavailable.');
        lifecycleObservation = 'Current observation: ' + snapshot.scope.ids.map(id => {
          const proposal = observed.find(item => String(item.id) === id);
          return '#' + id + ' ' + (proposal ? Object.keys(proposal.lifecycle)[0] + ' at ' + time(proposal.observed_at) : 'unavailable');
        }).join(', ');
        status.textContent = lifecycleObservation;
      } catch {
        status.textContent = lifecycleObservation ? lifecycleObservation + ' - Latest refresh failed.' : 'Current lifecycle observation unavailable.';
      }
      finally { check.disabled = false; }
    });
    const saveDraft = () => {
      const fields = { ...draft };
      const bytes = encoder.encode(JSON.stringify(fields)).length;
      if (bytes > 48 * 1024) { message.textContent = 'Draft is too large to save.'; return; }
      if (Object.values(fields).some(value => value)) void attempt(() => writeCaseRows({ key: 'draft/' + captured.id, draft: fields, bytes }));
      else void attempt(() => deleteCaseRow('draft/' + captured.id));
    };
    const prefix = row.imported ? 'Imported historical case' : 'Historical capture';
    const template = stored.find(row => row.key === 'publication')?.value.template;
    const technical = snapshot.scope.pool ? boundaryTechnical : technicalMarkdown;
    showHistorical(row, ticket, snapshot, prefix + ' · ' + caseSubject(row),
      el('p', 'Original lifecycle: ' + lifecycle),
      el('p', 'Initial observation: ' + initialState), status, check,
      assignment ? el('p', assignment.summary) : null,
      publicationPreferences.editor(captured, async () => (await readCases()).find(item => item.key === 'package/' + captured.id)),
      markdownEditor(snapshot, draft, isCurrent, saveDraft, {
        captured, assignmentEvidence: assignment?.details, discoveryEvidence: discovery?.details, template: template ?? null,
        preparedMap: stored.find(item => item.key === 'package/' + captured.id)?.map,
        technical: (snapshot, draft) => technical(snapshot, draft) + (assignment ? '\n\nIncoming assignments at the original pin\n\n```json\n' + assignment.details + '\n```\n' : ''), packageSaved: refresh,
      }));
  }

  async function prepareSelected() {
    if (preparing || running) return;
    preparing = true;
    const ticket = ++renderTicket;
    prepare.disabled = true;
    stopPreparation.disabled = false;
    const failed = [];
    let created = 0;
    try {
      const rows = await readCases();
      const template = rows.find(row => row.key === 'publication')?.value.template;
      const byKey = new Map(rows.map(row => [row.key, row]));
      for (const row of rows.filter(row => /^(?:case|diagnosis)\//.test(row.key) && selection.get(row.id) !== false)) {
        if (ticket !== renderTicket || !section.isConnected) break;
        try {
          const draft = byKey.get('draft/' + row.id)?.draft ?? {};
          const assignment = byKey.get('assignments/' + row.id);
          const discovery = byKey.get('discovery/' + row.id);
          const captured = row.evidence ? undefined : await verifyCase(row);
          const snapshot = captured && publicationSnapshot(captured.data.report, assignment, discovery);
          const markdown = captured ? membershipPublication(snapshot, draft, template)
            : diagnosisMarkdown(row, assignment, discoveryMarkdown(discovery), draft.conclusion);
          const previous = byKey.get('package/' + row.id);
          if (previous && (!captured || JSON.parse(previous.manifest).publicationRevision === publicationRevision(snapshot.scope))
              && await previous.markdown.text() === markdown
              && previous.assignment === assignment?.details && previous.discovery === discovery?.details
              && (!captured || (previous.forum ?? markdown) === publicationVariant(markdown, template?.mapPlaceholder))) continue;
          message.textContent = 'Preparing #' + row.ids.join(' + #');
          const pkg = captured ? await prepareReviewPackage(captured, markdown, template?.mapPlaceholder, undefined, assignment?.details, discovery?.details,
              row.scope?.pool ? boundaryTechnical(withDiscovery(captured.data.report, discovery), draft) : undefined)
            : await diagnosisPackage(row, markdown, assignment, discovery);
          await savePreparedPackage(pkg);
          created++;
        } catch (error) {
          failed.push('#' + row.ids.join(' + #') + ': ' + error.message);
        }
      }
      await refresh();
      message.textContent = created + ' packages saved locally.' + (ticket === renderTicket ? '' : ' Preparation paused.')
        + (failed.length ? ' Failed, retry available: ' + failed.join(' · ') : '');
    } catch (error) { message.textContent = error.message; }
    finally { preparing = false; prepare.disabled = false; stopPreparation.disabled = true; }
  }

  async function run() {
    if (running || preparing || !jobsRecord?.jobs.length) return;
    running = true;
    await queueWrites;
    const ticket = ++generation;
    const active = () => ticket === generation && section.isConnected;
    pause.disabled = false;
    start.disabled = enqueue.disabled = clear.disabled = prepare.disabled = true;
    const entries = (jobsRecord?.jobs ?? []).slice();
    const bindings = new Map();
    const update = async (index, changes, capture, extra) => {
      entries[index] = { ...entries[index], ...changes };
      await persist(entries, capture, extra);
    };
    const resourceLimit = error => /cycle|allowance|budget|another on-demand request|storage/i.test(error.message);
    let halted = false;
    try {
      await stopLive();
      const existing = await readCases();
      // Prioritize all essential pre-execution observations before expensive enrichment.
      for (let index = 0; index < entries.length && active(); index++) {
        const job = entries[index];
        if (job.caseId || job.baseline || job.terminal) continue;
        if (!legacyReplay && !job.restart && (job.attempted || existing.some(row => row.key.startsWith('before/' + job.id + '/')))) {
          await update(index, { partial: true, state: 'Partial observation. Start a new live capture explicitly if still eligible.' });
          continue;
        }
        if (job.partial && !job.restart) continue;
        try {
          await update(index, { state: 'Capturing', attempted: true, restart: false });
          if (legacyReplay) {
            const captured = await captureQueuedProposal(job.domain, job.id, call, active, async (text, value) => {
              message.textContent = text;
              if (value) await update(index, { state: 'Partial observation', partial: true }, undefined,
                { key: 'before/' + job.id + '/' + value.previewRevision, value, bytes: encoder.encode(JSON.stringify(value)).length });
            }, fixture);
            await update(index, { caseId: captured.id, state: 'Comparison verified · package pending' }, captured);
          } else if (job.domain === 'boundary') {
            const { capture } = await continueQueuedProposal(job, call, active, fixture);
            await update(index, { caseId: capture.id, state: 'Comparison verified · package pending' }, capture);
          } else {
            const baseline = await observeQueuedBaseline(job, call, active);
            await update(index, { ...baseline, partial: false, state: 'Verified pre-execution baseline' });
          }
        } catch (error) {
          await update(index, { terminal: /terminal proposal/.test(error.message),
            state: active() ? 'Blocked · ' + error.message : 'Paused' });
          if (resourceLimit(error)) { halted = true; break; }
        }
      }
      for (let index = 0; index < entries.length && active() && !halted; index++) {
        const job = entries[index];
        if (!job.baseline || job.caseId) continue;
        try {
          await update(index, { state: 'Enriching the original verified baseline' });
          const { capture, scope, diagnosis, discovery } = await continueQueuedProposal(job, call, active, fixture);
          bindings.set(job.id, discovery);
          await update(index, { caseId: capture?.id ?? diagnosis.id, scope,
            state: diagnosis?.state ?? 'Comparison verified' }, capture, diagnosis);
        } catch (error) {
          await update(index, { state: 'Verified baseline retained · ' + error.message });
          if (resourceLimit(error)) { halted = true; break; }
        }
      }
      for (let index = 0; index < entries.length && active() && !halted; index++) {
        const job = entries[index];
        if (!job.baseline || !job.caseId || !job.scope || job.assignmentsComplete) continue;
        try {
          const result = await verifyCapturedAssignments(job, call, active);
          const coverage = result.coverage;
          const complete = coverage.checked === coverage.listed && coverage.assignments.every(([, value]) =>
            !('Incomplete' in value) && !('Inconsistent' in value));
          const counts = coverage.assignments.length ? coverage.checked + '/' + coverage.listed + ' listed subnets checked.' : 'No incoming nodes.';
          const findings = coverage.assignments.filter(([, value]) => !('RegisteredUnassigned' in value))
            .map(([node, value]) => node.toText() + ' ' + assignmentLabel(value) + '.');
          const summary = 'Incoming assignments at Registry ' + job.registry + ': ' + counts + (findings.length ? ' ' + findings.join(' ') : '');
          const state = complete ? 'Complete' : 'Incomplete or inconsistent';
          const details = evidenceJSON({ caseSha256: job.caseId, registry: job.registry, scope: job.scope, state, ...result });
          await update(index, { assignmentState: state, assignmentsComplete: complete }, undefined,
            { key: 'assignments/' + job.caseId, state, summary, details, bytes: encoder.encode(summary + details).length });

        } catch (error) {
          await update(index, { assignmentState: (job.assignmentState ? job.assignmentState + ' (earlier observation retained)' : 'Unavailable') + ': ' + error.message });
          if (resourceLimit(error)) { halted = true; break; }
        }
      }
      for (let index = 0; index < entries.length && active() && !halted; index++) {
        const job = entries[index];
        if (!job.caseId || !job.baseline || job.discoveryState === 'complete') continue;
        try {
          const binding = bindings.get(job.id) ?? await capturedDiscoveryBinding(job, call, active);
          let summary = await checkCapturedDiscovery(binding, call, active);
          if (!active()) break;
          const previous = existing.find(row => row.key === 'discovery/' + job.caseId)?.summary;
          if (summary.state === 'failed' && previous && ['complete', 'incomplete', 'stale'].includes(previous.state)) {
            summary = { ...previous, state: 'stale', overview: 'Discovery refresh failed. Earlier observation retained.',
              observations: [...previous.observations, summary.overview] };
          }
          const details = evidenceJSON({ caseSha256: job.caseId, registry: job.registry, scope: job.scope,
            proposals: binding.proposals.map(({ id, function: fn, payload_hash }) => ({ id, function: fn, payloadSha256: payload_hash })), summary });
          await update(index, { discoveryState: summary.state }, undefined,
            { key: 'discovery/' + job.caseId, summary, details, bytes: encoder.encode(details + evidenceJSON(summary)).length });
        } catch (error) {
          await update(index, { discoveryState: 'Unavailable: ' + error.message });
          if (resourceLimit(error)) break;
        }
      }
      message.textContent = active() ? 'Capture pass finished. Retained baselines stay at their original pins.' : 'Capture paused. Saved cases are available.';
    } catch (error) { message.textContent = error.message; }
    finally {
      running = false;
      pause.disabled = true; start.disabled = enqueue.disabled = clear.disabled = prepare.disabled = false;
      await attempt(refresh);
    }
  }
  return { section, refresh: () => attempt(refresh), dismiss, pause: () => { generation++; },
    addObserved: rows => attempt(async () => { capture.open = true; await addRows(rows); }) };
}
