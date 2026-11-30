import { el, number, principal, styled, table } from './view.js';

export const dayNanos = 86_400_000_000_000n;

export function blockmakingSeries(samples, ids, start, end) {
  const wanted = new Set(ids);
  const series = new Map(ids.map(id => [id, { intervals: [], previous: undefined }]));
  const ordered = [...samples].filter(sample => sample.timestamp_nanos <= end)
    .sort((a, b) => a.timestamp_nanos < b.timestamp_nanos ? -1 : a.timestamp_nanos > b.timestamp_nanos ? 1 : 0);
  for (const [index, sample] of ordered.entries()) {
    const to = sample.timestamp_nanos;
    const observed = new Set();
    for (const row of sample.node_metrics) {
      const id = principal(row.node_id);
      if (!wanted.has(id)) continue;
      observed.add(id);
      const node = series.get(id);
      const { num_blocks_proposed_total: proposed, num_block_failures_total: failed } = row;
      const previous = node.previous;
      node.previous = { time: to, proposed, failed, index };
      if (to <= start) continue;
      const from = previous?.time;
      const reset = previous && (proposed < previous.proposed || failed < previous.failed);
      const omitted = previous && index !== previous.index + 1;
      if (!previous || to <= from || (reset && !omitted) || (omitted && !reset)) {
        const issue = !previous ? 'Baseline unavailable' : reset || to <= from
          ? 'Incompatible counters' : 'Omitted rows leave counter continuity unknown';
        node.intervals.push({ from, to, issue });
      } else if (reset) {
        // A decrease after absence indicates a restarted counter generation. Its exact start is unknown.
        if (from >= start) node.intervals.push({ from, to, proposed, failed, partial: true, note: 'After counter restart' });
        else node.intervals.push({ from, to, issue: 'Counter restart may predate the selected period' });
      } else if (from < start) {
        node.intervals.push({ from, to, issue: 'Interval straddles the start of the selected period' });
      } else {
        node.intervals.push({ from, to, proposed: proposed - previous.proposed, failed: failed - previous.failed,
          note: to - from >= 36n * dayNanos / 24n ? 'Multi-day total' : undefined });
      }
    }
    if (to > start) {
      for (const [id, node] of series) {
        if (node.previous && !observed.has(id)) node.intervals.push({ to, issue: 'No counter row in this sample' });
      }
    }
  }
  return Array.from(series, ([id, { intervals }]) => {
    const usable = intervals.filter(row => row.proposed !== undefined);
    const proposed = usable.reduce((sum, row) => sum + row.proposed, 0n);
    const failed = usable.reduce((sum, row) => sum + row.failed, 0n);
    const compatible = usable.filter(row => !row.partial);
    const compatibleFailures = compatible.reduce((sum, row) => sum + row.failed, 0n);
    const opportunities = compatible.reduce((sum, row) => sum + row.proposed + row.failed, 0n);
    const rate = opportunities ? Number((compatibleFailures * 10_000n + opportunities / 2n) / opportunities) / 100 : undefined;
    return { id, intervals, proposed, failed, rate, compatibleFailures, compatible: compatible.length, usable: usable.length };
  });
}

export function performanceRequests(subnet, nodeIds, metadata) {
  if (!nodeIds) return { requests: [{ subnet }], omitted: [] };
  const groups = new Map();
  const rows = new Map(metadata?.nodes.map(row => [row.id, row]));
  for (const id of nodeIds) {
    const source = rows.get(id)?.historySubnet ?? subnet;
    if (!groups.has(source)) groups.set(source, []);
    groups.get(source).push(id);
  }
  // Keep the selected subnet first and bound additional replicated updates per action.
  const sources = [...groups.keys()].sort((a, b) => a === subnet ? -1 : b === subnet ? 1 : a.localeCompare(b));
  const requests = sources.slice(0, 4).map(source => ({ subnet: source, nodeIds: groups.get(source) }));
  return { requests, omitted: sources.slice(4).flatMap(source => groups.get(source)) };
}

const day = timestamp => new Date(Number(timestamp / 1_000_000n)).toISOString().slice(0, 10);
const observed = timestamp => new Date(Number(timestamp / 1_000_000n)).toISOString().replace('T', ' ').replace(/\.\d+Z$/, '.' + String(timestamp % 1_000_000_000n).padStart(9, '0') + ' UTC');
const ratio = (value, max) => max ? Number(value * 100_000n / max) / 1000 : 0;

export function blockmakingCharts(history, nodeIds, metadata, start, end, section, { currentMembership = false } = {}) {
  const rows = new Map(metadata?.nodes.map(row => [row.id, row]));
  const ids = nodeIds ?? [...new Set(history.samples.flatMap(sample => sample.node_metrics.map(row => principal(row.node_id))))];
  const series = blockmakingSeries(history.samples, ids, start, end);
  if (!series.length) section.append(el('p', 'No node counter rows are available for this period.'));
  const peak = series.flatMap(node => node.intervals).reduce((max, row) => {
    const total = row.proposed === undefined ? 0n : row.proposed + row.failed;
    return total > max ? total : max;
  }, 0n);
  section.append(el('p', 'Source subnet ', el('code', principal(history.subnet)), ' · ', day(start), ' to ', day(end), ' UTC',
    peak ? ' · Common scale 0–' + number(peak) + ' per interval' : ''));
  const chart = node => {
    const info = rows.get(node.id);
    const label = el('h4', el('code', node.id));
    const counts = !node.usable ? 'No usable intervals.' : number(node.proposed) + ' proposed · ' + number(node.failed)
      + ' failed in observed intervals.';
    const share = node.rate === undefined ? 'Observed failure share unavailable.'
      : (node.rate === 0 && node.compatibleFailures ? '<0.01' : node.rate.toFixed(2)) + '% failed among compatible observed attempts.';
    const coverage = node.compatible + ' compatible of ' + node.intervals.length + ' displayed intervals'
      + (node.usable > node.compatible ? ' · Restart counts shown separately from the share.' : '.');
    const plot = styled('div', 'blockmaking-plot');
    plot.setAttribute('aria-hidden', 'true');
    for (const row of node.intervals) {
      const bar = styled('span', 'blockmaking-bar' + (row.issue ? ' gap' : row.partial ? ' partial' : ''));
      bar.style.left = Math.min(98.2, Math.max(0, ratio(row.to - start, end - start) - 1)) + '%';
      if (!row.issue) {
        const failed = styled('span', 'blocks-failed');
        const proposed = styled('span', 'blocks-proposed');
        failed.style.height = ratio(row.failed, peak) + '%';
        proposed.style.height = ratio(row.proposed, peak) + '%';
        bar.append(failed, proposed);
        if (row.failed > 0n) bar.classList.add('has-failures');
        if (row.failed + row.proposed === 0n) bar.classList.add('zero');
      }
      plot.append(bar);
    }
    return styled('article', 'blockmaking-node', label, el('p', counts),
      node.compatible ? el('p', share) : null,
      el('small', [
        node.intervals.length ? coverage : '',
        info?.role === 'Added' && !info.historySubnet ? 'Prior subnet unavailable in accepted Registry evidence.' : '',
      ].filter(Boolean).join(' ')),
      node.intervals.length ? [plot, styled('div', 'blockmaking-axis', el('span', day(start)), el('span', day(end)))] : null,
      node.intervals.length ? el('details', el('summary', 'Observed intervals'),
        table(['From', 'To', 'Proposed', 'Failed', 'Coverage'], node.intervals.map(row => [
          row.from === undefined ? 'Unavailable' : observed(row.from), observed(row.to), row.proposed ?? '—', row.failed ?? '—',
          row.issue ?? row.note ?? 'Compatible counters',
        ]))) : null);
  };
  if (currentMembership) {
    if (series.length) section.append(el('h3', 'Members (' + series.length + ')'), ...series.map(chart));
    return;
  }
  for (const [role, name] of [['Added', 'Add'], ['Removed', 'Remove'], ['Retained', 'Unchanged'], [undefined, 'Role unspecified']]) {
    const group = series.filter(node => rows.get(node.id)?.role === role);
    if (!group.length) continue;
    if (role === 'Added' || role === 'Removed') section.append(el('h3', name), ...group.map(chart));
    else section.append(el('details', el('summary', name + ' (' + group.length + ')'), ...group.map(chart)));
  }
}
