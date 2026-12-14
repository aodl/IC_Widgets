import { comparisonCaption, distanceHelp, thresholdNote } from './detail-model.js';
import { deltaNode, el, styled, table } from './view.js';

export function topologyComparison({ dimensions, composition, distances }, title = 'Registered topology comparison',
  { state, before = 'Before', after = 'Proposed' } = {}) {
  const showStates = values => state ? (values?.[0] ?? 'Unavailable')
    : values?.map(value => value ?? 'Unavailable').join(' / ') ?? 'Unavailable';
  const states = state ?? before + ' / ' + after;
  const meaning = state ? state + '.'
    : before === 'Before' && after === 'Proposed' ? comparisonCaption : 'Arrows show ' + before + ' → ' + after + '.';

  const comparison = dimensions.map(item => {
    const groups = composition.filter(row => row.key === item.key);
    const figures = [
      ['Distinct groups', deltaNode(item.distinct)],
      ['Largest group', deltaNode(item.largest)],
      ['Largest share', showStates(item.largestShares)],
      ['Nodes with missing grouping', deltaNode(item.unknown)],
      ['Groups over one third', deltaNode(item.coefficient)],
      ['One-third node thresholds', showStates(item.thresholds)],
      ['Groups at fault-budget threshold', deltaNode(item.faultBudgetCoefficient)],
      ['Fault-budget node thresholds', showStates(item.faultBudgetThresholds)],
    ];
    return styled('section', 'topology-dimension', el('h4', item.label),
      el('dl', figures.map(([name, value]) => el('div', el('dt', name), el('dd', value)))),
      groups.length ? el('details', el('summary', item.label + ' distribution'),
        table(['Recorded group', 'Nodes'], groups.map(row => [row.group, deltaNode(row.delta)]))) : null);
  });
  return el('details', el('summary', title),
    el('p', meaning + ' A count or share marked ≥ is a recorded minimum.'
      + (state ? '' : ' Thresholds and shares show ' + states.toLowerCase() + '.')),
    distances && el('div', el('p', distanceHelp), el('p', distances.coverage),
      table(['Registered distance', state || 'Before and result'], distances.columns.map(row => [row.label, deltaNode(row.delta)]))),
    styled('div', 'topology-dimensions', comparison),
    el('p', thresholdNote));
}
