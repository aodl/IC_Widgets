import { templatePanel } from './publication-preparation.js';
import { action, el, saveFile, styled, time } from './view.js';
import { boundaryPublication, boundaryTechnical } from './boundary-report.js';
import { captureQueuedProposal } from './review-capture.js';
import { maxCaseBytes, proposalQueue, verifyCase } from './review-case.js';
import { caseRecord, deleteCaseRow, readCases, writeCaseRows } from './review-case-store.js';
import { escape, reviewMarkdown, technicalMarkdown } from './review-markdown.js';
import { markdownEditor, reviewZip } from './review-export.js';

const encoder = new TextEncoder();
const caseKey = id => 'case/' + id;
export function mountReviewLibrary(call, stopLive, activeDomain, fixture = false) {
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
  let jobsRecord, running = false, generation = 0, selectedCase;
  const enqueue = action('Add to capture queue', async () => {
    if (running) return;
    await attempt(async () => {
      const name = domain.selectedIndex === 1 ? 'boundary' : 'subnet';
      const ids = proposalQueue(form.value);
      const current = new Map(jobsRecord?.jobs.map(job => [job.domain + '/' + job.id, job]));
      for (const id of ids) if (!current.has(name + '/' + id)) {
        current.set(name + '/' + id, { domain: name, id, state: 'Awaiting capture' });
      }
      if (current.size > 32) throw new Error('Clear the queue before adding more than 32 proposals.');
      await persist([...current.values()]);
      form.value = '';
      message.textContent = 'Queue saved on this browser.';
    });
  });
  const start = action('Capture or resume', () => void run());
  const pause = action('Pause after current request', () => { generation++; message.textContent = 'Pausing. Waiting for dispatched work to settle.'; });
  pause.disabled = true;
  const clear = action('Clear queue', async () => {
    if (running) return;
    await attempt(async () => { await deleteCaseRow('queue'); jobsRecord = undefined; renderJobs(); });
  });
  const bulk = action('Download completed reviews', () => void attempt(async () => {
    const rows = (await readCases()).filter(row => row.key.startsWith('package/'));
    if (!rows.length) throw new Error('Prepare at least one review package first.');
    const files = [], index = [];
    for (const row of rows) {
      const folder = 'proposal-' + row.ids.join('-') + '/' + row.id;
      files.push([folder + '/review.md', new Uint8Array(await row.markdown.arrayBuffer())],
        [folder + '/map.png', new Uint8Array(await row.map.arrayBuffer())],
        [folder + '/manifest.json', encoder.encode(row.manifest)]);
      index.push({ folder, manifest: JSON.parse(row.manifest) });
    }
    const excluded = (await readCases()).filter(row => row.key.startsWith('case/') && !rows.some(pkg => pkg.id === row.id))
      .map(row => ({ proposalIds: row.ids, caseSha256: row.id, state: 'Package pending' }));
    files.push(['batch-index.json', encoder.encode(JSON.stringify({ completed: index, excluded, queue: jobsRecord?.jobs ?? [] }, null, 2) + '\n')]);
    saveFile('completed-review-packages.zip', reviewZip(files), 'application/zip');
    message.textContent = 'Bulk package sent to the browser’s download mechanism.';
  }));
  const section = styled('details', 'card review-library', el('summary', 'Capture queue and saved reviews'),
    el('p', 'Capture proposals before execution. The queue runs here while this widget is open. Adoption or execution can occur before the voting deadline.'),
    el('label', 'Proposal IDs from Activity', form), el('label', 'Review domain', domain),
    styled('div', 'actions', enqueue, start, pause, clear, bulk), jobs, message,
    el('label', 'Import historical review case', upload), cases, partial, editor, templatePanel());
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
      '#' + job.id + ' · ' + (job.domain === 'boundary' ? 'API Boundary' : 'Subnet') + ' · ' + (packages.has(job.caseId) ? 'Package complete' : job.state))));
  }

  async function persist(items, captured, before) {
    const queue = { key: 'queue', jobs: items, bytes: encoder.encode(JSON.stringify(items)).length };
    await writeCaseRows(queue, ...(captured ? [caseRecord(captured)] : []), ...(before ? [before] : []));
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
      return el('li', '#' + row.ids.join(' + #') + ' · Registry ' + row.registry + ' · ' + (prepared ? 'Package complete' : 'Comparison retained'),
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
    const boundary = !!snapshot.scope.pool;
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
    const template = (await readCases()).find(item => item.key === 'publication')?.value.template;
    const clean = text => String(text ?? '').replace(/[–—]/g, '-');
    if (template && !draft.summary && !draft.attribution) {
      draft.summary = clean(template.summary);
      draft.attribution = clean(template.attribution);
    }
    const historical = renderer => (data, fields) => [
      template?.heading && '## ' + escape(clean(template.heading)),
      ...(template?.neuronLinks ?? '').split(/\s+/).filter(Boolean).map(url => '[Neuron](' + url + ')'),
      '**' + prefix + '**. Original verification: ' + lifecycle + '.',
      renderer(data, fields).trim(),
      template?.footer && escape(clean(template.footer)),
    ].filter(Boolean).join('\n\n') + '\n';
    editor.replaceChildren(el('h3', prefix + ' · #' + row.ids.join(' + #')), el('p', 'Original Registry ' + row.registry + ' · ' + lifecycle),
      el('p', 'Initial observation: ' + initialState), status, check,
      markdownEditor(snapshot, draft, () => selectedCase === captured.id, saveDraft, {
        captured, mapPlaceholder: template?.mapPlaceholder, suggestedVote: template?.vote, publication: historical(boundary ? boundaryPublication : reviewMarkdown),
        technical: historical(boundary ? boundaryTechnical : technicalMarkdown), packageSaved: refresh,
      }));
  }

  async function run() {
    if (running || !jobsRecord?.jobs.length) return;
    running = true;
    const ticket = ++generation;
    const active = () => ticket === generation && section.isConnected;
    pause.disabled = false;
    start.disabled = enqueue.disabled = clear.disabled = true;
    try {
      await stopLive();
      let entries = jobsRecord.jobs.slice();
      for (let index = 0; index < entries.length && active(); index++) {
        const job = entries[index];
        if (job.caseId && (await readCases()).some(row => row.key === caseKey(job.caseId))) continue;
        const change = async (state, captured, before) => {
          entries = entries.map((entry, i) => i !== index ? entry : { ...job, state, caseId: captured?.id });
          await persist(entries, captured, before);
        };
        await change('Capturing');
        try {
          const captured = await captureQueuedProposal(job.domain, job.id, call, active, async (text, value) => {
            message.textContent = text;
            if (value) await change('Before-state retained', undefined, { key: 'before/' + job.id + '/' + value.previewRevision,
              value, bytes: encoder.encode(JSON.stringify(value)).length });
          }, fixture);
          await change('Comparison verified · package pending', captured);
          await refresh();
        } catch (error) {
          await change(active() ? 'Blocked · ' + error.message : 'Paused');
          if (/cycle|allowance|budget|another on-demand request|storage/i.test(error.message)) break;
        }
      }
      await refresh();
      message.textContent = active() ? 'Capture pass finished. Blocked items can be retried.' : 'Capture paused. Saved cases are available.';
    } catch (error) { message.textContent = error.message; }
    finally { running = false; pause.disabled = true; start.disabled = enqueue.disabled = clear.disabled = false; }
  }
  return { section, refresh, pause: () => { generation++; } };
}
