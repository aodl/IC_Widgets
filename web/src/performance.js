import { Principal } from '@icp-sdk/core/principal';
import { comparisonFilterLabels, maxFilterSize, performanceMetadata, performanceNodes } from './composed-scope.js';
import { blockmakingCharts, dayNanos, performanceRequests } from './blockmaking.js';
import { liveError, result } from './client.js';
import { nodeSelectionProfile } from './node-snapshot.js';
import { el, number, sourceReceipts } from './view.js';

export function mountPerformance(call, { connected = false } = {}) {
  const section = document.querySelector('#performance');
  const form = document.querySelector('#performance-form');
  const submit = form.querySelector('button');
  const subnetField = form.elements.subnet;
  const status = document.querySelector('#performance-status');
  const output = document.querySelector('#performance-result');
  const summary = document.querySelector('#performance-context');
  const mode = document.querySelector('#performance-mode');
  const choices = document.querySelector('#performance-presets');
  const preset = document.querySelector('#performance-preset');
  let selection;
  let generation = 0;
  let following = connected;
  let scopeKey;
  let cancelDelay;
  const observations = new Map();
  const freshFor = 120_000;
  const nodeIds = () => connected ? selection?.nodeIds : performanceNodes(selection, preset.value);
  preset.replaceChildren(...Object.entries(comparisonFilterLabels).map(([value, label]) =>
    Object.assign(el('option', label), { value })));

  function applyScope() {
    generation++;
    cancelDelay?.();
    output.replaceChildren();
    if (following) subnetField.value = selection?.subnet ?? '';
    subnetField.readOnly = following;
    choices.hidden = connected || !following || selection?.kind === 'existing';
    const nodes = following ? nodeIds() : undefined;
    const scope = following && selection ? ' · ' + (comparisonFilterLabels[connected ? selection.scope : preset.value] ?? 'Existing') : '';
    summary.textContent = !following ? 'Independent subnet scope.' : !selection ? 'Waiting for resolved membership evidence.'
      : selection.label + scope + ' · Registry ' + number(BigInt(selection.registryVersion)) + ' · ' + number(nodes.length)
        + (nodes.length === 1 ? ' node.' : ' nodes.');
    submit.disabled = following && (!nodes?.length || nodes.length > maxFilterSize);
    submit.textContent = 'Read blockmaking samples';
    status.textContent = nodes?.length > maxFilterSize ? 'This finite filter exceeds 256 nodes. Select a narrower scope.' : submit.disabled ? (connected ? (selection ? 'The connected filter is empty.' : '')
      : 'Choose a populated membership filter or use independent scope.') : '';
  }

  mode.addEventListener('change', () => {
    if (connected) return;
    following = mode.value === 'follow';
    applyScope();
  });
  preset.addEventListener('change', applyScope);
  subnetField.addEventListener('input', applyScope);
  form.elements.days.addEventListener('change', () => {
    applyScope();
    if (subnetField.value.trim()) void readPerformance(true);
  });

  submit.addEventListener('click', () => void readPerformance());
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    void readPerformance();
  });

  function pause(delay) {
    return new Promise(resolve => {
      const timer = setTimeout(done, delay);
      function done() {
        clearTimeout(timer);
        cancelDelay = undefined;
        resolve();
      }
      cancelDelay = done;
    });
  }

  async function readPerformance(automatic = false) {
    if (submit.disabled || !form.reportValidity()) return;
    const ticket = ++generation;
    const active = () => ticket === generation;
    output.replaceChildren();
    submit.disabled = true;
    try {
      const ids = following ? nodeIds() : undefined;
      if (following && !ids?.length) return;
      const subnet = following ? selection.subnet : Principal.fromText(subnetField.value.trim()).toText();
      const metadata = !following ? undefined : connected ? selection.comparison : performanceMetadata(selection, ids);
      const days = Number(form.elements.days.value);
      if (days !== 7 && days !== 30) throw new Error('Select 7 or 30 days.');
      const end = BigInt(Date.now()) * 1_000_000n;
      const start = end - BigInt(days) * dayNanos;
      const { requests, omitted } = performanceRequests(subnet, ids, metadata);
      if (omitted.length) output.append(el('p', 'History from additional source subnets exceeds the four-subnet request limit.',
        el('details', el('summary', 'Nodes without requested history'), ...omitted.map(id => el('p', el('code', id))))));
      output.append(el('p', 'Green shows proposed blocks and red shows failed block proposals. Bars show observed intervals, which may span several days. Gaps indicate insufficient evidence.'));
      let failed = false;
      let busy = false;
      let retries = 1;
      for (const request of requests) {
        const source = Principal.fromText(request.subnet);
        const filter = request.nodeIds?.map(id => Principal.fromText(id));
        const key = JSON.stringify([request.subnet, request.nodeIds && [...request.nodeIds].sort()]);
        const previous = observations.get(key);
        let data;
        if (automatic && previous?.days >= days && Date.now() - previous.observed < freshFor) {
          data = previous.data;
        } else {
          status.textContent = 'Waiting for the review’s source calls to settle…';
          const fetch = () => call(active, client => {
            status.textContent = 'Reading blockmaking evidence…';
            // Seek a baseline before the requested period without approaching the native 60-sample cap.
            return client.node_performance_on_demand(source, start - 2n * dayNanos, filter ? [filter] : []);
          });
          let response = await fetch();
          if (!active() || !response) return;
          if (response.Err === 'another on-demand request is running' && retries > 0) {
            retries--;
            status.textContent = 'Performance is waiting while the reviewer handles another request. Retrying shortly…';
            await pause(4000);
            if (!active()) return;
            response = await fetch();
            if (!active() || !response) return;
          }
          if (response.Err === 'another on-demand request is running') { failed = true; busy = true; break; }
          data = result(response);
          if ('Ok' in data.outcome) {
            observations.delete(key);
            observations.set(key, { days, observed: Date.now(), data });
            while (observations.size > 4) observations.delete(observations.keys().next().value);
          }
        }
        if ('Ok' in data.outcome) blockmakingCharts(data.outcome.Ok, request.nodeIds, metadata, start, end, output);
        else {
          failed = true;
          output.append(el('p', request.subnet + ' · ' + ('Source' in data.outcome.Err
            ? 'Blockmaking samples are unavailable for this subnet and period.' : liveError(data.outcome.Err))));
        }
        output.append(sourceReceipts(data));
      }
      status.textContent = busy ? 'Performance is temporarily unavailable because the reviewer is busy. You can retry this filter.'
        : failed ? 'Some blockmaking evidence is unavailable.' : '';
      submit.textContent = failed ? 'Retry blockmaking samples' : 'Refresh blockmaking samples';
    } catch (error) {
      if (active()) {
        status.textContent = error.message;
        submit.textContent = 'Retry blockmaking samples';
      }
    } finally {
      if (active()) submit.disabled = false;
    }
  }

  if (connected) {
    mode.value = 'follow';
    mode.closest('label').hidden = true;
    applyScope();
  }
  return {
    section,
    visible(show) { section.hidden = !show; },
    useIndependent() {
      if (connected || !following) return;
      following = false;
      mode.value = 'independent';
      subnetField.value = '';
      applyScope();
    },
    useMembership() {
      if (following) return;
      following = true;
      mode.value = 'follow';
      applyScope();
    },
    follow(next, issue) {
      const key = JSON.stringify([next, issue]);
      if (key === scopeKey) return;
      scopeKey = key;
      selection = next;
      applyScope();
      if (issue) status.textContent = issue;
      if (selection) void readPerformance(true);
    },
    scope(next) {
      if (next && (next.profile.id !== nodeSelectionProfile.id || next.profile.major !== nodeSelectionProfile.major)) {
        throw new Error('Unsupported node selection profile.');
      }
      selection = next;
      applyScope();
    },
  };
}
