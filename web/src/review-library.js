import { publicationReview, templatePanel } from './publication-preparation.js';
import { action, el, saveFile, styled, time } from './view.js';
import { boundaryPublication, boundaryTechnical } from './boundary-report.js';
import { captureQueuedProposal, continueQueuedProposal, observeQueuedBaseline, verifyCapturedAssignments } from './review-capture.js';
import { maxCaseBytes, proposalQueue, verifyCase } from './review-case.js';
import { caseRecord, deleteCaseRow, readCases, writeCaseRows } from './review-case-store.js';
import { reviewMarkdown, technicalMarkdown } from './review-markdown.js';
import { markdownEditor, prepareReviewPackage, publicationVariant, reviewZip } from './review-export.js';

const encoder = new TextEncoder();
const caseKey = id => 'case/' + id;
export function mountReviewLibrary(call, stopLive, activeDomain, fixture = false, legacyReplay = false) {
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
  const editor = el('div');
  const publicationPreferences = templatePanel();
  const selection = new Map();
  let jobsRecord, running = false, preparing = false, generation = 0, renderTicket = 0, selectedCase;

  async function addRows(rows) {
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
    await attempt(async () => { await deleteCaseRow('queue'); jobsRecord = undefined; renderJobs(); });
  });
  const bulk = action('Download completed reviews', () => void attempt(async () => {
    const stored = await readCases();
    const rows = stored.filter(row => row.key.startsWith('package/') && selection.get(row.id) !== false);
    if (!rows.length) throw new Error('Prepare at least one review package first.');
    const files = [], index = [];
    for (const row of rows) {
      const folder = 'proposal-' + row.ids.join('-') + '/' + row.id;
      files.push([folder + '/review.md', new Uint8Array(await row.markdown.arrayBuffer())],
        [folder + '/map.png', new Uint8Array(await row.map.arrayBuffer())],
        [folder + '/manifest.json', encoder.encode(row.manifest)]);
      if (row.assignment) files.push([folder + '/assignments.json', encoder.encode(row.assignment)]);
      index.push({ folder, manifest: JSON.parse(row.manifest) });
    }
    const excluded = stored.filter(row => row.key.startsWith('case/') && !rows.some(pkg => pkg.id === row.id))
      .map(row => ({ proposalIds: row.ids, caseSha256: row.id,
        state: selection.get(row.id) === false ? 'Not selected' : 'Package pending' }));
    files.push(['batch-index.json', encoder.encode(JSON.stringify({ completed: index, excluded, queue: jobsRecord?.jobs ?? [] }, null, 2) + '\n')]);
    saveFile('completed-review-packages.zip', reviewZip(files), 'application/zip');
    message.textContent = 'Bulk package sent to the browser’s download mechanism.';
  }));
  const section = styled('details', 'card review-library', el('summary', 'Capture queue and saved reviews'),
    el('p', 'Capture proposals before execution. The queue runs here while this widget is open. Adoption or execution can occur before the voting deadline.'),
    el('label', 'Proposal IDs from Activity', form), el('label', 'Review domain', domain),
    styled('div', 'actions', enqueue, start, pause, clear, prepare, stopPreparation, bulk), jobs, message,
    el('label', 'Import historical review case', upload), cases, partial, editor, publicationPreferences.panel);
  section.addEventListener('toggle', () => {
    if (section.open) {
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

  function renderJobs(packages = new Set()) {
    jobs.replaceChildren(...(jobsRecord?.jobs ?? []).map(job => el('li',
      '#' + job.id + ' · ' + (job.domain === 'boundary' ? 'API Boundary' : 'Subnet') + ' · '
      + (packages.has(job.caseId) ? 'Package complete' : job.state),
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
  }

  async function refresh() {
    const rows = await readCases();
    jobsRecord = rows.find(row => row.key === 'queue');
    const packages = new Map(rows.filter(row => row.key.startsWith('package/')).map(row => [row.id, row]));
    renderJobs(new Set(packages.keys()));
    const stored = rows.filter(row => row.key.startsWith('case/'));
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
    cases.replaceChildren(...stored.map(row => {
      const prepared = packages.has(row.id);
      const selected = Object.assign(el('input'), { type: 'checkbox', checked: selection.get(row.id) !== false });
      selected.addEventListener('change', () => selection.set(row.id, selected.checked));
      return el('li', el('label', selected, ' #' + row.ids.join(' + #') + ' · Registry ' + row.registry + ' · ' + (prepared ? 'Package complete' : 'Comparison retained')),
        styled('div', 'actions',
          action('Open historical review', () => void attempt(() => open(row))),
          action('Export case', () => saveFile('review-case-' + row.id + '.json', JSON.stringify({ id: row.id, body: row.body }), 'application/json')),
          prepared ? action('Download prepared package', () => saveFile('review-' + row.ids.join('-') + '.zip', packages.get(row.id).zip, 'application/zip')) : null,
          action('Delete local case', () => void attempt(async () => {
            if (!globalThis.confirm('Delete this local case? Export a portable copy first if you need to keep it.')) return;
            await deleteCaseRow(row.key);
            if (selectedCase === row.id) { selectedCase = undefined; editor.replaceChildren(); }
            await refresh();
          })),
          prepared && packages.get(row.id).forum ? action('Download forum Markdown', () =>
            saveFile('proposal-' + row.ids.join('-') + '-forum.md', packages.get(row.id).forum, 'text/markdown')) : null,
          prepared ? action('Delete local package', () => void attempt(async () => {
            if (!globalThis.confirm('Delete this local review package?')) return;
            await deleteCaseRow(packages.get(row.id).key);
            await refresh();
          })) : null));
    }));
  }

  async function open(row) {
    const captured = await verifyCase(row);
    const snapshot = captured.data.report;
    selectedCase = captured.id;
    const draft = (await readCases()).find(item => item.key === 'draft/' + captured.id)?.draft ?? {};
    const initialState = captured.data.initial.map(item => '#' + item.id + ' ' + ({ 1: 'Open', 3: 'Adopted' }[item.lifecycle])
      + ' at ' + time(BigInt(item.observedNs))).join(', ');
    const lifecycle = captured.data.final.map(item => '#' + item.id + ' ' + ({ 1: 'Open', 3: 'Adopted' }[item.lifecycle])
      + ' at ' + time(BigInt(item.observedNs))).join(', ');
    const status = el('p', 'Current lifecycle has not been checked.');
    const check = action('Check current lifecycle', async () => {
      check.disabled = true;
      try {
        const reply = await call(() => selectedCase === captured.id, client =>
          client.subnet_activity_cached(snapshot.scope.ids.map(BigInt), []));
        const observed = reply?.Ok?.outcome?.Ok?.proposals ?? [];
        status.textContent = 'Current observation: ' + snapshot.scope.ids.map(id => {
          const proposal = observed.find(item => String(item.id) === id);
          return '#' + id + ' ' + (proposal ? Object.keys(proposal.lifecycle)[0] + ' at ' + time(proposal.observed_at) : 'unavailable');
        }).join(', ');
      } catch { status.textContent = 'Current lifecycle observation unavailable.'; }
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
    const template = (await readCases()).find(row => row.key === 'publication')?.value.template;
    const assignment = (await readCases()).find(item => item.key === 'assignments/' + captured.id);
    const publication = (snapshot, draft) => renderPublication(captured, row, template, draft, assignment);
    const technical = snapshot.scope.pool ? boundaryTechnical : technicalMarkdown;
    editor.replaceChildren(el('h3', prefix + ' · #' + row.ids.join(' + #')), el('p', 'Original Registry ' + row.registry + ' · ' + lifecycle),
      el('p', 'Initial observation: ' + initialState), status, check,
      assignment ? el('p', assignment.summary) : null,
      publicationPreferences.editor(captured, async () => (await readCases()).find(item => item.key === 'package/' + captured.id)),
      markdownEditor(snapshot, draft, () => selectedCase === captured.id, saveDraft, {
        captured, assignmentEvidence: assignment?.details, mapPlaceholder: template?.mapPlaceholder, suggestedVote: template?.vote, suggestedSummary: template?.summary, publication,
        technical: (snapshot, draft) => technical(snapshot, draft) + (assignment ? '\n\nIncoming assignments at the original pin\n\n```json\n' + assignment.details + '\n```\n' : ''), packageSaved: refresh,
      }));
  }

  function renderPublication(captured, row, template, draft, assignment) {
    const snapshot = captured.data.report;
    const provenance = row.imported ? 'Imported historical case' : 'Historical capture';
    const lifecycle = captured.data.final.map(item => '#' + item.id + ' ' + ({ 1: 'Open', 3: 'Adopted' }[item.lifecycle])
      + ' at ' + time(BigInt(item.observedNs))).join(', ');
    const basis = '**' + provenance + '**. Original verification: ' + lifecycle + '.'
      + (assignment ? '\n\nSeparate check after the original comparison. ' + assignment.summary : '');
    return publicationReview(snapshot.scope.pool ? boundaryPublication : reviewMarkdown, snapshot, draft, template, basis);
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
      for (const row of rows.filter(row => row.key.startsWith('case/') && selection.get(row.id) !== false)) {
        if (ticket !== renderTicket || !section.isConnected) break;
        try {
          const captured = await verifyCase(row);
          const draft = byKey.get('draft/' + row.id)?.draft ?? {};
          const assignment = byKey.get('assignments/' + row.id);
          const markdown = renderPublication(captured, row, template, draft, assignment);
          const previous = byKey.get('package/' + row.id);
          if (previous && await previous.markdown.text() === markdown
              && previous.assignment === assignment?.details
              && (previous.forum ?? markdown) === publicationVariant(markdown, template?.mapPlaceholder)) continue;
          message.textContent = 'Preparing #' + row.ids.join(' + #');
          const pkg = await prepareReviewPackage(captured, markdown, template?.mapPlaceholder, undefined, assignment?.details);
          await writeCaseRows(pkg);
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
    const ticket = ++generation;
    const active = () => ticket === generation && section.isConnected;
    pause.disabled = false;
    start.disabled = enqueue.disabled = clear.disabled = prepare.disabled = true;
    const entries = jobsRecord.jobs.slice();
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
            await refresh();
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
          const { capture, scope } = await continueQueuedProposal(job, call, active, fixture);
          await update(index, { caseId: capture.id, scope, state: 'Comparison verified · package pending' }, capture);
          await refresh();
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
          const label = value => {
            if ('OtherSubnet' in value) return 'assigned to ' + value.OtherSubnet.toText();
            return { TargetSubnet: 'assigned to the target subnet', ApiBoundary: 'registered API Boundary node',
              RegisteredUnassigned: 'registered and unassigned', Absent: 'absent', Incomplete: 'incomplete', Inconsistent: 'inconsistent' }[Object.keys(value)[0]];
          };
          const findings = coverage.assignments.filter(([, value]) => !('RegisteredUnassigned' in value))
            .map(([node, value]) => node.toText() + ' ' + label(value) + '.');
          const summary = 'Incoming assignments at Registry ' + job.registry + ': ' + counts + (findings.length ? ' ' + findings.join(' ') : '');
          const details = JSON.stringify({ caseSha256: job.caseId, registry: job.registry, ...result }, (_, item) => typeof item === 'bigint' ? String(item) : item);
          await update(index, { assignmentsComplete: complete,
            state: complete ? 'Comparison verified · package pending' : 'Comparison verified · incomplete assignment coverage' },
            undefined, { key: 'assignments/' + job.caseId, summary, details, bytes: encoder.encode(summary + details).length });
        } catch (error) {
          await update(index, { state: 'Comparison verified · assignment scan unavailable: ' + error.message });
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
  return { section, refresh, pause: () => { generation++; },
    addObserved: rows => attempt(async () => { section.open = true; await addRows(rows); }) };
}
