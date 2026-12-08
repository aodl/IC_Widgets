import { Principal } from '@icp-sdk/core/principal';
import { administrationImportedContext, administrationKeys, administrationMarkdown, administrationNodes, administrationPortableRecord, administrationPublicationOptions, administrationSourceNotes, administrationSummary, date, lifecycleText, openAdministration,
  prepareAdministration, relatedReasons, relatedSummary, retainAdministration,
  retainAdministrationRelationships, restoreAdministration, verifyAdministrationImport } from './administration-review.js';
import { dashboardLink } from './dashboard.js';
import { onDemandRequest } from './on-demand-request.js';
import { publicationSettingsChanged } from './publication-preparation.js';
import { renderPublicationPreview } from './review-export.js';
import { readCases, writeCaseRows, writeCaseRowsIf } from './review-case-store.js';
import { sha256 } from './review-case.js';
import { action, el, option, saveFile, styled, table } from './view.js';

const encoder = new TextEncoder();
const prefix = 'administration/';
const savedKey = data => administrationKeys(data.record.caseSha256).case;
const draftKey = data => administrationKeys(data.record.caseSha256).draft;
const relationshipKey = data => administrationKeys(data.record.caseSha256).relationships;

function principalList(value, limit, label) {
  const input = value.trim().split(/[\s,]+/).filter(Boolean);
  if (input.length > limit || new Set(input).size !== input.length) throw new Error('Use up to ' + limit + ' distinct ' + label + '.');
  return input.map(text => {
    try { return Principal.fromText(text); }
    catch { throw new Error('Invalid principal in ' + label + '.'); }
  });
}

export function mountAdministration(call, { local, exit, returnToConnected, savedCasesChanged }) {
  const proposal = Object.assign(el('input'), { inputMode: 'numeric', maxLength: 21 });
  const predecessor = Object.assign(el('input'), { maxLength: 64 });
  const operators = Object.assign(el('textarea'), { rows: 2, maxLength: 600 });
  const nodes = Object.assign(el('textarea'), { rows: 2, maxLength: 850 });
  const inspect = action('Inspect proposal', () => run(capture));
  inspect.classList.add('primary');
  const fields = styled('div', 'controls', el('label', 'Proposal ID', proposal), inspect);
  const inputs = el('details', el('summary', 'Predecessor and selected records'),
    el('p', 'Check up to eight operator principals and twelve node principals. Use spaces or commas between IDs.'),
    el('label', 'Predecessor provider principal', predecessor), el('label', 'Operator principals', operators), el('label', 'Node principals', nodes));
  const saved = el('select');
  const portable = Object.assign(el('input'), { type: 'file', accept: '.json,application/json' });
  const retained = el('details', el('summary', 'Saved provider and operator reviews'), el('label', 'Saved review', saved),
    el('label', 'Import portable case JSON', portable), el('p', 'Use the JSON from Download portable case.'));
  const returnLive = action('Return to live review', () => {
    if (returnToConnected?.()) return;
    reset();
    proposal.focus();
  });
  const status = styled('p', 'status');
  status.setAttribute('role', 'status');
  const content = el('div');
  const section = styled('section', 'detail-section split-review administration-review',
    el('h2', 'Provider and operator review'), action('Back to reviewing views', exit), retained,
    fields, inputs, returnLive, status, content);
  let generation = 0;
  let stopped = false;
  let capturing = false;
  let savedActive = false;
  let updatePublication;
  const publicationChanged = event => updatePublication?.(event.detail);
  document.addEventListener(publicationSettingsChanged, publicationChanged);

  async function refresh() {
    const rows = await readCases();
    if (stopped) return rows;
    const selected = saved.value;
    saved.replaceChildren(Object.assign(el('option', 'Choose a saved review'), { value: '' }),
      ...rows.filter(row => row.key.startsWith(prefix)).sort((a, b) => b.savedAt - a.savedAt).map(row =>
        Object.assign(el('option', '#' + row.proposal + (row.registry ? ' · Registry ' + row.registry : ' · proposal observation')
          + ' · ' + row.record.caseSha256.slice(0, 8)), { value: row.key })));
    saved.value = selected;
    return rows;
  }

  async function run(task) {
    const initial = generation;
    try { await task(); }
    catch (error) { if (!stopped && generation === initial) status.textContent = error.message; }
  }

  function reset(historical = false) {
    generation++;
    savedActive = historical;
    updatePublication = undefined;
    capturing = false;
    inspect.disabled = false;
    fields.hidden = inputs.hidden = historical;
    returnLive.hidden = !historical;
    if (!historical) saved.value = '';
    status.textContent = historical ? '' : 'Enter a proposal to review provider registration, removal or an operator update.';
    content.replaceChildren();
    if (historical) retained.before(returnLive, status, content);
    else section.append(retained, fields, inputs, returnLive, status, content);
    return generation;
  }

  const current = token => !stopped && token === generation && section.isConnected;
  for (const field of [proposal, predecessor, operators, nodes]) {
    field.addEventListener('input', () => reset());
  }
  proposal.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); void run(capture); }
  });

  function captureInput() {
    const id = proposal.value.trim().replace(/^#/, '');
    if (!/^[1-9][0-9]{0,19}$/.test(id) || BigInt(id) > 0xffffffffffffffffn) throw new Error('Enter a valid proposal ID.');
    return { proposal: BigInt(id), predecessor: principalList(predecessor.value, 1, 'predecessor providers'),
      operators: principalList(operators.value, 8, 'operators'), nodes: principalList(nodes.value, 12, 'nodes') };
  }

  async function save(data, active, { imported = false, importContext, validatedAt, savedAt = Date.now() } = {}) {
    const bytes = encoder.encode(data.record.body).length + (importContext ? encoder.encode(JSON.stringify(importContext)).length : 0);
    if (bytes > 8 * 1024 * 1024 - 32768 || importContext?.validationTimes.length > 191 ||
        importContext?.uncheckedCurrent.length > 192 || importContext?.uncheckedHistory.length > 192) {
      throw new Error('The combined administration evidence exceeds the portable case limit.');
    }
    await writeCaseRowsIf(active, { key: savedKey(data), record: data.record, proposal: data.id, registry: data.pin,
      imported, validation: data.record.caseSha256, importContext, validatedAt, savedAt,
      bytes });
    savedCasesChanged?.();
  }

  async function validateImport(data, token) {
    status.textContent = 'Validating the retained bytes with Reviewer. Historical sources are not queried.';
    try {
      await verifyAdministrationImport(data, bytes => call(() => current(token), client => client.validate_administration_observation(bytes)));
    } catch (error) {
      throw new Error('Portable administration validation failed. ' + error.message);
    }
  }

  async function openSaved(row, token) {
    const data = await openAdministration(row.record);
    if (!current(token)) return;
    if (row.imported && row.validation !== data.record.caseSha256) {
      await validateImport(data, token);
      if (!current(token)) return;
      await writeCaseRowsIf(() => current(token), { ...row, validation: data.record.caseSha256, validatedAt: new Date().toISOString() });
    }
    if (current(token)) await show(data, token, true);
  }

  async function capture() {
    if (capturing) return;
    const selected = captureInput();
    const token = reset();
    const active = () => current(token);
    capturing = inspect.disabled = true;
    status.textContent = 'Capturing the proposal and checking the source observations.';
    try {
      const reply = await onDemandRequest(call, active, client => client.observe_administration(selected), () => {
        if (active()) status.textContent = 'Reviewer is busy. Waiting for a short bounded retry.';
      });
      if (!active()) return;
      const data = await retainAdministration(reply, Boolean(local));
      if (!active()) return;
      await save(data, active);
      if (!active()) return;
      await show(data, token, false);
    } catch (error) {
      if (active()) status.textContent = error.message + ' You can retry using the selected proposal.';
    } finally {
      if (active()) capturing = inspect.disabled = false;
    }
  }

  async function show(data, token, historical) {
    const active = () => current(token);
    const rows = await refresh();
    if (!active()) return;
    const lookup = key => rows.find(row => row.key === key);
    const savedRow = lookup(savedKey(data));
    const { draft } = await restoreAdministration(savedRow, rows, data);
    let template = lookup('publication')?.value?.template;
    if (!active()) return;
    if (historical) { retained.open = true; saved.value = savedKey(data); }
    const summary = administrationSummary(data);
    status.textContent = (historical ? 'Saved review' : 'Source observation retained') + ' · #' + data.id
      + (data.pin ? ' · Registry ' + data.pin : '') + (data.row.accepted ? ' · Accepted before-state' : ' · Incomplete or invalid before-state');
    const proposer = styled('div', 'markdown-preview');
    renderPublicationPreview(proposer, data.row.initial.summary);
    const details = el('details', el('summary', 'Proposal text and source times'),
      el('p', option(data.row.initial.title) ?? ''), proposer,
      el('p', 'Interpretation ' + data.row.interpretation), el('p', data.actionIdentity),
      data.validatedAt && el('p', 'Local internal validation · ' + data.validatedAt),
      ...(data.importContext?.validationTimes ?? []).map(time => el('p', 'Retained prior validation time · ' + time)));
    const heading = Object.assign(el('h3', dashboardLink('proposal', data.id, '#' + data.id), ' · ', lifecycleText(data.row.initial.status)), { tabIndex: -1 });
    content.append(heading,
      el('p', summary.direct), ...administrationSourceNotes(data).map(text => el('p', text)));
    const uncheckedCount = (data.importContext?.uncheckedCurrent.length ?? Number(Boolean(data.unverifiedRelationships))) +
      (data.importContext?.uncheckedHistory.length ?? 0);
    if (uncheckedCount) content.append(el('p', uncheckedCount + ' imported relationship ' +
      (uncheckedCount === 1 ? 'attachment retained for reference. Its findings remain unchecked.'
        : 'attachments retained for reference. Their findings remain unchecked.')));
    if (summary.instruction.length) content.append(el('h4', 'Proposed instruction'), table(['Field', 'Requested'], summary.instruction));
    if (summary.fields.length) content.append(table(['Field', 'Observed', 'Proposed'], summary.fields.map(([label, before, after]) =>
      [label, before === after ? before : el('del', before), before === after ? after : el('ins', after)])));
    if (summary.operators.length) content.append(el('h4', 'Selected operator records'),
      table(['Operator', 'Data centre', 'Observed provider'], summary.operators.map(item =>
        [el('details', el('summary', item.id.slice(0, 11) + '…'), item.id), item.centre || 'Unresolved',
          item.provider ? dashboardLink('provider', item.provider, item.provider.slice(0, 11) + '…') : item.state])));
    const coverageNotes = el('ul');
    content.append(coverageNotes, details);

    const relatedSection = el('div');
    function renderRelated() {
      coverageNotes.replaceChildren(...administrationSummary(data).notes.map(note => el('li', note)));
      const related = data.related;
      if (!related) {
        relatedSection.replaceChildren(el('p', 'Selected nodes and related open proposals have not been checked.'));
        return;
      }
      const nodes = administrationNodes(data);
      relatedSection.replaceChildren(...[...relatedSummary(related).map(text => el('p', text)),
        el('p', 'Lifecycle at the later relationship observation · ' + lifecycleText(related.lifecycle.status)),
        el('details', el('summary', 'Relationship check details'), ...relatedSummary(related, true).map(text => el('p', text))),
        nodes.length ? el('details', el('summary', 'Selected node records and roles'),
          table(['Node', 'Registry record', 'Observed operator', 'Pinned assignment'], nodes.map(node =>
            [node.id, node.record, node.operator ?? 'Unresolved', node.assignment]))) : null,
        el('ul', related.proposals.map(row => el('li', dashboardLink('proposal', String(row.proposal), '#' + row.proposal),
          ' · ' + lifecycleText(row.status) + ' · ' + relatedReasons(row, data).join(' / ')))),
        data.earlierRelated.length ? el('details', el('summary', 'Earlier relationship observations'),
          ...data.earlierRelated.flatMap(item => [el('p', date(item.observedAt)),
            el('ul', item.proposals.map(row => el('li', '#' + row.proposal + ' · ' + relatedReasons(row, data).join(' / '))))])) : null].filter(Boolean));
    }
    renderRelated();
    const operationStatus = styled('p', 'status');
    operationStatus.setAttribute('role', 'status');
    const operate = async (button, fn) => {
      if (button.disabled) return;
      button.disabled = true;
      try { await fn(); }
      catch (error) { if (active()) operationStatus.textContent = error.message; }
      finally { if (active()) button.disabled = false; }
    };
    let reviewRevision = 0;
    const check = action('Check selected nodes and related proposals', () => operate(check, async () => {
      operationStatus.textContent = 'Checking the original Registry pin and open or adopted proposals.';
      const binding = { selection: data.row.selection, registry: BigInt(data.pin), identity: data.row.initial.identity };
      const reply = await onDemandRequest(call, active, client => client.check_administration_relationships(binding), () => {
        if (active()) operationStatus.textContent = 'Reviewer is busy. Waiting for a short bounded retry.';
      });
      if (!active()) return;
      const related = await retainAdministrationRelationships(data, reply);
      if (!active()) return;
      const previous = data.related;
      const older = [];
      if (previous && previous.wire !== related.wire) {
        const digest = await sha256(encoder.encode(previous.wire));
        older.push({ key: relationshipKey(data) + '/' + digest, value: previous.wire, bytes: previous.wire.length, observedLocally: true });
      }
      if (!active()) return;
      await writeCaseRowsIf(active, { key: relationshipKey(data), value: related.wire, bytes: related.wire.length, observedLocally: true }, ...older);
      if (!active()) return;
      if (older.length) data.earlierRelated.push(previous);
      data.related = related;
      renderRelated();
      drawPreview();
      operationStatus.textContent = 'Relationship observation retained.';
    }));
    content.append(el('h4', 'Related proposals'));
    if (data.pin && data.row.accepted) content.append(check);
    content.append(relatedSection);

    const generated = Object.assign(el('textarea'), { readOnly: true, rows: 8 });
    const generatedLabel = el('label', 'Generated Markdown', generated);
    generatedLabel.hidden = true;
    const preview = styled('article', 'markdown-preview');
    const previewError = styled('p', 'status');
    previewError.setAttribute('role', 'status');
    const prepare = action('Prepare and retain ZIP', () => operate(prepare, async () => {
      const revision = reviewRevision;
      const row = await prepareAdministration(data, { ...draft }, template);
      if (!active() || revision !== reviewRevision) return;
      const existing = packageRows(await readCases());
      if (!active() || revision !== reviewRevision) return;
      if (!existing.some(item => item.key === row.key)) await writeCaseRowsIf(() => active() && revision === reviewRevision, row);
      if (!active()) return;
      savedCasesChanged?.();
      renderPackages(packageRows(await readCases()));
      if (active()) operationStatus.textContent = 'Package prepared and retained · ' + row.revision.slice(0, 12);
    }));
    function updateDraft() {
      drawPreview();
      const value = { ...draft };
      const bytes = encoder.encode(JSON.stringify(value)).length;
      void writeCaseRows({ key: draftKey(data), value, bytes }).catch(error => {
        if (active()) operationStatus.textContent = error.message;
      });
    }
    function inputFor(key, label) {
      const input = key === 'vote' || key === 'attribution' ? el('input') : Object.assign(el('textarea'), { rows: 3 });
      input.value = draft[key] ?? '';
      input.maxLength = key === 'footer' ? 12000 : 2000;
      input.addEventListener('input', () => {
        draft[key] = input.value;
        updateDraft();
      });
      return el('label', label, input);
    }
    function optionalBlock(key, label, ...fields) {
      const modeKey = key + 'Mode';
      const mode = el('select', [['default', 'Use saved default'], ['custom', 'Customize'], ['omit', 'Omit']]
        .map(([value, text]) => Object.assign(el('option', text), { value })));
      const effective = styled('pre', 'publication-default');
      const custom = el('div', fields);
      const block = el('fieldset', el('legend', label), el('label', label + ' setting', mode), effective, custom);
      mode.addEventListener('change', () => {
        draft[modeKey] = mode.value;
        updateDraft();
      });
      return { block, mode, effective, custom };
    }
    const attribution = optionalBlock('attribution', 'Attribution', inputFor('attribution', 'Reviewer attribution'),
      inputFor('attributionLinks', 'Attribution links (Label | Dashboard neuron URL)'));
    const footer = optionalBlock('footer', 'Footer', inputFor('footer', 'Footer Markdown'));
    function drawPreview() {
      reviewRevision++;
      if (!generatedLabel.hidden) operationStatus.textContent = 'Review changed. Use Copy review Markdown again.';
      generatedLabel.hidden = true;
      generated.value = '';
      try {
        const effective = administrationPublicationOptions(draft, template);
        attribution.mode.value = effective.attributionMode;
        footer.mode.value = effective.footerMode;
        for (const [block, value] of [[attribution, [effective.template.attribution, effective.template.neuronLinks].filter(Boolean).join('\n')],
          [footer, effective.template.footer]]) {
          block.custom.hidden = block.mode.value !== 'custom';
          block.effective.textContent = block.mode.value === 'omit' ? 'Omitted from the review.'
            : (block.mode.value === 'default' ? 'Saved default' : 'Current custom value') + (value ? '\n' + value : ' · empty');
        }
        previewError.textContent = '';
        renderPublicationPreview(preview, administrationMarkdown(data, draft, template));
      } catch (error) {
        preview.replaceChildren();
        previewError.textContent = error.message;
      }
    }
    const packages = el('div');
    function renderPackages(items) {
      packages.replaceChildren(...items.map(row => action('Download prepared ZIP ' + row.revision.slice(0, 12), () => {
        if (active()) saveFile('administration-' + data.id + '-' + row.revision.slice(0, 12) + '.zip', row.zip, 'application/zip');
      })));
    }
    const packageRows = items => items.filter(row => row.key.startsWith('administration-package/' + data.record.caseSha256 + '/'))
      .sort((a, b) => b.preparedAt - a.preparedAt);
    renderPackages(packageRows(rows));
    const copy = action('Copy review Markdown', () => operate(copy, async () => {
      const revision = reviewRevision;
      const markdown = administrationMarkdown(data, draft, template);
      try {
        await navigator.clipboard.writeText(markdown);
        if (active() && revision === reviewRevision) operationStatus.textContent = 'Review Markdown copied.';
      } catch {
        if (!active() || revision !== reviewRevision) return;
        generatedLabel.hidden = false;
        generated.value = markdown;
        generated.focus();
        generated.select();
        operationStatus.textContent = 'Review Markdown selected for manual copying. Press Ctrl+C or Command+C, or use the browser’s Copy command.';
      }
    }));
    const exportCase = action('Download portable case', () => {
      if (!active()) return;
      const evidence = JSON.stringify(administrationPortableRecord(data));
      saveFile('administration-' + data.id + '.json', evidence, 'application/json');
    });
    content.append(el('h4', 'Review draft'), inputFor('vote', 'Vote'), inputFor('summary', 'Reviewer summary'),
      attribution.block, footer.block, el('h4', 'Publication preview'), previewError, preview,
      styled('div', 'controls', prepare, copy, exportCase), generatedLabel, packages, operationStatus);
    updatePublication = value => { template = value; drawPreview(); };
    drawPreview();
    if (historical) heading.focus();
  }

  saved.addEventListener('change', () => {
    const key = saved.value;
    if (!key) { reset(); return; }
    const token = reset(true);
    void run(async () => {
      const row = (await readCases()).find(item => item.key === key);
      if (!row || !current(token)) return;
      await openSaved(row, token);
    });
  });
  portable.addEventListener('change', () => {
    const file = portable.files[0];
    portable.value = '';
    if (!file) return;
    void importRecord(async () => {
      if (file.size > 8 * 1024 * 1024) throw new Error('This portable case exceeds the file size limit.');
      return JSON.parse(await file.text());
    });
  });
  function importRecord(read) {
    const token = reset(true);
    return run(async () => {
      const record = await read();
      const data = await openAdministration(record);
      if (!current(token)) return;
      const currentContext = await administrationImportedContext(data, record);
      if (!current(token)) return;
      const existing = (await readCases()).find(row => row.key === savedKey(data));
      if (!current(token)) return;
      const previous = existing?.importContext;
      if (previous?.recordedSource && currentContext.recordedSource &&
          JSON.stringify(previous.recordedSource) !== JSON.stringify(currentContext.recordedSource)) {
        throw new Error('The imported provenance conflicts with the retained description.');
      }
      const uncheckedCurrent = [...new Set([...(previous?.uncheckedCurrent ?? []),
        ...[existing?.unverifiedRelationships].filter(Boolean), ...currentContext.uncheckedCurrent])];
      const importContext = { ...currentContext, uncheckedCurrent, recordedSource: previous?.recordedSource ?? currentContext.recordedSource,
        uncheckedHistory: [...new Set([...(previous?.uncheckedHistory ?? []), ...currentContext.uncheckedHistory])],
        validationTimes: [...new Set([...(previous?.validationTimes ?? []), ...currentContext.validationTimes])] };
      let validatedAt = existing?.validatedAt;
      if (!existing || existing.imported && existing.validation !== data.record.caseSha256) {
        await validateImport(data, token);
        validatedAt = new Date().toISOString();
      }
      if (!current(token)) return;
      data.record = { body: record.body, caseSha256: record.caseSha256 };
      await save(data, () => current(token), { imported: existing?.imported ?? true, importContext, validatedAt, savedAt: existing?.savedAt });
      if (current(token)) await show(data, token, true);
    });
  }
  reset();
  void run(refresh);
  return { section, isSaved: () => savedActive, importRecord,
    inspect(id) { proposal.value = id; return run(capture); },
    open(row) { const token = reset(true); return run(() => openSaved(row, token)); },
    stop() { stopped = true; generation++; document.removeEventListener(publicationSettingsChanged, publicationChanged); } };
}
