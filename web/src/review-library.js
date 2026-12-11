import { administrationKeys, administrationPortableRecord, prepareAdministration, restoreAdministration } from './administration-review.js';
import { openSplitCase } from './split-case.js';
import { prepareSplitReview } from './split-replay.js';
import { templatePanel } from './publication-preparation.js';
import { action, el, saveFile, styled, time } from './view.js';
import { boundaryTechnical } from './boundary-report.js';
import { boundaryLifecycleObservation } from './terminal-outcome.js';
import { captureQueuedProposal, capturedDiscoveryBinding, checkCapturedDiscovery, continueQueuedProposal, observeQueuedBaseline, verifyCapturedAssignments } from './review-capture.js';
import { caseSchema, maxCaseBytes, proposalQueue, sha256, verifyCase } from './review-case.js';
import { caseRecord, deleteCaseRow, readCases, writeCaseRows } from './review-case-store.js';
import { diagnosisMarkdown, evidenceJSON } from './review-diagnosis.js';
import { assignmentComplete, assignmentLabel, resolveReviewEvidence, technicalReviewEvidence } from './review-evidence.js';
import { publicationCoverage, publicationInteractions, technicalMarkdown } from './review-markdown.js';
import { markdownEditor, membershipPublication, prepareReviewPackage, publicationRevision, publicationVariant, reviewZip, savePreparedPackage } from './review-export.js';

const encoder = new TextEncoder();
function effectiveFindings({ assignment, discovery }) {
  return [el('p', assignment.summary), ...assignment.findings.map(text => el('p', text)),
    el('p', discovery.overview ?? publicationCoverage(discovery)),
    ...discovery.findings.map(finding => el('p', finding.text))];
}

const caseKey = id => 'case/' + id;
async function capturedCase(row) {
  const captured = await verifyCase(row);
  return row.preparedWire ? { ...captured, preparedWire: row.preparedWire } : captured;
}
const caseSubject = row => row.ids.map(id => '#' + id).join(' → ')
  + (row.ids.length > 1 ? ' · after #' + row.ids[(row.scope?.step ?? 1) - 1] : '');
const caseLabel = row => {
  const counts = row.beforeCount === undefined ? '' : ' · ' + row.beforeCount
    + (row.beforeCount === row.selectedCount ? '' : ' → ' + row.selectedCount) + ' roles';
  return caseSubject(row) + ' · Registry ' + row.registry + counts;
};
export function mountReviewLibrary(call, stopLive, activeDomain, fixture = false, legacyReplay = false,
  { openHistorical, returnToLive, openAdministration, openSplit, importAdministration, importSplit, openSubnetOperation,
    openPrepared, openPreparedBoundary, openPreparedFirewall, openPreparedAdministration, importPrepared } = {}) {
  const form = el('input');
  form.placeholder = '145052, 145053';
  form.maxLength = 750;
  const domain = el('select', el('option', 'Subnet Membership'), el('option', 'API Boundary Membership'));
  const upload = Object.assign(el('input'), { type: 'file', accept: importPrepared ? '.json,application/json,.didbin' : '.json,application/json' });
  const message = styled('p', 'status');
  message.setAttribute('role', 'status');
  const cases = el('ul');
  const emptyCases = styled('p', 'muted');
  const jobs = el('ol');
  const partial = el('ul');
  const editor = styled('section', 'card active-saved-review');
  editor.hidden = true;
  const publicationPreferences = templatePanel();
  const selection = new Map();
  const filter = Object.assign(el('input'), { type: 'search', placeholder: 'Proposal ID, Registry pin or digest' });
  const family = el('select', ['All families', 'Membership', 'Boundary', 'Split', 'Administration', 'Subnet operations',
    ...(openPreparedFirewall ? ['Firewall'] : [])].map(text => el('option', text)));
  const batch = Object.assign(el('input'), { type: 'checkbox' });
  const selected = id => selection.get(id) === true;
  function match(kind, ...keys) {
    return (!family.selectedIndex || family.value === kind) &&
      keys.join(' ').toLowerCase().includes(filter.value.trim().replace(/^#/, '').toLowerCase());
  }
  function caseSelection(id) {
    const control = Object.assign(el('input'), { type: 'checkbox', checked: selected(id), hidden: !batch.checked });
    control.setAttribute('aria-label', 'Select case for bulk actions');
    control.addEventListener('change', () => selection.set(id, control.checked));
    return control;
  }
  function administrationRevisions(revisions, proposal) {
    if (!revisions.length) return null;
    return el('details', el('summary', 'Prepared administration revisions (' + revisions.length + ')'),
      revisions.map(pkg => styled('div', 'actions',
        action('Download revision ' + pkg.revision.slice(0, 12), () => saveFile('administration-' + proposal
          + '-' + pkg.revision.slice(0, 12) + '.zip', pkg.zip, 'application/zip')),
        action('Delete revision ' + pkg.revision.slice(0, 12), () => void attempt(async () => {
          if (!globalThis.confirm('Delete only this prepared ZIP? Download the revision first if you want to keep it.')) return;
          await deleteCaseRow(pkg.key);
          await refresh();
        })))));
  }
  let queueWrites = Promise.resolve();
  let observedPackages = new Set(), refreshTicket = 0;
  const boundaryCoverage = new Map();

  async function effectiveCase(row, byKey, captured) {
    let record = captured ?? row;
    let report = captured?.data.report;
    if (!captured && row.body) {
      const { report: storedReport, initial } = JSON.parse(row.body);
      report = storedReport;
      if (report.scope.pool) {
        if (!boundaryCoverage.has(row.id)) {
          boundaryCoverage.set(row.id, (await verifyCase(row)).data.report.assignmentCoverage);
        }
        report.assignmentCoverage = boundaryCoverage.get(row.id);
      }
      record = { ...row, data: { initial } };
    }
    return resolveReviewEvidence(record, byKey.get('assignments/' + row.id), byKey.get('discovery/' + row.id), report);
  }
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
    const rows = stored.filter(row => row.key.startsWith('package/') && selected(row.id));
    const splitPackages = new Map();
    for (const row of stored.filter(row => row.key.startsWith('split-package/') && row.manifest
        && selected(row.caseId))) {
      if ((splitPackages.get(row.caseId)?.preparedAt ?? -1) <= (row.preparedAt ?? 0)) splitPackages.set(row.caseId, row);
    }
    const administrationPackages = new Map();
    for (const row of stored.filter(row => row.key.startsWith('administration-package/') && row.manifest)) {
      const id = row.key.split('/')[1];
      if (selected(id) && (administrationPackages.get(id)?.preparedAt ?? -1) <= row.preparedAt) {
        administrationPackages.set(id, row);
      }
    }
    if (!rows.length && !splitPackages.size && !administrationPackages.size) throw new Error('Prepare at least one review package first.');
    const files = [], index = [];
    const byKey = new Map(stored.map(row => [row.key, row]));
    for (const row of rows) {
      const folder = 'proposal-' + row.ids.join('-') + '/' + row.id;
      files.push([folder + '/review.md', new Uint8Array(await row.markdown.arrayBuffer())],
        [folder + '/manifest.json', encoder.encode(row.manifest)]);
      if (row.map) files.push([folder + '/map.png', new Uint8Array(await row.map.arrayBuffer())]);
      if (row.discovery) files.push([folder + '/discovery.json', encoder.encode(row.discovery)]);
      if (row.evidence) files.push([folder + '/baseline.json', encoder.encode(row.evidence)]);
      if (row.assignment) files.push([folder + '/assignments.json', encoder.encode(row.assignment)]);
      if (row.technical) files.push([folder + '/technical-evidence.md', encoder.encode(row.technical)]);
      const caseRow = byKey.get('case/' + row.id) ?? byKey.get('diagnosis/' + row.id);
      const currentChecks = caseRow ? (await effectiveCase(caseRow, byKey)).checks : undefined;
      index.push({ folder, manifest: JSON.parse(row.manifest), currentChecks });
    }
    for (const row of splitPackages.values()) {
      const folder = 'proposal-' + row.ids.join('-') + '/' + row.caseId;
      files.push([folder + '/split-review.zip', new Uint8Array(await row.zip.arrayBuffer())]);
      index.push({ folder, manifest: JSON.parse(row.manifest) });
    }
    for (const [id, row] of administrationPackages) {
      const folder = 'proposal-' + row.manifest.proposal + '/' + id;
      files.push([folder + '/administration-review.zip', new Uint8Array(await row.zip.arrayBuffer())]);
      index.push({ folder, manifest: row.manifest });
    }
    const excluded = [];
    for (const row of stored.filter(row => /^(?:case|diagnosis)\//.test(row.key) && !rows.some(pkg => pkg.id === row.id))) {
      excluded.push({ proposalIds: row.ids, caseSha256: row.id, currentChecks: (await effectiveCase(row, byKey)).checks,
        state: selected(row.id) ? 'Package pending' : 'Not selected' });
    }
    files.push(['batch-index.json', encoder.encode(JSON.stringify({ completed: index, excluded, queue: jobsRecord?.jobs ?? [] }, null, 2) + '\n')]);
    saveFile('completed-review-packages.zip', reviewZip(files), 'application/zip');
    message.textContent = 'Bulk package sent to the browser’s download mechanism.';
  }));
  const chooseVisible = action('Select visible cases', () => {
    for (const control of cases.querySelectorAll('input[type=checkbox]')) {
      control.checked = true;
      control.dispatchEvent(new Event('change'));
    }
  });
  const batchActions = styled('div', 'actions', chooseVisible, prepare, stopPreparation, bulk);
  batchActions.hidden = true;
  batch.addEventListener('change', () => {
    batchActions.hidden = !batch.checked;
    if (!batch.checked) { selection.clear(); renderTicket++; }
    void attempt(refresh);
  });
  const saved = styled('details', 'card saved-reviews', el('summary', 'Saved reviews'),
    el('label', importPrepared ? 'Import portable case or certified snapshot' : 'Import portable case JSON', upload),
    el('p', importPrepared ? 'Use a saved case JSON or certified snapshot from a trusted Reviewer.' : 'Use the case JSON from the review editor or saved review.'),
    el('label', 'Filter by proposal or capture', filter), el('label', 'Review family', family),
    el('label', batch, 'Select cases for bulk actions'), batchActions, emptyCases, cases, publicationPreferences.panel);
  filter.addEventListener('input', () => void attempt(refresh));
  family.addEventListener('change', () => void attempt(refresh));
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
    if (importPrepared && file.name.toLowerCase().endsWith('.didbin')) {
      const added = await importPrepared(file);
      await refresh();
      message.textContent = added ? 'Certified snapshot imported as historical evidence.'
        : 'This revision is already in Saved reviews.';
      return;
    }
    if (file.size > maxCaseBytes * 2 + 1024) throw new Error('Review case file is too large.');
    const text = await file.text();
    const record = JSON.parse(text);
    const schema = typeof record?.body === 'string' ? JSON.parse(record.body)?.schema : record?.schema;
    if (record?.schema && record.schema !== schema) throw new Error('The portable case declares conflicting schemas.');
    if (schema === 'ic-widgets-administration-case/1' && importAdministration) {
      saved.open = false;
      await importAdministration(record);
      return;
    }
    if (['ic-widgets-split-case/1', 'ic-widgets-split-replay/1'].includes(schema) && importSplit) {
      saved.open = false;
      await importSplit({ text, candidate: record });
      return;
    }
    if (schema !== caseSchema) throw new Error('Unsupported portable case JSON schema.');
    const captured = await verifyCase(record);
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
    if (captured || extra && /^(?:diagnosis|assignments|discovery)\//.test(extra.key)) await refresh();
  }

  async function refresh() {
    const ticket = ++refreshTicket;
    const rows = await readCases();
    if (ticket !== refreshTicket) return;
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
    const items = [];
    for (const row of stored) {
      if (!match(row.scope?.pool ? 'Boundary' : 'Membership', ...row.ids, row.registry, row.id)) continue;
      const { checks: stages } = await effectiveCase(row, byKey);
      if (ticket !== refreshTicket) return;
      const prepared = packages.has(row.id);
      const versions = rows.filter(item => item.key.startsWith('package-version/' + row.id + '/'));
      const certified = row.scope?.pool && row.preparedWire && openPreparedBoundary;
      const openCase = certified ? action('Open certified Boundary evidence #' + row.ids[0], event => {
        const trigger = event.currentTarget;
        const ticket = ++openTicket;
        void attempt(() => openPreparedBoundary(row, trigger, () => ticket === openTicket));
      }) : action('Open historical review', () => void attempt(() => row.evidence ? openDiagnosis(row) : open(row)));
      if (certified) openCase.dataset.boundaryCase = row.id;
      items.push(el('li', el('label', caseSelection(row.id), (row.scope?.pool ? ' ' + caseLabel(row)
        : ' #' + row.ids.join(' + #') + ' · Original Registry ' + row.registry) + ' · ' + row.id.slice(0, 8) + ' · ' + stages.comparison),
        el('p', 'Assignment: ' + stages.assignments + ' · Discovery: ' + stages.discovery + ' · Package: ' + (prepared ? 'saved' : 'not prepared')),
        styled('div', 'actions',
          openCase,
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
          })) : null)));
    }
    for (const row of rows.filter(row => row.key.startsWith('split/'))) {
      const id = row.key.slice('split/'.length);
      if (!match('Split', row.proposal, row.registry, id)) continue;
      items.push(el('li', el('label', caseSelection(id), ' Split #' + row.proposal + ' · Registry ' + row.registry + ' · ' + row.basis + ' · ' + id.slice(0, 8)),
        openSplit ? action('Open Split review #' + row.proposal, event => {
          openSplit(row, event);
          if (!event.defaultPrevented) saved.open = false;
        }) : el('p', 'Open this case from Saved split reviews.')));
    }
    for (const row of rows.filter(row => row.key.startsWith('administration/'))) {
      const id = row.record.caseSha256;
      if (!match('Administration', row.proposal, row.registry, id)) continue;
      const keys = administrationKeys(id);
      const revisions = rows.filter(item => item.key.startsWith(keys.packages)).sort((a, b) => b.preparedAt - a.preparedAt);
      const open = row.preparedWire && openPreparedAdministration ? action('Open administration review #' + row.proposal, event => {
        const trigger = event.currentTarget;
        const ticket = ++openTicket;
        void attempt(() => openPreparedAdministration(row, trigger, () => ticket === openTicket));
      }) : openAdministration ? action('Open administration review #' + row.proposal, () => {
        saved.open = false;
        openAdministration(row);
      }) : null;
      if (open) open.dataset.administrationCase = id;
      items.push(el('li', el('label', caseSelection(id), ' Provider and operator review #' + row.proposal
        + (row.registry ? ' · Registry ' + row.registry : ' · Proposal observation') + ' · ' + id.slice(0, 8)),
        styled('div', 'actions', open,
        el('details', el('summary', 'Case actions'),
          action('Export administration case JSON', () => void attempt(async () => {
            const { data } = await restoreAdministration(row, await readCases());
            saveFile('administration-' + row.proposal + '.json', JSON.stringify(administrationPortableRecord(data)), 'application/json');
          })),
          action('Delete local administration case', () => void attempt(async () => {
            if (!globalThis.confirm('Delete this case, its draft and relationship observations? Export the case JSON first if you need its evidence. ZIPs remain under Administration packages without a saved case.')) return;
            const associations = (await readCases()).filter(item =>
              [keys.case, keys.draft, keys.relationships].includes(item.key) || item.key.startsWith(keys.relationships + '/'));
            await deleteCaseRow(...associations.map(item => item.key));
            await refresh();
          })))), administrationRevisions(revisions, row.proposal)));
    }
    const orphaned = new Map();
    for (const pkg of rows.filter(row => row.key.startsWith('administration-package/') && row.manifest)) {
      const id = pkg.key.split('/')[1];
      if (byKey.has(administrationKeys(id).case) || !match('Administration', pkg.manifest.proposal, pkg.manifest.registry, id)) continue;
      if (!orphaned.has(id)) orphaned.set(id, []);
      orphaned.get(id).push(pkg);
    }
    for (const [id, revisions] of orphaned) {
      const proposal = revisions[0].manifest.proposal;
      items.push(el('li', el('label', caseSelection(id), ' Administration packages without a saved case · #' + proposal + ' · ' + id.slice(0, 8)),
        administrationRevisions(revisions.sort((a, b) => b.preparedAt - a.preparedAt), proposal)));
    }
    if (openSubnetOperation) {
      for (const row of rows.filter(row => row.key.startsWith('subnet-operation/'))) {
        if (!match('Subnet operations', row.proposal, row.registry, row.id)) continue;
        items.push(el('li', 'Subnet operation #' + row.proposal + (row.registry ? ' · Registry ' + row.registry : ' · Instruction only')
          + ' · ' + row.id.slice(0, 8), action('Open subnet operation #' + row.proposal, event => {
          openSubnetOperation(row, event);
          if (!event.defaultPrevented) saved.open = false;
        })));
      }
    }
    if (openPrepared) {
      for (const row of rows.filter(row => row.key.startsWith('prepared-membership/'))) {
        if (!match('Membership', row.proposal, row.registry, row.revision)) continue;
        const open = action('Open saved Membership evidence #' + row.proposal, () => void attempt(async () => {
          const ticket = ++openTicket;
          await openPrepared(row, open, () => ticket === openTicket);
        }));
        items.push(el('li', 'Prepared Membership #' + row.proposal + ' · Original Registry '
          + row.registry + ' · ' + row.revision.slice(0, 8), styled('div', 'actions', open,
            action('Delete local prepared evidence', () => void attempt(async () => {
              if (!globalThis.confirm('Delete this local prepared evidence? Prepared review ZIPs stay available.')) return;
              openTicket++;
              await deleteCaseRow(row.key);
              await refresh();
            })))));
      }
    }
    const preparedPackages = openPrepared ? rows.filter(row => row.key.startsWith('prepared-membership-package/')
      && !byKey.has(row.caseKey)) : [];
    for (const row of preparedPackages) {
      if (!match('Membership', row.proposal, row.registry, row.revision)) continue;
      const short = row.revision.slice(0, 12);
      items.push(el('li', 'Prepared Membership package without a saved case · #' + row.proposal
        + ' · Registry ' + row.registry, styled('div', 'actions',
        action('Download review ZIP ' + short, () => saveFile('prepared-membership-' + row.proposal + '-' + short + '.zip',
          row.zip, 'application/zip')),
        action('Delete review ZIP ' + short, () => void attempt(async () => {
          if (!globalThis.confirm('Delete this local review ZIP?')) return;
          await deleteCaseRow(row.key);
          await refresh();
        })))));
    }
    const firewallCases = openPreparedFirewall ? rows.filter(row => row.key.startsWith('firewall/') && row.preparedWire) : [];
    for (const row of firewallCases) {
      if (!match('Firewall', row.proposal, row.registry, row.id)) continue;
      const open = action('Open certified Firewall evidence #' + row.proposal, event => {
        const trigger = event.currentTarget;
        const ticket = ++openTicket;
        void attempt(() => openPreparedFirewall(row, trigger, () => ticket === openTicket));
      });
      open.dataset.firewallCase = row.id;
      items.push(el('li', 'Firewall #' + row.proposal + ' · Registry ' + (row.registry ?? 'pin unavailable'),
        styled('div', 'actions', open, action('Delete local Firewall evidence', () => void attempt(async () => {
          if (!globalThis.confirm('Delete this local Firewall case? Prepared ZIPs stay available.')) return;
          openTicket++;
          await deleteCaseRow(row.key);
          await refresh();
        })))));
    }
    const firewallPackages = openPreparedFirewall ? rows.filter(row => row.key.startsWith('firewall-package/') && !byKey.has(row.caseKey)) : [];
    for (const row of firewallPackages) {
      if (!match('Firewall', row.proposal, row.registry, row.revision)) continue;
      const short = row.revision.slice(0, 12);
      items.push(el('li', 'Prepared Firewall package without a saved case · #' + row.proposal,
        styled('div', 'actions', action('Download prepared Firewall ZIP ' + short, () =>
          saveFile('firewall-review-' + row.proposal + '-' + short + '.zip', row.zip, 'application/zip')),
        action('Delete Firewall ZIP ' + short, () => void attempt(async () => {
          if (!globalThis.confirm('Delete this local Firewall ZIP?')) return;
          await deleteCaseRow(row.key);
          await refresh();
        })))));
    }
    const hasCases = rows.some(row => /^(case|split|administration|subnet-operation)\//.test(row.key)
      || (row.key.startsWith('administration-package/') && row.manifest)
      || (openPrepared && row.key.startsWith('prepared-membership/')))
      || preparedPackages.length > 0 || firewallCases.length > 0 || firewallPackages.length > 0;
    emptyCases.hidden = items.length > 0;
    emptyCases.textContent = hasCases ? 'No saved reviews match these filters.'
      : 'No reviews have been saved in this widget origin and browser profile.';
    cases.replaceChildren(...items);
    for (const id of boundaryCoverage.keys()) if (!byKey.has(caseKey(id))) boundaryCoverage.delete(id);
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
    const evidence = await effectiveCase(row, new Map(rows.map(item => [item.key, item])));
    if (ticket !== openTicket) return;
    const { assignment, discovery } = evidence;
    const conclusion = Object.assign(el('textarea'), {
      value: rows.find(item => item.key === 'draft/' + row.id)?.draft.conclusion ?? '', maxLength: 16000,
    });
    const text = Object.assign(el('textarea'), { readOnly: true, rows: 14 });
    const markdown = () => diagnosisMarkdown(row, assignment, publicationInteractions(discovery), conclusion.value);
    text.value = markdown();
    conclusion.addEventListener('input', () => { text.value = markdown(); });
    conclusion.addEventListener('change', () => void attempt(() => writeCaseRows({
      key: 'draft/' + row.id, draft: { conclusion: conclusion.value }, bytes: encoder.encode(conclusion.value).length,
    })));
    showHistorical(row, ticket, undefined, 'Retained review - #' + row.ids[0], el('p', row.state),
      el('p', 'Original observation: ' + row.observed),
      el('ul', row.findings.map(finding => el('li', finding))),
      ...effectiveFindings(evidence),
      el('label', 'Reviewer conclusion', conclusion), el('label', 'Review Markdown', text),
      styled('div', 'actions',
        action('Copy Markdown', () => void attempt(() => isCurrent() && navigator.clipboard.writeText(markdown()))),
        action('Download review package', () => void attempt(async () => {
          const pkg = await diagnosisPackage(row, markdown(), evidence);
          if (!isCurrent()) return;
          await savePreparedPackage(pkg);
          if (!isCurrent()) return;
          saveFile('review-' + row.ids[0] + '.zip', pkg.zip, 'application/zip');
          await refresh();
        }))));
  }

  async function diagnosisPackage(row, markdown, evidence) {
    const assignment = evidence.assignment.details, discovery = evidence.discoveryDetails;
    const body = encoder.encode(markdown);
    const files = [['review.md', body], ['baseline.json', encoder.encode(row.evidence)]];
    if (assignment) files.push(['assignments.json', encoder.encode(assignment)]);
    if (discovery) files.push(['discovery.json', encoder.encode(discovery)]);
    const manifest = JSON.stringify({
      schema: 'ic-widgets-membership-diagnosis-package/1', publicationRevision: 'membership-diagnosis/3', proposalIds: row.ids, registryVersion: row.registry,
      scope: row.scope, observed: row.observed, caseSha256: row.id, checks: evidence.checks,
      files: Object.fromEntries(await Promise.all(files.map(async ([name, content]) => [name, await sha256(content)]))),
    }, null, 2) + '\n';
    const zip = reviewZip([...files, ['manifest.json', encoder.encode(manifest)]]);
    return { key: 'package/' + row.id, id: row.id, ids: row.ids, zip, markdown: new Blob([body]), manifest,
      assignment, discovery, evidence: row.evidence,
      bytes: zip.size + body.length + encoder.encode(manifest + row.evidence + (assignment ?? '') + (discovery ?? '')).length };
  }

  async function open(row) {
    const ticket = ++openTicket;
    const captured = await capturedCase(row);
    const stored = await readCases();
    const evidence = await effectiveCase(row, new Map(stored.map(item => [item.key, item])), captured);
    const { snapshot } = evidence;
    if (ticket !== openTicket) return;
    const isCurrent = () => ticket === activeTicket;
    const draft = stored.find(item => item.key === 'draft/' + captured.id)?.draft ?? {};
    const initialState = captured.data.initial.map(item => '#' + item.id + ' ' + ({ 1: 'Open', 3: 'Adopted' }[item.lifecycle])
      + ' at ' + time(BigInt(item.observedNs))).join(', ');
    const lifecycle = captured.data.final.map(item => '#' + item.id + ' ' + ({ 1: 'Open', 3: 'Adopted' }[item.lifecycle])
      + ' at ' + time(BigInt(item.observedNs))).join(', ');
    let lifecycleObservation;
    const status = el('p', 'Current lifecycle has not been checked.');
    status.setAttribute('role', 'status');
    const check = action('Check current lifecycle', async () => {
      check.disabled = true;
      try {
        const ids = snapshot.scope.ids;
        const reply = await call(isCurrent, client => snapshot.scope.pool
          ? client.boundary_proposal_lifecycle(ids.map(BigInt))
          : client.subnet_activity_cached(ids.map(BigInt), []));
        if (!isCurrent()) return;
        let observation;
        if (snapshot.scope.pool) {
          observation = boundaryLifecycleObservation(reply, ids, captured.data.initial);
        } else {
          const observed = reply?.Ok?.outcome?.Ok?.proposals ?? [];
          if (!ids.every(id => observed.some(item => String(item.id) === id))) throw new Error('Lifecycle evidence unavailable.');
          observation = ids.map(id => {
            const proposal = observed.find(item => String(item.id) === id);
            return '#' + id + ' ' + Object.keys(proposal.lifecycle)[0] + ' at ' + time(proposal.observed_at);
          }).join(', ');
        }
        lifecycleObservation = 'Current observation: ' + observation;
        status.textContent = lifecycleObservation;
      } catch {
        if (!isCurrent()) return;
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
      ...effectiveFindings(evidence),
      publicationPreferences.editor(captured, async () => (await readCases()).find(item => item.key === 'package/' + captured.id)),
      markdownEditor(snapshot, draft, isCurrent, saveDraft, {
        captured, evidence, template: template ?? null,
        preparedMap: stored.find(item => item.key === 'package/' + captured.id)?.map,
        technical, packageSaved: refresh,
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
      for (const row of rows.filter(row => /^(?:case|diagnosis)\//.test(row.key) && selected(row.id))) {
        if (ticket !== renderTicket || !section.isConnected) break;
        try {
          const draft = byKey.get('draft/' + row.id)?.draft ?? {};
          const captured = row.evidence ? undefined : await capturedCase(row);
          const evidence = await effectiveCase(row, byKey, captured);
          const { snapshot, assignment, discovery } = evidence;
          const markdown = captured ? membershipPublication(snapshot, draft, template)
            : diagnosisMarkdown(row, assignment, publicationInteractions(discovery), draft.conclusion);
          const previous = byKey.get('package/' + row.id);
          const previousManifest = previous && JSON.parse(previous.manifest);
          if (previous && previousManifest.publicationRevision === (captured ? publicationRevision(snapshot.scope) : 'membership-diagnosis/3')
              && await previous.markdown.text() === markdown
              && previous.assignment === assignment.details && previous.discovery === evidence.discoveryDetails
              && Object.entries(evidence.checks).every(([key, value]) => previousManifest.checks?.[key] === value)
              && (!captured || (previous.forum ?? markdown) === publicationVariant(markdown, template?.mapPlaceholder))) continue;
          message.textContent = 'Preparing #' + row.ids.join(' + #');
          const pkg = captured ? await prepareReviewPackage(captured, markdown, template?.mapPlaceholder, undefined, evidence,
              row.scope?.pool ? boundaryTechnical(snapshot, draft) + technicalReviewEvidence(evidence) : undefined)
            : await diagnosisPackage(row, markdown, evidence);
          await savePreparedPackage(pkg);
          created++;
        } catch (error) {
          failed.push('#' + row.ids.join(' + #') + ': ' + error.message);
        }
      }
      for (const row of rows.filter(row => row.key.startsWith('split/') && selected(row.key.slice('split/'.length)))) {
        if (ticket !== renderTicket || !section.isConnected) break;
        try {
          const captured = await openSplitCase(row.record, { acceptedDigest: row.acceptedDigest });
          const id = captured.data.caseSha256;
          captured.data.interactions = byKey.get('split-discovery/' + id)?.value ?? { state: 'pending', findings: [] };
          if (row.imported) captured.data.imported = true;
          const draft = byKey.get('split-draft/' + id)?.value ?? {};
          message.textContent = 'Preparing split #' + row.proposal;
          const pkg = await prepareSplitReview(captured, draft, { template });
          if (ticket !== renderTicket || !section.isConnected) break;
          if (!byKey.has(pkg.key)) {
            await writeCaseRows(pkg);
            created++;
          }
        } catch (error) {
          failed.push('Split #' + row.proposal + ': ' + error.message);
        }
      }
      for (const row of rows.filter(row => row.key.startsWith('administration/') && selected(row.record.caseSha256))) {
        if (ticket !== renderTicket || !section.isConnected) break;
        try {
          const { data, draft } = await restoreAdministration(row, rows);
          message.textContent = 'Preparing administration review #' + row.proposal;
          const pkg = await prepareAdministration(data, draft, template);
          if (ticket !== renderTicket || !section.isConnected) break;
          if (!byKey.has(pkg.key)) {
            await writeCaseRows(pkg);
            created++;
          }
        } catch (error) { failed.push('Administration #' + row.proposal + ': ' + error.message); }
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
          const complete = assignmentComplete(coverage);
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
