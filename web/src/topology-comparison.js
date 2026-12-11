import { comparisonCaption, distanceHelp, thresholdNote } from './detail-model.js';
import { deltaNode, el, table } from './view.js';

export function topologyComparison({ dimensions, composition, distances }, title = 'Registered topology comparison') {
  return el('details', el('summary', title),
    el('p', comparisonCaption + ' A count marked ≥ is a recorded minimum.'),
    table(['Group type', 'Distinct groups', 'Largest group', 'Largest share (before / projected)', 'Nodes with missing grouping', 'Groups over one third', 'One-third node thresholds', 'Groups at fault-budget threshold', 'Fault-budget node thresholds'],
      dimensions.map(item => [item.label, deltaNode(item.distinct), deltaNode(item.largest),
        item.largestShares.join(' / '), deltaNode(item.unknown), deltaNode(item.coefficient),
        (item.thresholds ?? []).map(value => value ?? 'Unavailable').join(' / ') || 'Unavailable',
        deltaNode(item.faultBudgetCoefficient), item.faultBudgetThresholds.map(value => value ?? 'Unavailable').join(' / ')])),
    el('p', thresholdNote),
    distances && el('div', el('p', distanceHelp), el('p', distances.coverage),
      table(['Registered distance', 'Before and result'], distances.columns.map(row => [row.label, deltaNode(row.delta)]))),
    ...dimensions.flatMap(item => {
      const groups = composition.filter(row => row.key === item.key);
      return groups.length ? [el('details', el('summary', item.label + ' distribution'),
        table(['Recorded group', 'Nodes'], groups.map(row => [row.group, deltaNode(row.delta)])))] : [];
    }));
}
