import { pendingVote, summaryPrompt } from './review-drafts.js';
import { reviewCheckSummary } from './review-checks.js';
import { result } from './client.js';
import { splitMapProfile } from './composed-scope.js';
import { metrics } from './detail-model.js';
import { topologyComparison } from './topology-comparison.js';
import { nodeMap } from './map-interaction.js';
import { onDemandBusy, onDemandRequest } from './on-demand-request.js';
import { dashboardLink } from './dashboard.js';
import { publicationReview, recordSplitPublication } from './publication-preparation.js';
import { sha256 } from './review-case.js';
import { deleteCaseRow, readCases, writeCaseRows } from './review-case-store.js';
import { openSplitCase, saveableSplitCase } from './split-case.js';
import { prepareSplitReview, splitConfiguration, splitFindingText, splitForumMarkdown, splitMapName, splitPng, splitReplayMap, splitReplayMarkdown } from './split-replay.js';
import { action, el, hex, saveFile, styled, table } from './view.js';

const children = [['remaining', 'Remaining subnet'], ['destination', 'New subnet']];
const encoder = new TextEncoder();
const id = /^[1-9][0-9]{0,19}$/;
const maxId = 0xffffffffffffffffn;
const validId = value => id.test(value) && BigInt(value) <= maxId;

export function splitScenes(data) {
  if (!data?.comparison) return Object.fromEntries(children.map(([key]) => [key, { kind: 'waiting',
    message: 'Select an accepted split comparison.' }]));
  return Object.fromEntries(children.map(([key, title]) => [key, {
    kind: 'ready', profile: splitMapProfile, revision: data.caseSha256 + '/' + key,
    value: JSON.parse(JSON.stringify({ caseSha256: data.caseSha256, result: key, basis: data.basis, kind: 'existing',
      registryVersion: data.pin, label: title + ' · ' + data.basis + ' parent '
        + data.comparison.parent.count + ' → result ' + data.comparison[key].metrics.count,
      members: data.comparison[key].members, countries: { groups: [], shades: {}, note: 'Registered result locations.' } })),
  }]));
}

export function mountSplitInspector(call, { local = false, embedded = false, onSaved, returnToConnected } = {}) {
  const canCapture = typeof call === 'function';
  const proposal = Object.assign(el('input'), { inputMode: 'numeric', maxLength: 20 });
  const preparation = Object.assign(el('input'), { placeholder: 'Optional, in execution order', maxLength: 64 });
  const inspectButton = action('Inspect split', inspect);
  inspectButton.classList.add('primary');
  // Embedded widgets run without permission to submit forms.
  const fields = styled('div', 'controls', el('label', 'Split proposal ID', proposal),
    el('label', 'Preparatory proposal IDs', preparation), inspectButton);
  const selectionHint = el('p', 'Enter only preparations that still need to execute, in order. Completed changes belong to the observed parent.');
  fields.addEventListener('keydown', event => {
    if (event.key === 'Enter' && [proposal, preparation].includes(event.target) && !event.isComposing) {
      event.preventDefault();
      void inspect();
    }
  });
  const saved = el('select', Object.assign(el('option', 'Choose a saved split'), { value: '' }));
  saved.setAttribute('aria-label', 'Saved split');
  const portable = Object.assign(el('input'), { type: 'file', accept: '.json,application/json' });
  const retained = el('details', el('summary', 'Saved split reviews'), el('label', 'Saved split', saved),
    el('label', 'Import portable case JSON', portable), el('p', 'Use the JSON from Download portable split case.'));
  retained.hidden = !canCapture;
  const returnLive = action('Return to live review', () => {
    if (returnToConnected?.()) return;
    reset('Enter a Subnet Split proposal ID.');
    proposal.focus();
  });
  returnLive.hidden = true;
  const status = styled('p', 'status', 'Enter a Subnet Split proposal ID.');
  status.setAttribute('role', 'status');
  const elapsed = styled('p', 'muted');
  elapsed.hidden = true;
  const content = el('div');
  const section = styled('section', 'detail-section split-review', el('h2', 'Subnet Split Review'), retained,
    fields, selectionHint, returnLive, status, elapsed, content);
  let generation = 0, publish, current, template, timer;
  const activeMaps = [];
  const drafts = new Map();

  async function refresh() {
    const rows = await readCases();
    const selected = saved.value;
    saved.replaceChildren(Object.assign(el('option', 'Choose a saved split'), { value: '' }));
    for (const row of rows.filter(row => row.key.startsWith('split/'))) {
      saved.append(Object.assign(el('option', '#' + row.proposal + ' · Registry ' + row.registry + ' · ' + row.basis), { value: row.key }));
    }
    saved.value = selected;
    template = rows.find(row => row.key === 'publication')?.value?.template;
    return rows;
  }

  function finishWaiting() {
    clearInterval(timer);
    timer = undefined;
    inspectButton.disabled = false;
    elapsed.hidden = true;
  }

  function reset(message, historical = false) {
    generation++;
    finishWaiting();
    current = undefined;
    fields.hidden = selectionHint.hidden = historical || !canCapture;
    returnLive.hidden = !historical || !canCapture;
    if (!historical) saved.value = '';
    for (const map of activeMaps.splice(0)) map.dispose();
    content.replaceChildren();
    publish?.(splitScenes());
    status.textContent = message;
    return generation;
  }

  fields.addEventListener('input', () => {
    if (timer !== undefined) reset('Selection changed. Inspect the updated proposal when ready.');
  });

  function save(captured, imported = false) {
    const { record, data } = captured;
    return writeCaseRows({ key: 'split/' + data.caseSha256, proposal: data.id, registry: data.pin,
      basis: data.basis, record, acceptedDigest: record.caseSha256, imported, bytes: encoder.encode(record.body).length });
  }

  function show(captured, token, historical, draft = {}, imported = false, rows = [], prepared = false) {
    const { data, record } = captured;
    if (generation !== token) return;
    current = data;
    if (historical) saved.value = 'split/' + data.caseSha256;
    const active = () => generation === token && section.isConnected;
    status.textContent = (prepared ? 'Certified prepared split' : historical ? 'Saved split' : 'Accepted split observation')
      + ' · #' + data.id + ' · Registry ' + data.pin;
    publish?.(splitScenes(data));
    const basis = el('p', 'Observed parent · ' + data.observedParent.length + ' nodes'
      + (data.observedPartitionFindings.length ? ' · membership requirements for this split were not met.' : '.'));
    const findings = [...data.partitionFindings, ...data.prerequisiteFindings];
    const heading = Object.assign(el('h3', dashboardLink('proposal', data.id, '#' + data.id), ' · ',
      data.observedLifecycle === 1 ? 'Open at capture' : 'Adopted at capture'), { tabIndex: -1 });
    content.append(heading,
    el('p', 'Source subnet ', dashboardLink('subnet', data.source)), basis);
    if (data.synthetic) content.append(el('p', 'Synthetic source fixture.'));
    if (imported) {
      data.imported = true;
      content.append(el('p', 'Imported split evidence. Content checks passed. Source authentication was not repeated.'));
    }
    if (historical) heading.focus();
    if (data.comparison) {
      const { parent, remaining, destination } = data.comparison;
      content.append(el('p', el('strong', (data.basis === 'projected' ? 'After the specified preparations' : 'Observed comparison')
        + ' · ' + parent.count + ' → ' + remaining.metrics.count + ' remaining + ' + destination.metrics.count
        + ' new subnet members. '), 'The membership partition is valid on this basis. Execution depends on the other prerequisites.'));
    }
    if (data.projectedStages.length) {
      content.append(el('ol', data.projectedStages.map(row => el('li',
        dashboardLink('proposal', row.id, '#' + row.id), ' · ' + row.members.length + ' nodes'))));
    }
    if (data.observedPartitionFindings.length && data.comparison)
      content.append(el('details', el('summary', 'Observed parent findings'),
        el('ul', data.observedPartitionFindings.map(value => el('li', splitFindingText(value))))));
    if (findings.length) content.append(el('ul', findings.map(value => el('li', splitFindingText(value)))));
    if (!data.comparison) content.append(el('p', 'The retained evidence does not yield a valid two-result comparison.'));
    content.append(el('details', el('summary', 'Source configuration and inheritance'),
      splitConfiguration(data).map(line => el('p', line))));
    const technical = el('details', el('summary', 'Technical evidence'),
      el('p', data.sourceUsage.calls + ' source calls'
        + (data.sourceUsage.sourceBytes === undefined ? '.' : ' · ' + data.sourceUsage.sourceBytes + ' source reply bytes.')),
      el('p', 'Executable SHA-256 ' + data.payloadSha256),
      action('Download portable split case', () => saveFile('proposal-' + data.id + '-split-case.json', JSON.stringify(record), 'application/json')));
    const localCase = rows.find(row => row.key === 'split/' + data.caseSha256);
    if (prepared && !localCase) {
      const retain = action('Retain split case', async () => {
        retain.disabled = true;
        try {
          await save(captured);
          await onSaved?.();
          if (active()) retain.replaceWith(el('p', 'Split case saved in this browser.'));
        } catch { if (active()) status.textContent = 'The browser could not save this split case.'; }
        finally { if (active()) retain.disabled = false; }
      });
      content.append(retain);
    }
    if (localCase) technical.append(action('Delete local split case and its packages', async () => {
      if (!active() || !globalThis.confirm('Delete this split case, draft and its prepared packages from this browser?')) return;
      try {
        const stored = await readCases();
        if (!active()) return;
        await deleteCaseRow(localCase.key, 'split-draft/' + data.caseSha256, 'split-discovery/' + data.caseSha256,
          ...stored.filter(row => row.key.startsWith('split-package/' + data.caseSha256 + '/')).map(row => row.key));
        drafts.delete(data.caseSha256);
        if (active()) reset('Local split case and its packages were deleted.');
        await refresh();
        await onSaved?.();
      } catch (error) { if (active()) status.textContent = error.message; }
    }));
    const discoveryKey = 'split-discovery/' + data.caseSha256;
    data.interactions = rows.find(row => row.key === discoveryKey)?.value
      ?? { state: 'pending', findings: [] };
    const discoveryStatus = el('p', data.interactions.overview ?? 'Related proposals have not been checked.');
    const discoveryCoverage = el('ul');
    const updateCoverage = () => {
      discoveryCoverage.replaceChildren(...(data.interactions.observations ?? []).map(text => el('li', text)));
      discoveryCoverage.hidden = !discoveryCoverage.childElementCount;
    };
    updateCoverage();
    const discover = action('Check related open proposals', () => operate(async () => {
      discover.disabled = true;
      try {
        const reply = await call(active, client => client.subnet_activity([BigInt(data.id)], []));
        if (!active()) return;
        const response = result(reply);
        if ('Err' in response.outcome) throw new Error('No new related-proposal observation was accepted.');
        const [instructions] = response.outcome.Ok.requested_instructions ?? [];
        if (!instructions?.some(([id, functionId, hash]) => String(id) === data.id
            && functionId === 56 && hex(hash) === data.payloadSha256)) {
          throw new Error('Discovery did not match the retained split executable.');
        }
        const checks = reviewCheckSummary([], undefined, { response }, data.source).interactions;
        // Keep earlier findings even when a newer bounded scan is incomplete.
        if (checks.state === 'incomplete' && data.interactions.findings.length) {
          const observed = new Set(checks.findings.map(row => row.text));
          checks.findings.push(...data.interactions.findings.filter(row => !observed.has(row.text)));
        }
        await writeCaseRows({ key: discoveryKey, value: checks, bytes: encoder.encode(JSON.stringify(checks)).length });
        if (!active()) return;
        data.interactions = checks;
        discoveryStatus.textContent = checks.overview;
        updateCoverage();
        redraw();
      } catch (error) {
        if (!active()) return;
        const earlier = data.interactions;
        const stale = earlier.observedAt ? { ...earlier, state: 'stale',
          overview: 'Related-proposal refresh failed. Showing the earlier observation from ' + earlier.observedAt + '.' }
          : { state: 'unavailable', findings: [], overview: 'Related-proposal search is unavailable.' };
        data.interactions = stale;
        discoveryStatus.textContent = stale.overview;
        updateCoverage();
        redraw();
        await writeCaseRows({ key: discoveryKey, value: stale, bytes: encoder.encode(JSON.stringify(stale)).length });
        throw error;
      } finally { if (active()) discover.disabled = false; }
    }));
    content.append(el('h3', 'Related open proposals'),
      el('p', 'Registry ' + data.pin + ' · ' + data.basis + ' basis'), canCapture ? discover : null, discoveryStatus, discoveryCoverage,
      technical);

    const maps = new Map();
    if (data.comparison) {
      const { parent, remaining, destination } = data.comparison;
      const states = [parent, remaining.metrics, destination.metrics];
      const dimensionRow = (label, key, project) => [label, ...states.map(state => project(state.dimensions.find(row => row.dimension === key), state))];
      const measure = item => item?.coefficient === undefined ? 'Unavailable'
        : item.coefficient + ' / ' + item.threshold;
      const distance = value => value == null ? 'Unavailable' : (value / 1000).toFixed(0) + ' km';
      const headers = ['Registered measure', 'Parent', 'Remaining', 'New subnet'];
      const dimensions = states[0].dimensions.map(row => row.dimension);
      content.append(el('details', el('summary', 'Compare decentralisation and geography'),
        el('p', 'Scroll the table horizontally on narrow screens to see both results.'),
        table(headers, [
          ['Nodes', ...states.map(state => state.count)],
          ...dimensions.flatMap(key => {
            const group = metrics[key].label;
            return [
              dimensionRow(group + ' · distinct groups', key, row => (row.unknown ? '≥' : '') + row.distinct),
              dimensionRow(group + ' · largest group', key, row => row.largest === undefined ? 'Unavailable' : (row.unknown ? '≥' : '') + row.largest),
              dimensionRow(group + ' · largest share', key, (row, state) => row.largest === undefined || !state.count
                ? 'Unavailable' : (row.unknown ? '≥' : '') + Math.round(row.largest * 100 / state.count) + '%'),
              dimensionRow(group + ' · unknown members', key, row => row.unknown),
              dimensionRow(group + ' · descriptive coefficient / maximum', key, row => row.unknown ? 'Unavailable' : measure(row.descriptive)),
              dimensionRow(group + ' · consensus coefficient / maximum', key, row => row.unknown ? 'Unavailable' : measure(row.consensus)),
            ];
          }),
          ['Registered coordinate coverage', ...states.map(state => state.distances.known + ' / ' + state.count)],
          ['Registered distance pairs', ...states.map(state => state.distances.pairs + ' / ' + state.distances.possiblePairs)],
          ['Minimum distance', ...states.map(state => distance(state.distances.minimumMetres))],
          ['Mean distance', ...states.map(state => distance(state.distances.meanMetres))],
          ['Maximum distance', ...states.map(state => distance(state.distances.maximumMetres))],
        ])));
      for (const [key, title] of children) {
        const child = data.comparison[key];
        const scene = splitScenes(data)[key];
        const interactive = embedded ? undefined : nodeMap({ existing: true, membershipLabel: 'Result members' });
        if (interactive) activeMaps.push(interactive);
        maps.set(key, {});
        interactive?.section.querySelector('[role="group"]').setAttribute('aria-label', title + ' · ' + data.basis + ' result map');
        const members = el('details', el('summary', 'Result roster'), el('ul', child.members.map(node => el('li',
          dashboardLink('node', node.id), node.dc ? ' · ' + node.dc : ''))));
        content.append(el('section', el('h3', title + ' · ' + child.metrics.count + ' nodes · ' + data.basis + ' basis'), interactive?.section, members,
          child.topology && topologyComparison(child.topology, title + ' compared with the accepted parent'),
          action('Download ' + title.toLowerCase() + ' PNG', () => operate(async () => {
            const bytes = await mapBytes(key);
            if (active()) saveFile(splitMapName(data, key), bytes, 'image/png');
          }))));
        interactive?.update({ key: scene.revision, members: child.members, countries: scene.value.countries });
      }
    }
    const mapBytes = key => {
      const map = maps.get(key);
      return map.bytes ??= splitPng(splitReplayMap(data, key)).catch(error => { map.bytes = undefined; throw error; });
    };
    const attribution = Object.assign(el('input'), { value: draft.attribution ?? '', maxLength: 2000 });
    const vote = Object.assign(el('input'), { value: draft.vote ?? pendingVote, maxLength: 2000 });
    const summary = Object.assign(el('textarea'), { value: draft.summary ?? '', placeholder: summaryPrompt, maxLength: 2000, rows: 3 });
    const markdown = Object.assign(el('textarea'), { readOnly: true, rows: 12 });
    markdown.setAttribute('aria-label', 'Generated Markdown');
    const editorStatus = el('p');
    editorStatus.setAttribute('role', 'status');

    function redraw() {
      markdown.value = publicationReview(splitReplayMarkdown, data, draft, template);
    }
    for (const [name, input] of Object.entries({ attribution, vote, summary })) input.addEventListener('input', () => {
      draft[name] = input.value;
      drafts.set(data.caseSha256, draft);
      redraw();
      const value = { ...draft };
      void writeCaseRows({ key: 'split-draft/' + data.caseSha256, value, bytes: encoder.encode(JSON.stringify(value)).length })
        .catch(error => { if (active()) editorStatus.textContent = error.message; });
    });
    async function operate(run) {
      try { await run(); }
      catch (error) { if (active()) editorStatus.textContent = error.message; }
    }
    const revisions = el('details', el('summary', 'Prepared revisions'));
    const previous = new Set();
    let latestPackage;
    const storedPublication = rows.find(row => row.key === 'publication')?.value?.ledger?.find(
      row => row.caseSha256 === data.caseSha256 && row.splitMaps);
    const forumReply = Object.assign(el('input'), { value: storedPublication?.forumReply ?? '' });
    const mapLinks = Object.fromEntries(children.map(([key]) => [
      key, Object.assign(el('input'), { value: storedPublication?.splitMaps[key]?.url ?? '' }),
    ]));
    const links = () => Object.fromEntries(Object.entries(mapLinks).map(([key, input]) => [key, input.value.trim()]));
    async function copy(text) {
      if (!active()) return;
      try {
        await navigator.clipboard.writeText(text);
        if (active()) editorStatus.textContent = 'Markdown copied.';
      } catch {
        if (active()) {
          markdown.value = text;
          markdown.focus();
          markdown.select();
          editorStatus.textContent = 'Markdown selected for manual copying.';
        }
      }
    }
    const recordPublication = data.comparison && el('details', el('summary', 'Forum and map links'),
      el('label', 'Forum reply URL', forumReply),
      el('label', 'Remaining subnet X post or photo URL', mapLinks.remaining),
      el('label', 'New subnet X post or photo URL', mapLinks.destination),
      action('Copy forum Markdown with map links', () => operate(() => copy(splitForumMarkdown(data,
        publicationReview(splitReplayMarkdown, data, draft, template), links())))),
      action('Save publication record', () => operate(async () => {
        if (!latestPackage?.manifest) throw new Error('Prepare the review package first to bind the two map digests.');
        await recordSplitPublication(data, forumReply.value.trim(), links(), JSON.parse(latestPackage.manifest));
        if (active()) editorStatus.textContent = 'Publication links saved.';
      })));

    const addRevision = row => {
      if (previous.has(row.key)) return;
      previous.add(row.key);
      if (row.manifest && (latestPackage?.preparedAt ?? -1) <= (row.preparedAt ?? 0)) latestPackage = row;
      const suffix = row.key.split('/').at(-1).slice(0, 12);
      const entry = el('div', action('Download revision ' + suffix,
        () => saveFile('proposal-' + data.id + '-split-' + suffix + '.zip', row.zip, 'application/zip')),
      action('Delete revision ' + suffix, () => operate(async () => {
        if (!active() || !globalThis.confirm('Delete this prepared revision from this browser?')) return;
        await deleteCaseRow(row.key);
        previous.delete(row.key);
        if (active()) entry.remove();
        if (latestPackage?.key === row.key) latestPackage = undefined;
      })));
      revisions.append(entry);
    };
    rows.filter(row => row.key.startsWith('split-package/' + data.caseSha256 + '/')).forEach(addRevision);
    redraw();
    content.append(el('h3', 'Prepare review'), el('label', 'Optional reviewer attribution', attribution),
      el('label', 'Vote', vote), el('label', 'Reviewer summary', summary),
      styled('div', 'actions', action('Copy Markdown', () => operate(() => copy(
        publicationReview(splitReplayMarkdown, data, draft, template)))),
      action('Download review package', event => operate(async () => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
          const row = await prepareSplitReview(captured, { ...draft }, { template, mapBytes });
          if (!active()) return;
          // Download remains available when shared storage is full.
          saveFile('proposal-' + data.id + '-split-' + data.pin + '-' + data.basis + '.zip', row.zip, 'application/zip');
          await writeCaseRows(row);
          if (active()) {
            latestPackage = row;
            addRevision(row);
            const suffix = row.key.split('/').at(-1).slice(0, 12);
            editorStatus.replaceChildren('Saved revision ' + suffix + ' · Registry ' + data.pin + ' · ' + data.basis + ' basis. ',
              action('Re-download review package', () => saveFile(
                'proposal-' + data.id + '-split-' + suffix + '.zip', row.zip, 'application/zip')));
          }
        } finally { if (active()) button.disabled = false; }
      }))), editorStatus, markdown);
    if (recordPublication) content.append(recordPublication);
    content.append(revisions);
  }

  async function inspect() {
    if (inspectButton.disabled) return;
    const checking = 'Checking the proposal and Registry evidence…';
    const token = reset(checking);
    const active = () => generation === token && section.isConnected;
    try {
      const first = proposal.value.trim();
      const sequence = preparation.value.trim().split(/[\s,]+/).filter(Boolean);
      const ids = [first, ...sequence];
      if (sequence.length > 3 || !ids.every(validId) || new Set(ids).size !== ids.length) {
        throw new Error('Enter a split and up to three distinct preparatory proposal IDs.');
      }
      inspectButton.disabled = true;
      elapsed.hidden = false;
      const started = Date.now();
      const tick = () => { elapsed.textContent = Math.floor((Date.now() - started) / 1000) + ' s elapsed'; };
      tick();
      timer = setInterval(tick, 1000);
      const reply = await onDemandRequest(call, active, client => {
        status.textContent = checking;
        return client.observe_subnet_split(BigInt(first), sequence.map(BigInt));
      }, () => { status.textContent = 'Waiting for another review to finish. Your selection is retained.'; });
      if (!active()) return;
      if (reply?.Err === onDemandBusy) {
        status.textContent = 'Another review is still running. Your selection is retained. Try again when ready.';
        return;
      }
      const captured = await saveableSplitCase(reply, local);
      if (!active()) return;
      let rows;
      try {
        await save(captured);
        rows = await refresh();
        await onSaved?.();
      } catch (error) {
        if (!active()) return;
        show(captured, token, false, drafts.get(captured.data.caseSha256));
        status.textContent += ' · Browser storage unavailable. Download a portable case.';
        return;
      }
      const draft = drafts.get(captured.data.caseSha256)
        ?? rows.find(row => row.key === 'split-draft/' + captured.data.caseSha256)?.value;
      if (active()) show(captured, token, false, draft, false, rows);
    } catch (error) { if (active()) status.textContent = error.message; }
    finally { if (generation === token) finishWaiting(); }
  }

  const validateFor = token => async wire => {
    const active = () => generation === token && section.isConnected;
    const reply = await call(active, client => client.validate_subnet_split_observation(wire));
    return active() && reply ? result(reply) : undefined;
  };

  async function openSaved(key) {
    if (!key) return;
    const token = reset('Opening retained split evidence…', true);
    try {
      const rows = await readCases();
      const original = rows.find(row => row.key === key);
      const captured = await openSplitCase(original?.record, { acceptedDigest: original?.acceptedDigest,
        validate: canCapture ? validateFor(token) : undefined });
      show(captured, token, true, rows.find(row => row.key === 'split-draft/' + captured.data.caseSha256)?.value, original.imported, rows);
    } catch (error) { if (generation === token) status.textContent = error.message; }
  }
  saved.addEventListener('change', () => void openSaved(saved.value));
  portable.addEventListener('change', async () => {
    const [file] = portable.files;
    portable.value = '';
    if (!file) return;
    await importRecord(async () => {
      if (file.size > 4 * 1024 * 1024 + 512) throw new Error('The portable case exceeds the import limit.');
      const text = await file.text();
      return { text, candidate: JSON.parse(text) };
    });
  });
  async function importRecord(read) {
    const token = reset('Checking portable split evidence…', true);
    try {
      const { text, candidate } = await read();
      const existingRecord = candidate.caseSha256 && (await readCases()).find(row => row.record?.caseSha256 === candidate.caseSha256 && row.key.startsWith('split/'));
      const captured = await openSplitCase(candidate.schema === 'ic-widgets-split-replay/1'
        ? { body: text, caseSha256: await sha256(encoder.encode(text)) } : candidate,
      { acceptedDigest: existingRecord?.acceptedDigest, validate: validateFor(token) });
      if (generation !== token) return;
      const before = await readCases();
      const existing = before.find(row => row.key === 'split/' + captured.data.caseSha256);
      if (!existing || existing.acceptedDigest !== captured.record.caseSha256) {
        await save(captured, existing?.imported ?? !captured.data.recorded);
      }
      const rows = await refresh();
      await onSaved?.();
      show(captured, token, true, rows.find(row => row.key === 'split-draft/' + captured.data.caseSha256)?.value, existing?.imported ?? !captured.data.recorded, rows);
    } catch (error) { if (generation === token) status.textContent = error.message; }
  }
  void refresh().catch(() => {});
  return { section, open: row => openSaved(row.key), importRecord, configure(next) { publish = next; publish(splitScenes(current)); },
    async openPrepared(captured) {
      const token = reset('Opening prepared split evidence…', true);
      returnLive.hidden = true;
      retained.hidden = true;
      try {
        const rows = await refresh();
        show(captured, token, true, rows.find(row => row.key === 'split-draft/' + captured.data.caseSha256)?.value,
          false, rows, true);
      } catch (error) { if (generation === token) status.textContent = error.message; }
    },
    inspectProposal(id) { proposal.value = id; return inspect(); },
    stop() { reset('Enter a Subnet Split proposal ID.'); } };
}
