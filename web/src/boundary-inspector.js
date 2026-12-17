import { resolveReviewEvidence } from './review-evidence.js';
import { boundaryMapProfile, boundaryPool, readBoundarySubject } from './boundary-scope.js';
import { boundaryCoverageTables, boundaryTechnical } from './boundary-report.js';
import { liveError, result } from './client.js';
import { acquireBoundary } from './boundary-acquisition.js';
import { configurationText } from './boundary-configuration.js';
import { countryLabel } from './country-presentation.js';
import { dashboardLink } from './dashboard.js';
import { distributionTables, distanceTitle, lifecycle, metricDelta, nodeFields, nodeHeaders } from './detail-model.js';
import { nodeMap } from './map-interaction.js';
import { proposerStatement, statements } from './proposer-statement.js';
import { acceptScopedActivity, interactionChecks, nextActivityAttempt } from './review-checks.js';
import { draftsByScene } from './review-drafts.js';
import { captureBoundarySnapshot } from './review-capture.js';
import { caseRecord, insertCaseRow, readCases, saveReviewCase, writeCaseRowsIf } from './review-case-store.js';
import { boundaryModel } from './boundary-model.js';
import { markdownEditor } from './review-export.js';
import { mapLocations } from './review-map.js';
import { action, branch, deltaNode, el, hex, option, principal, sourceReceipts, styled, table, time } from './view.js';

const description = 'The network-wide registered API Boundary routing pool. Registered domains, addresses and configured versions do not establish reachability, traffic serving or health.';
const issueText = issue => {
  const [kind, value] = Object.entries(issue)[0];
  const display = id => id.toText();
  switch (kind) {
    case 'DuplicateInstruction': return 'Duplicate instruction for ' + display(value) + '.';
    case 'AlreadyBoundary': return display(value) + ' already holds a Boundary role.';
    case 'MissingBoundaryRole': return display(value) + ' has no Boundary role in this hypothetical state.';
    case 'MissingNode': return display(value) + ' has no registered node record at this pin.';
    case 'DomainRequired': return 'Required registered domain is missing for ' + display(value) + '.';
    case 'DuplicateDomain': return 'The proposed pool would repeat a domain for ' + value.map(display).join(' and ') + '.';
    case 'InvalidHttpIpv6': return 'Required HTTP endpoint with valid IPv6 is missing or invalid for ' + display(value) + '.';
    case 'InvalidIpv4': return 'Recorded optional IPv4 is invalid for ' + display(value) + '.';
    case 'ConsensusAssignment': return display(value[0]) + ' is already assigned to consensus subnet ' + display(value[1]) + '.';
    case 'UncheckedAssignment': return 'Consensus assignments remain incompletely checked for ' + display(value) + '.';
    case 'UnelectedVersion': return 'Requested version is not elected at the Registry pin · ' + (value || 'empty version') + '.';
    case 'UnavailableVersion': return 'Election evidence is unavailable for ' + value + '.';
    default: return 'An earlier operation in this hypothetical order did not establish an applicable state.';
  }
};


function sectionTable({ headers, rows }) {
  return table(headers, rows.map(row => row.map(cell => cell?.delta ? deltaNode(cell.delta) : cell)));
}

function presentNodes(members) {
  return table([...nodeHeaders, 'Registered domain', 'HTTP endpoint', 'IPv4', 'Configured version'], members.map(node => [
    { Added: 'Add', Removed: 'Remove', Retained: 'Unchanged' }[node.role],
    ...nodeFields(node).map(field => field.country ? countryLabel(field.value, field.text, true)
      : field.entity && field.value ? dashboardLink(field.entity, field.value, field.text) : field.text),
    configurationText(node).domain, node.address ? '[' + node.address.ip + ']:' + node.address.port : 'Unavailable',
    configurationText(node).ipv4, node.version || 'Unavailable',
  ]));
}

export function mountBoundaryInspector(call, { embedded = false, local = false, replay, onCapture } = {}) {
  const section = styled('section', 'card boundary-review');
  const header = el('div');
  const content = el('div');
  const map = !embedded ? nodeMap({ membershipLabel: 'Registered Boundary roles' }) : undefined;
  const editDraft = draftsByScene();
  section.append(el('h2', 'API Boundary Membership'), el('p', description),
    ...(local ? [styled('p', 'local-note', 'Fixture Registry and Governance evidence · disposable rehearsal.')] : []), header, content);
  let generation = 0, key = null, published, send, latest, historical;

  function deliver(value) {
    published = value;
    send?.({ scene: value });
    if (map) {
      if (value.kind === 'ready') map.update({ key: value.revision, members: value.value.members, countries: value.value.countries });
      else map.update(undefined, value.reason ?? 'Waiting for registered Boundary evidence.');
    }
  }

  function showScene(model, revision, label) {
    deliver({ kind: 'ready', profile: boundaryMapProfile, revision, value: JSON.parse(JSON.stringify({
      pool: boundaryPool, kind: model.proposed ? 'comparison' : 'existing', registryVersion: String(model.version),
      label, members: model.members.map(node => ({
        id: node.id, role: node.role, label: node.label, point: node.point, dc: node.dc, region: node.region,
        owner: node.owner, provider: node.provider, operatorId: node.operatorId, locationIssue: node.locationIssue,
      })), countries: model.countries,
    })) });
  }

  function showHistorical(snapshot, id) {
    historical = true;
    generation++;
    header.replaceChildren();
    content.replaceChildren();
    if (!snapshot) {
      deliver({ kind: 'waiting', message: 'No verified Boundary map for this retained review.' });
      return;
    }
    showScene(snapshot, 'historical/' + id, 'Historical API Boundary pool · ' + snapshot.stateLabel);
    return map?.section;
  }

  function select(ids, publish, force = false, prepared) {
    send = publish;
    latest = ids;
    if (historical) {
      if (published) deliver(published);
      return;
    }
    const subject = JSON.stringify(ids);
    if (subject === key && !force) {
      if (published) send?.({ scene: published });
      return;
    }
    key = subject;
    const ticket = ++generation;
    const active = () => ticket === generation;
    const emit = deliver;
    header.replaceChildren(el('p', ids?.length ? ids.map(id => '#' + id).join(' + ') : 'Registered pool'));
    if (!ids) {
      emit({ kind: 'waiting' });
      content.replaceChildren(el('p', 'Select a Boundary proposal or inspect the registered pool.'));
      return;
    }
    emit({ kind: 'loading', message: 'Resolving the exact Boundary Registry pin.' });
    content.replaceChildren(el('p', 'Checking the authoritative role roster and pinned records…'));
    // A recent source-observed statement is useful while the complete comparison runs.
    if (!prepared && ids.length === 1) void call(active, client => client.observed_proposal_purpose(BigInt(ids[0])))
      .then(reply => {
        const early = option(reply ?? []);
        if (active() && early && header.childElementCount === 1) header.append(
          el('p', 'Earlier Governance observation · ' + time(early.observed_at)),
          proposerStatement(statements([[early.proposal]])[0]));
      }).catch(() => {});
    return run().catch(error => {
      if (!active()) return;
      emit({ kind: 'unavailable', retryable: true, reason: error.message });
      content.replaceChildren(el('p', error.message), ...(!prepared ? [action('Retry Boundary evidence', () => select(ids, send, true))] : []));
    });

    async function run() {
      const progress = el('p', 'Checking the authoritative role roster and pinned records…');
      content.replaceChildren(progress);
      const reply = prepared ? undefined : await acquireBoundary(call, active, ids, { legacy: local || !!replay,
        waiting: () => { progress.textContent = 'Waiting for the reviewer to finish its current request…'; },
        checkpoint: pin => { progress.textContent = 'Original Boundary roster checkpoint retained at Registry ' + pin
          + '. Checking pinned records and final Governance evidence…'; } });
      if (!active() || (!prepared && !reply)) return;
      const live = prepared?.response ?? result(reply);
      if ('Err' in live.outcome) throw new Error(liveError(live.outcome.Err));
      const evidence = live.outcome.Ok;
      const texts = statements([evidence.proposals.map(row => row.text)]);
      header.replaceChildren(...(prepared ? [el('p', prepared.historical ? 'Saved certified Boundary evidence' : 'Certified prepared Boundary evidence')] : []),
        ...evidence.proposals.map((row, i) => el('div',
        el('h3', dashboardLink('proposal', String(row.evidence.id), '#' + row.evidence.id), ' · ' + (texts[i].title ?? 'Boundary membership')),
        el('p', (lifecycle[row.evidence.lifecycle_status] ?? 'Lifecycle unavailable') + ' · observed ' + time(row.evidence.observed_at_nanos)),
        option(row.failure) ? el('p', option(row.failure)) : null, proposerStatement(texts[i]))));
      const pool = option(evidence.pool);
      if (!pool) {
        emit({ kind: 'unavailable', retryable: false, reason: 'This proposal has a decided or executed outcome. Historical pool evidence is unavailable.' });
        content.replaceChildren(el('p', 'Current Registry membership cannot establish the historical before/proposed pool.'),
          sourceReceipts(live));
        return;
      }
      const final = option(evidence.final_verification);
      const verified = final?.Ok;
      const inputHash = hex(option(evidence.input_hash) ?? []);
      const encoded = Uint8Array.from(option(evidence.calculation_input) ?? []);
      if (hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoded))) !== inputHash) {
        throw new Error('The Boundary comparison input did not match its accepted digest.');
      }
      if (!active()) return;
      const preparedCase = prepared?.captured;
      const preparedDraftKey = preparedCase && 'draft/' + preparedCase.id;
      const preparedDraft = preparedDraftKey && ((await readCases()).find(row => row.key === preparedDraftKey)?.draft ?? {});
      if (!active()) return;
      let orderIndex = 0, stage = 0, discovery, editor, offered, scene;
      const body = el('div');
      const checkPanel = el('div');
      const note = el('p');
      const status = el('p');
      const reviewFields = el('section');
      reviewFields.hidden = true;
      const update = action('Update review checks', () => prepare(true));
      update.hidden = true;
      const generate = action('Generate review', () => prepare(false));
      const captureNotice = el('p');
      const captureButton = action('Capture accepted evidence', async () => {
        if (generate.disabled || !active()) return;
        captureButton.disabled = true;
        try {
          if (preparedCase) await insertCaseRow(caseRecord(preparedCase), active);
          else await saveReviewCase(await captureBoundarySnapshot({ ...scene, interactions: interactionChecks(discovery) }, live));
          if (active()) {
            await onCapture?.();
            captureNotice.textContent = 'Accepted evidence saved in Saved reviews.';
          }
        } catch (error) { captureNotice.textContent = error.message; }
        finally { captureButton.disabled = generate.disabled; }
      });
      const orders = el('select', evidence.scenarios.map((scenario, i) => Object.assign(el('option',
        Array.from(scenario.order, id => '#' + id).join(' then ')), { value: String(i) })));
      const stages = el('select');
      orders.addEventListener('change', () => { orderIndex = Number(orders.value); stage = 0; render(); });
      stages.addEventListener('change', () => { stage = Number(stages.value); render(); });
      content.replaceChildren(...[status, styled('div', 'actions',
        evidence.scenarios.length > 1 ? el('label', 'Hypothetical order', orders) : null,
        evidence.scenarios.length > 1 ? el('label', 'Comparison state', stages) : null,
        ids.length ? generate : null, prepared ? preparedCase && !prepared.historical ? captureButton : null
          : ids.length && !replay && !local ? captureButton : null, captureNotice), reviewFields, body, ids.length ? checkPanel : null, sourceReceipts(live)].filter(Boolean));
      render();
      if (ids.length && !prepared) void loadChecks();

      function render() {
        reviewFields.hidden = true;
        editor = offered = undefined;
        const scenario = evidence.scenarios[orderIndex];
        if (scenario) {
          stages.replaceChildren(...scenario.steps.map((step, i) => Object.assign(el('option', 'After proposal #' + step.proposal),
            { value: String(i), selected: i === stage })));
        }
        const step = scenario?.steps[stage];
        const comparison = option(step?.comparison ?? []) ?? option(evidence.current);
        const model = boundaryModel(pool, comparison, step, evidence.scenarios);
        const issues = scenario?.steps.slice(0, stage + 1).flatMap(row => row.issues) ?? [];
        const messages = issues.map(issueText);
        const incomplete = issues.some(issue => 'UncheckedAssignment' in issue || 'UnavailableVersion' in issue);
        const proposed = !!option(step?.comparison ?? []);
        const order = Array.from(scenario?.order ?? [], String);
        const stateLabel = proposed ? 'After proposal #' + step.proposal : 'Current registered pool';
        const coverage = option(pool.assignments);
        const notes = [
          coverage && coverage.checked !== coverage.listed && ('Consensus assignment scan covered ' + coverage.checked + ' of ' + coverage.listed + ' listed subnets.'),
          ...model.members.filter(row => row.role === 'Retained' && row.version !== row.priorVersion)
            .map(row => 'Configured version changes for ' + row.id + ' · ' + row.priorVersion + ' → ' + row.version + '.'),
          ...messages,
          ...(proposed && verified && !issues.length ? model.configurationFindings : []),
        ].filter(Boolean);
        scene = { ...model, notes, stateLabel, proposed, version: pool.registry_version,
          replay: replay ?? (local ? { compositionFixture: true, registryVersion: String(pool.registry_version) } : undefined),
          fixtureLabel: replay?.name ?? (local ? 'Disposable rehearsal' : undefined),
          scope: { pool: boundaryPool, ids: order, step: stage + 1, registry: String(pool.registry_version), inputHash },
          membership: 'Registered Boundary pool · ' + model.selectedCount + ' nodes',
          geography: mapLocations(model.members, model.countries), rosterObservation: pool.roster_observation,
          calculationInput: encoded, final: verified ?? [], proposals: evidence.proposals, receipts: live.receipts };
        generate.disabled = !verified || !step || !proposed || !!issues.length || (!!prepared && !preparedCase);
        captureButton.disabled = generate.disabled;
        const resolved = !generate.disabled && resolveReviewEvidence(undefined, undefined, undefined, scene);
        const rosterReceipt = live.receipts.find(row => row.id === pool.roster_observation);
        status.textContent = 'Registry ' + pool.registry_version + ' · ' + (ids.length
          ? verified ? 'Selected proposals verified after calculation.' : 'Final Governance verification unavailable' + (final?.Err ? ' · ' + liveError(final.Err) : '.')
          : 'Registered role roster checked at the pinned version.' + (rosterReceipt ? ' Observed ' + time(rosterReceipt.observed_at) + '.' : ''));
        const tables = boundaryCoverageTables(scene, true);
        body.replaceChildren(...[el('h3', stateLabel),
          el('p', 'Registered pool · ', deltaNode({ text: model.beforeCount === model.selectedCount ? String(model.selectedCount) : undefined,
            before: model.beforeCount === model.selectedCount ? undefined : String(model.beforeCount),
            after: String(model.selectedCount), accessible: model.beforeCount + ' before, ' + model.selectedCount + ' proposed',
            direction: model.selectedCount - model.beforeCount }), ' nodes'),
          proposed ? styled('div', 'boundary-changes', [['Added', 'Add'], ['Removed', 'Remove']].map(([role, label]) => {
            const changed = model.members.filter(node => node.role === role);
            return changed.length ? el('p', el('strong', label + ' (' + changed.length + ')'), ' · ',
              changed.flatMap((node, index) => [index ? ', ' : null, dashboardLink('node', node.id)])) : null;
          })) : null,
          (resolved?.snapshot.notes ?? notes).length ? el('ul', (resolved?.snapshot.notes ?? notes).map(text => el('li', text))) : null,
          resolved ? el('div', el('p', resolved.assignment.summary), resolved.assignment.findings.map(text => el('p', text)))
            : coverage ? el('p', 'Consensus assignments · ' + coverage.checked + ' of ' + coverage.listed + ' listed subnets checked.') : null,
          step && generate.disabled ? el('p', 'Verified publication requires complete eligibility evidence and fresh Governance verification.') : null,
          step && (!proposed || !verified || incomplete) ? el('p', 'The map shows the registered baseline until the selected proposal evidence is verified.') : null,
          el('details', Object.assign(el('summary', 'Registered nodes and configuration'), { tabIndex: 0 }), presentNodes(model.members)),
          el('details', el('summary', 'Decentralisation'),
            el('p', 'Registered groupings describe concentration. Service resilience and independent ownership remain unverified.'),
            ...distributionTables.map(({ key, title }) => el('div', el('h4', title),
              key === 'coefficient' ? el('p', 'Minimum registered groups holding strictly more than one-third of roles. Maximum: ',
                deltaNode(metricDelta(Math.floor(model.beforeCount / 3) + 1, Math.floor(model.selectedCount / 3) + 1))) : null,
              table(model.dimensions.map(row => row.label), [model.dimensions.map(row => deltaNode(row[key]))]))),
            el('h4', distanceTitle),
            table(model.distances.columns.map(col => col.label), [model.distances.columns.map(col => deltaNode(col.delta))]),
            el('p', model.distances.coverage)),
          el('details', el('summary', 'Geographical coverage and redundancy'),
            el('p', 'Distances compare fixed registered reference locations. Alternatives require a different registered data centre.'),
            sectionTable(tables.regions),
            sectionTable(tables.summary),
            sectionTable(tables.locations))].filter(Boolean));
        if (map) body.append(map.section);
        if (step && (!verified || issues.length)) {
          const baseline = boundaryModel(pool, option(evidence.current), undefined, evidence.scenarios);
          showScene({ ...baseline, version: pool.registry_version }, inputHash + '/baseline', 'API Boundary pool · Registered baseline');
        } else showScene(scene, [inputHash, orderIndex, stage].join('/'), 'API Boundary pool · ' + stateLabel);
        updateChecks();
      }

      function updateChecks() {
        const checks = interactionChecks(discovery);
        checkPanel.replaceChildren(el('h3', 'Cross-proposal search'), el('p', checks.overview),
          el('ul', checks.findings.map(row => el('li', row.text, ' ', dashboardLink('proposal', row.proposal, row.label)))),
          el('details', el('summary', 'Discovery coverage'), el('ul', checks.observations.map(text => el('li', text)))));
        update.hidden = !editor || offered === discovery;
      }

      function prepare(refresh) {
        if (!active() || generate.disabled) return;
        const snapshot = { ...scene, interactions: interactionChecks(discovery) };
        const draftKey = JSON.stringify([boundaryPool, evidence.proposals.map(row => [String(row.evidence.id), hex(row.evidence.payload_hash)]),
          scene.scope.ids, scene.scope.step]);
        const draft = preparedCase ? { draft: preparedDraft, changed: () => {
          const value = { ...preparedDraft };
          const bytes = new TextEncoder().encode(JSON.stringify(value)).length;
          if (bytes > 48 * 1024) { status.textContent = 'Draft is too large to save.'; return; }
          void writeCaseRowsIf(active, { key: preparedDraftKey, draft: value, bytes }).catch(error => {
            if (active()) status.textContent = error.message;
          });
        } } : editDraft(draftKey);
        editor = snapshot;
        offered = discovery;
        note.textContent = snapshot.interactions.observedAt ? 'Report checks observed ' + snapshot.interactions.observedAt : snapshot.interactions.overview;
        const controls = markdownEditor(snapshot, draft.draft, () => active() && editor === snapshot && !generate.disabled,
          draft.changed, { technical: boundaryTechnical, packageSaved: onCapture,
            capture: preparedCase ? async () => preparedCase : replay || local ? undefined : () => captureBoundarySnapshot(snapshot, live) });
        reviewFields.replaceChildren(el('h3', 'Prepare Boundary review'), note, update, controls);
        update.hidden = true;
        reviewFields.hidden = false;
        if (!refresh) {
          const field = controls.querySelector('input');
          field?.focus({ preventScroll: true });
          field?.scrollIntoView({ block: 'center' });
        }
      }

      async function loadChecks() {
        const attempt = nextActivityAttempt();
        const refs = evidence.proposals.flatMap(row => [...new Set(row.nodes.map(principal))].map(id =>
          [row.evidence.id, row.nodes.find(node => principal(node) === id),
            row.evidence.function === 43 ? { BoundaryAddition: null } : { BoundaryRemoval: null }]));
        const proposals = evidence.proposals.map(row => row.evidence);
        try {
          const reply = await call(active, client => client.subnet_activity_cached(proposals.map(row => row.id), refs.length ? [refs] : []));
          if (!active() || !reply) return;
          const response = result(reply);
          discovery = acceptScopedActivity(discovery, { attempt, response,
            ...('Err' in response.outcome && { error: liveError(response.outcome.Err) }) }, proposals, refs);
        } catch (error) {
          if (active()) discovery = { attempt, error: error.message };
        }
        if (active()) updateChecks();
      }
    }
  }

  return { section, select, showHistorical,
    openPrepared(id, response, captured, historical = false) {
      return select([id], undefined, true, { response, captured, historical });
    },
    dispose() { generation++; map?.dispose(); },
    returnToLive() { historical = false; select(latest, send, true); },
    configure(value, publish) {
      try { select(value?.kind === 'ready' ? readBoundarySubject(value) : undefined, publish); }
      catch (error) {
        select(undefined, publish, true);
        content.replaceChildren(el('p', error.message));
      }
    },
    clear() { historical = false; select(undefined, undefined, true); },
  };
}
