import { liveError, result } from './client.js';
import { dashboardLink } from './dashboard.js';
import { activityWindow, interactionChecks, nextActivityAttempt } from './review-checks.js';
import { action, el, option, styled, time } from './view.js';

const decisions = { 1: 'Undecided', 2: 'Rejected', 3: 'Adopted', 4: 'Adopted', 5: 'Adopted' };
const actions = { 2: 'Add nodes', 13: 'Remove nodes', 31: 'Change subnet membership' };
const otherActions = new Map([[7, 'Subnet configuration'], [16, 'Operator update'], [29, 'Migration-entry cleanup'],
  [56, 'Subnet Split'], [59, 'Subnet Merge']]);
const supported = row => Object.hasOwn(actions, option(row.function));
const subnetAction = row => supported(row) || option(row.function) === 6 || (row.topic === 7 && option(row.function) === undefined);
const ids = row => (option(row.targets) ?? []).map(id => id.toText());

export function activityRows(payload, filter) {
  const proposals = payload.proposals.filter(subnetAction).filter(row => filter === 'all'
    || (filter === 'voting' ? option(row.voting_open) === true : option(row.decision) === 1));
  const bySubnet = new Map((option(payload.subnets) ?? []).map(id => [id.toText(), []]));
  const unresolved = [];
  for (const row of proposals) {
    const targets = ids(row);
    for (const target of targets) bySubnet.get(target)?.push(row);
    if (!targets.length || option(row.unresolved)) unresolved.push(row);
  }
  const membership = proposals.filter(supported);
  return { bySubnet, unresolved, membershipCount: membership.length,
    affectedCount: [...bySubnet.values()].filter(rows => rows.some(supported)).length };
}

const compareDeadline = (a, b) => a === b ? 0 : a === undefined ? 1 : b === undefined || a < b ? -1 : 1;

export function rowSummary(proposals) {
  const deadlines = proposals.filter(row => option(row.voting_open) === true)
    .map(row => option(row.deadline)).filter(value => value > 0n);
  return { deadline: deadlines.reduce((first, deadline) => first === undefined || deadline < first ? deadline : first, undefined),
    awaiting: proposals.filter(row => 'AdoptedPendingExecution' in row.lifecycle).length };
}

function status(row) {
  const decision = option(row.decision);
  const executed = option(row.executed_at);
  const deadline = option(row.deadline);
  const votes = option(row.voting_open);
  const execution = executed ? 'Executed ' + time(executed * 1_000_000_000n)
    : decision === 5 ? 'Execution failed' : decision === 3 ? 'Awaiting execution' : 'Execution not observed';
  return [decisions[decision] ?? 'Decision status unavailable', votes === undefined ? 'Voting status unavailable'
    : votes ? 'Voting open' : 'Voting closed', execution,
    deadline ? 'Voting deadline ' + time(deadline * 1_000_000_000n) : 'Voting deadline unavailable'].join(' · ');
}

export function observationAge(observedMs, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - observedMs) / 60_000));
  return minutes < 1 ? 'less than a minute ago' : minutes + (minutes === 1 ? ' minute ago' : ' minutes ago');
}

export function deadlineRemaining(deadlineMs, now = Date.now()) {
  const minutes = Math.ceil((deadlineMs - now) / 60_000);
  if (minutes <= 0) return 'deadline passed';
  if (minutes < 60) return minutes + ' min left';
  const hours = Math.floor(minutes / 60);
  return (hours >= 24 ? Math.floor(hours / 24) + 'd ' + hours % 24 + 'h' : hours + 'h ' + minutes % 60 + 'm') + ' left';
}

export function mountActivityNavigator(call, { open, inspectSubnet, refreshed, references, showReview, initial, read, inspectPool, combine, capture }) {
  const section = styled('section', 'card activity-navigator');
  section.setAttribute('aria-label', inspectPool ? 'API Boundary Activity' : 'Subnet Activity');
  section.hidden = true;
  let observation = initial && { response: initial.reply.Ok, attempt: nextActivityAttempt() };
  let issue, loading, selected, filter = 'undecided';
  const expanded = new Set();
  let generation = 0;
  let clocks = [];
  const tick = () => {
    if (!section.isConnected || section.hidden) return;
    const now = Date.now();
    for (const [node, label] of clocks) node.textContent = label(now);
  };
  const ageTimer = setInterval(tick, 15_000);
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('pageshow', tick);

  function clock(label) {
    const node = el('span', label(Date.now()));
    clocks.push([node, label]);
    return node;
  }

  function choose(row, subnet) {
    if (!inspectPool && read && selected?.id === row.id && selected.subnet === subnet) return;
    selected = { id: row.id, subnet };
    render(true);
    open(row.id, subnet, observation, row);
    showReview?.();
  }

  function captureProposals(rows) {
    if (!capture) return null;
    const eligible = rows.filter(({ row }) => 'Open' in row.lifecycle || 'AdoptedPendingExecution' in row.lifecycle);
    if (!eligible.length) return null;
    const choices = eligible.map(({ row, subnet }) => {
      const box = Object.assign(el('input'), { type: 'checkbox' });
      const deadline = option(row.deadline);
      return { box, label: el('label', box, ' #' + row.id + ' · ' + status(row)),
        row: { id: String(row.id), observed: String(row.observed_at), lifecycle: Object.keys(row.lifecycle)[0],
          ...(deadline !== undefined && { deadline: String(deadline) }), ...(subnet && { subnet }) } };
    });
    const notice = el('p', 'Adopted proposals are queued first. Execution can occur before the voting deadline.');
    return el('details', el('summary', 'Select proposals to capture'),
      action('Select up to 32', () => choices.forEach(({ box }, index) => { box.checked = index < 32; })),
      action('Add selected to capture queue', () => {
        const selected = choices.filter(({ box }) => box.checked).map(({ row }) => row);
        if (selected.length < 1 || selected.length > 32) { notice.textContent = 'Select 1 to 32 proposals.'; return; }
        capture(selected);
        notice.textContent = 'Selection submitted. Check the inspector queue for the saved entries.';
      }), notice, el('ul', choices.map(({ label }) => el('li', label))));
  }

  function render(focusSelection = false) {
    clocks = [];
    const top = section.scrollTop;
    const payload = observation?.response?.outcome?.Ok;
    const refresh = action(loading ? 'Checking…' : issue ? 'Retry discovery' : 'Refresh discovery', () => load(true));
    refresh.disabled = !!loading;
    const filters = styled('div', 'controls', Object.entries({ undecided: 'Undecided', voting: 'Voting open', ...(inspectPool ? {} : { all: 'All subnets' }) }).map(([key, label]) => {
      const button = action(label, () => { filter = key; render(); });
      button.setAttribute('aria-pressed', key === filter);
      return button;
    }));
    const content = [styled('div', 'activity-toolbar', el('h2', inspectPool ? 'API Boundary Activity' : 'Subnet Activity'), refresh), filters,
      loading ? styled('p', 'activity-progress', payload ? 'Showing the previous observation while checking again.'
        : inspectPool ? 'Checking Governance proposals for API Boundary roles.'
          : 'Checking Governance proposals and resolving affected subnets against the Registry.') : null,
      issue ? el('p', 'Discovery failed · ' + issue + (payload ? ' · Showing the previous observation.' : ' · No evidence available.')) : null];
    if (loading) content.at(2).setAttribute('role', 'status');
    if (inspectPool) content.push(action('Inspect registered Boundary pool', () => {
      selected = undefined;
      render();
      inspectPool();
    }));
    if (!payload) { section.replaceChildren(...content.filter(Boolean)); return; }
    const coverage = interactionChecks(observation);
    refresh.setAttribute('aria-label', loading ? 'Checking activity' : refresh.textContent);
    if (inspectPool) {
      renderBoundary(content, payload, coverage);
      section.replaceChildren(...content.filter(Boolean));
      section.scrollTop = top;
      return;
    }
    const rows = activityRows(payload, filter);
    const renderProposal = (row, subnet) => el('li', dashboardLink('proposal', row.id, '#' + row.id), ' · ',
      option(row.title) ?? 'Subnet action', el('div', status(row)),
      supported(row) ? action('Review #' + row.id, () => choose(row, subnet)) : null);
    const entries = [...rows.bySubnet].filter(([, proposals]) => filter === 'all' || proposals.length);
    const reviewable = new Map(rows.unresolved.filter(supported).map(row => [row.id, { row }]));
    for (const [subnet, proposals] of entries) for (const row of proposals.filter(supported)) {
      if (!reviewable.get(row.id)?.subnet || subnet === selected?.subnet) reviewable.set(row.id, { row, subnet });
    }
    const sequence = [...reviewable.values()].sort((a, b) =>
      compareDeadline(rowSummary([a.row]).deadline, rowSummary([b.row]).deadline)
      || (a.row.id > b.row.id ? -1 : a.row.id < b.row.id ? 1 : 0));
    const captureRows = [...sequence, ...payload.proposals.filter(row => supported(row) && 'AdoptedPendingExecution' in row.lifecycle
      && !reviewable.has(row.id)).map(row => ({ row, subnet: option(row.target_subnet)?.toText() }))];
    content.push(captureProposals(captureRows.sort((a, b) => Number('AdoptedPendingExecution' in b.row.lifecycle)
      - Number('AdoptedPendingExecution' in a.row.lifecycle))));
    const index = sequence.findIndex(item => item.row.id === selected?.id);
    const move = offset => {
      const item = sequence[index + offset];
      if (item) choose(item.row, item.subnet);
    };
    const previous = action('Previous', () => move(-1));
    const next = action('Next', () => move(1));
    previous.setAttribute('aria-label', 'Previous proposal');
    next.setAttribute('aria-label', 'Next proposal');
    previous.disabled = index <= 0;
    next.disabled = index < 0 || index + 1 >= sequence.length;
    const pending = payload.proposals.filter(row => subnetAction(row) && 'AdoptedPendingExecution' in row.lifecycle);
    const checked = option(payload.registry_memberships_checked ?? []);
    const roster = option(payload.subnets ?? []) ?? [];
    const observed = activityWindow(observation.response)[1];
    const observedClock = Object.assign(el('time', time(observed).replace(/\.\d+ UTC$/, ' UTC')), {
      dateTime: new Date(Number(observed / 1_000_000n)).toISOString(), title: time(observed),
    });
    const countLine = styled('p', 'activity-total', rows.membershipCount
      + (rows.membershipCount === 1 ? ' Membership proposal · ' : ' Membership proposals · ') + rows.affectedCount
      + (rows.affectedCount === 1 ? ' affected subnet' : ' affected subnets')
      + (filter === 'all' ? ' · ' + roster.length + ' Registry subnets' : '')
      + (rows.unresolved.length ? ' · ' + rows.unresolved.length + ' unresolved' : ''));
    countLine.title = 'Distinct observed Membership proposals and confirmed affected subnets';
    const other = payload.proposals.filter(row => otherActions.has(option(row.function))
      && ('Open' in row.lifecycle || 'AdoptedPendingExecution' in row.lifecycle));
    content.push(countLine,
    styled('p', 'observation-time', observedClock, ' · ', clock(now => observationAge(Number(observed / 1_000_000n), now))),
    styled('p', 'activity-registry', 'Registry ' + (option(observation.response.registry_version) ?? 'unavailable') + ' · '
      + (option(payload.registry_complete) ? 'Pinned roster resolved' : 'Registry associations incomplete')
      + (checked > 0 ? ' · ' + checked + '/' + roster.length + ' memberships checked' : '')
      + ' · Voting pagination ' + (option(payload.voting_pagination_complete) ? 'complete' : 'incomplete')),
    styled('details', 'activity-coverage', el('summary', coverage.overview), el('ul', [...coverage.observations,
      ...(option(payload.voting_issues ?? []) ?? []).map(issue => 'Voting discovery · ' + issue)].map(text => el('li', text)))),
    rows.membershipCount === 0 && filter !== 'all' ? el('p', option(payload.voting_pagination_complete) && !issue
      ? 'No matching Membership proposals were observed within the checked coverage.'
      : 'No matching Membership proposals were seen in this incomplete observation.') : null,
    other.length ? el('details', el('summary', 'Other observed proposal families (' + other.length + ')'),
      el('ul', other.map(row => {
        const fn = option(row.function);
        const targets = ids(row);
        return el('li', dashboardLink('proposal', row.id, '#' + row.id), ' · ' + otherActions.get(fn),
          el('p', option(row.title) ?? '', ' · Observed ' + time(row.observed_at)),
          el('p', targets.length ? targets.map(id => dashboardLink('subnet', id, id.slice(0, 5) + ' ')) : 'Affected scope unresolved.'),
          fn === 29 ? el('p', 'Specialist review unavailable.') : action('Inspect #' + row.id, () => choose(row)));
      }))) : null,
    pending.length && filter !== 'all' ? el('details', el('summary', 'Adopted awaiting execution (' + pending.length + ')'),
      el('ul', pending.map(row => renderProposal(row, ids(row).length === 1 ? ids(row)[0] : undefined)))) : null,
    selected ? styled('div', 'controls activity-current', el('strong', selected.id === undefined
      ? 'Selected subnet ' + selected.subnet.slice(0, 11) + '…' : 'Selected #' + selected.id),
      index >= 0 ? el('small', (index + 1) + ' of ' + sequence.length) : selected.id !== undefined ? el('small', 'Outside this filter') : null,
      selected.id !== undefined ? styled('div', 'activity-navigation', previous, next) : null) : null,
    ...entries.sort(([, a], [, b]) => compareDeadline(rowSummary(a).deadline, rowSummary(b).deadline))
      .map(([subnet, proposals]) => {
      const label = subnet === selected?.subnet ? 'Selected subnet ' : 'Subnet ';
      const { deadline, awaiting } = rowSummary(proposals);
      const single = proposals.length === 1 && proposals[0];
      const row = () => [single ? styled('strong', 'activity-title',
        '#' + single.id + ' · ' + (option(single.title) ?? 'Membership change')) : null,
        styled('span', 'activity-subnet', label, Object.assign(el('span', subnet.slice(0, 11) + '…'), { title: subnet })),
        single ? null : styled('span', 'activity-count', String(proposals.length)),
        single || deadline || awaiting ? styled('small', 'activity-row-meta',
          [single ? decisions[option(single.decision)] : '', awaiting ? awaiting + ' awaiting execution' : ''].filter(Boolean).join(' · '),
          deadline ? [single || awaiting ? ' · ' : '', clock(now => deadlineRemaining(Number(deadline * 1000n), now)),
            ' · ', el('time', time(deadline * 1_000_000_000n))] : null) : null];
      const reviewable = proposals.filter(supported);
      if (filter !== 'all' && proposals.length === 1 && reviewable.length === 1) {
        const control = action(row(), () => choose(reviewable[0], subnet));
        if (subnet === selected?.subnet) control.classList.add('activity-selection-focus');
        return styled('div', 'activity-direct', control);
      }
      const inspect = action('Inspect current membership', () => {
        selected = { subnet };
        render();
        inspectSubnet(subnet);
        showReview?.();
      });
      const summary = el('summary', row());
      if (subnet === selected?.subnet) summary.classList.add('activity-selection-focus');
      const detail = el('details', summary,
        filter === 'all' ? inspect : null,
        el('p', dashboardLink('subnet', subnet, 'Open subnet on the IC Dashboard')),
        proposals.length ? el('ul', proposals.map(item => renderProposal(item, subnet)))
          : el('p', 'No proposals for this subnet in the observed result.'));
      detail.open = expanded.has(subnet) || subnet === selected?.subnet;
      detail.addEventListener('toggle', () => detail.open ? expanded.add(subnet) : expanded.delete(subnet));
      return detail;
    }), rows.unresolved.length ? el('details', el('summary', 'Unresolved targets (' + rows.unresolved.length + ')'),
      el('ul', rows.unresolved.map(row => renderProposal(row, undefined)))) : null);
    section.replaceChildren(...content.filter(Boolean));
    section.scrollTop = top;
    if (!focusSelection || section.scrollHeight <= section.clientHeight) return;
    const item = section.querySelector('.activity-selection-focus');
    if (item && (item.offsetTop < section.scrollTop || item.offsetTop + item.offsetHeight > section.scrollTop + section.clientHeight)) {
      section.scrollTop = item.offsetTop - section.offsetTop;
    }
  }

  function renderBoundary(content, payload, coverage) {
    const observed = activityWindow(observation.response)[1];
    const memberActions = payload.proposals.filter(row => [43, 44].includes(option(row.function)));
    const pending = memberActions.filter(row => 'AdoptedPendingExecution' in row.lifecycle);
    const versions = payload.proposals.filter(row => [46, 47].includes(option(row.function)));
    const queue = memberActions.filter(row => filter === 'voting' ? option(row.voting_open) === true : option(row.decision) === 1)
      .sort((a, b) => compareDeadline(rowSummary([a]).deadline, rowSummary([b]).deadline) || (a.id < b.id ? -1 : 1));
    content.push(captureProposals([...new Set([...pending, ...queue])].map(row => ({ row }))));
    const index = queue.findIndex(row => row.id === selected?.id);
    const related = memberActions.find(row => row.id === selected?.id);
    const item = row => {
      const deadline = option(row.deadline);
      return styled('div', 'activity-direct', action([
        styled('strong', 'activity-title', '#' + row.id + ' · ' + (option(row.title) ?? 'API Boundary membership')),
        styled('small', 'activity-row-meta', option(row.function) === 43 ? 'Add Boundary role' : 'Remove Boundary role',
          ' · ' + (decisions[option(row.decision)] ?? 'Decision unavailable'),
          deadline ? [' · ', clock(now => deadlineRemaining(Number(deadline * 1000n), now)),
            ' · ', el('time', time(deadline * 1_000_000_000n))] : null),
      ], () => choose(row)));
    };
    const previous = action('Previous', () => choose(queue[index - 1]));
    const next = action('Next', () => choose(queue[index + 1]));
    previous.setAttribute('aria-label', 'Previous proposal');
    next.setAttribute('aria-label', 'Next proposal');
    previous.disabled = index <= 0;
    next.disabled = index < 0 || index >= queue.length - 1;
    const companions = memberActions.filter(row => row.id !== selected?.id && [1, 3].includes(option(row.decision)));
    const combination = styled('select', 'boundary-combination', el('option', 'Choose another proposal'), companions.map(row =>
      Object.assign(el('option', '#' + row.id + ' · ' + (option(row.title) ?? 'Boundary membership')), { value: String(row.id) })));
    combination.addEventListener('change', () => {
      if (related && /^\d+$/.test(combination.value)) combine(related.id, BigInt(combination.value));
    });
    content.push(styled('p', 'activity-total', queue.length + (queue.length === 1 ? ' Boundary membership proposal' : ' Boundary membership proposals')),
      styled('p', 'observation-time', el('time', time(observed)), ' · ', clock(now => observationAge(Number(observed / 1_000_000n), now))),
      el('p', 'Voting pagination ' + (option(payload.voting_pagination_complete) ? 'complete' : 'incomplete')),
      styled('details', 'activity-coverage', el('summary', coverage.overview), el('ul', coverage.observations.map(text => el('li', text)))),
      related ? styled('div', 'controls activity-current', el('strong', 'Selected #' + related.id),
        index < 0 ? el('small', 'Outside this filter') : el('small', (index + 1) + ' of ' + queue.length),
        styled('div', 'activity-navigation', previous, next)) : null,
      related && companions.length ? el('label', 'Combine with', combination) : null,
      ...(queue.length ? queue.map(item) : [el('p', 'No matching Boundary membership proposals were observed in the checked coverage.')]),
      pending.length ? el('details', el('summary', 'Adopted awaiting execution (' + pending.length + ')'), pending.map(item)) : null,
      versions.length ? el('details', el('summary', 'Related version actions (' + versions.length + ')'), el('ul', versions.map(row =>
        el('li', dashboardLink('proposal', row.id, '#' + row.id), ' · ', option(row.title) ?? 'Boundary version action', ' · ' + status(row))))) : null);
  }

  async function load(refresh = false) {
    if (loading) return;
    const ticket = ++generation;
    const attempt = nextActivityAttempt();
    loading = true;
    issue = undefined;
    render();
    const active = () => ticket === generation && section.isConnected;
    try {
      const nodes = references?.();
      const fetch = () => call(active, client => client[
        read && !refresh ? 'subnet_activity_cached' : 'subnet_activity'
      ]([], nodes?.length ? [nodes] : []));
      const reply = await (read ? read(active, fetch, refresh) : fetch());
      if (!reply || !active()) return;
      const response = result(reply);
      if ('Err' in response.outcome) throw new Error(liveError(response.outcome.Err));
      observation = { response, attempt };
      refreshed?.(observation);
    } catch (error) {
      if (active()) {
        issue = error.message;
        if (observation) {
          observation = { ...observation, attempt, stale: true, error: 'Refresh failed · ' + issue };
        }
        refreshed?.(observation ?? { attempt, error: 'Refresh failed · ' + issue });
      }
    } finally {
      if (active()) { loading = false; render(); }
    }
  }
  return { section, dispose() {
    ++generation;
    clearInterval(ageTimer);
    document.removeEventListener('visibilitychange', tick);
    window.removeEventListener('pageshow', tick);
  }, show() {
    section.hidden = !section.hidden;
    if (section.hidden) return;
    if (!loading && (!observation || (!initial?.fresh && observation.response === initial?.reply.Ok && !issue))) void load();
    else render();
  } };
}
