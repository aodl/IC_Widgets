import { comparisonCaption, distanceHelp, distanceTitle, thresholdNote } from './detail-model.js';
import { deltaNode, el, styled, table } from './view.js';

export function topologyComparison({ dimensions, composition, distances }, title = 'Registered topology comparison',
  { state, before = 'Before', after = 'Proposed', concentration = true } = {}) {
  const showStates = values => state ? (values?.[0] ?? 'Unavailable')
    : values?.map(value => value ?? 'Unavailable').join(' / ') ?? 'Unavailable';
  const states = state ?? before + ' / ' + after;
  const meaning = state ? state + '.'
    : before === 'Before' && after === 'Proposed' ? comparisonCaption
      : 'Read values from ' + before.toLowerCase() + ' to ' + after.toLowerCase() + '.';
  const unavailable = dimensions.filter(item => item.hasDistribution === false)
    .map(item => (item.plural ?? item.label).toLowerCase());
  const facilityKeys = ['Operator', 'DataCenter', 'RegisteredOwner'];
  const hasFacilities = dimensions.some(item => facilityKeys.includes(item.key) && item.hasDistribution !== false);

  const grid = keys => styled('div', 'topology-dimensions', keys.map(key => {
    const item = dimensions.find(dimension => dimension.key === key);
    if (!item || item.hasDistribution === false) return null;
    const groups = composition.filter(row => row.key === item.key);
    const figures = rows => el('dl', rows.map(([name, value]) => el('div', el('dt', name), el('dd', value))));
    return styled('section', 'topology-dimension', el('h4', item.plural ?? item.label), figures([
      ['Distinct groups', deltaNode(item.distinct)],
      ['Largest share', showStates(item.largestShares)],
      ['Nodes with missing grouping', deltaNode(item.unknown)],
      ...(concentration ? [['Groups over one third', deltaNode(item.coefficient)]] : []),
    ]), el('details', el('summary', item.label + ' distribution'), figures([
      ['Largest group', deltaNode(item.largest)],
      ...(concentration ? [
        ['One-third node thresholds', showStates(item.thresholds)],
        ['Groups at fault-budget threshold', deltaNode(item.faultBudgetCoefficient)],
        ['Fault-budget node thresholds', showStates(item.faultBudgetThresholds)],
      ] : []),
    ]), groups.length ? table(['Recorded group', 'Nodes'], groups.map(row => [row.group, deltaNode(row.delta)])) : null));
  }));
  return el('details', el('summary', title),
    el('p', meaning + ' A count or share marked ≥ is a recorded minimum.'),
    grid(['Provider', 'RegisteredCountry', 'RegisteredContinent']),
    unavailable.length ? el('p', 'Registered distributions unavailable for ' + unavailable.join(', ') + '.') : null,
    concentration ? el('p', thresholdNote) : null,
    hasFacilities ? el('details', el('summary', 'Operators and data centres'), grid(facilityKeys)) : null,
    distances && el('details', el('summary', distanceTitle), el('p', distances.coverage), el('p', distanceHelp),
      table(['Registered distance', state || states], distances.columns.map(row => [row.label, deltaNode(row.delta)]))),
  );
}
