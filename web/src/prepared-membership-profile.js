import { nodeMap } from './map-interaction.js';
import { comparisonCaption, compositionDimensions, compositionRows, distanceSummary,
  memberEvidence, shortIds, thresholdNote } from './detail-model.js';
import { branch, deltaNode, el, principal, table } from './view.js';

function choose(label, entries) {
  const input = el('select', entries.map(([value, text]) => Object.assign(el('option', text), { value })));
  return { input, label: el('label', label, input) };
}

function topologyComparison(before, after) {
  const distributions = state => new Map(state.distributions.map(([key, row]) => [branch(key), row]));
  const prior = distributions(before);
  const projected = distributions(after);
  const dimensions = compositionDimensions(prior, projected);
  const rows = compositionRows(prior, projected);
  const distances = distanceSummary(before.distances, after.distances);
  return el('details', el('summary', 'Registered topology comparison'),
    el('p', comparisonCaption + ' A count marked ≥ is a recorded minimum.'),
    table(['Group type', 'Distinct groups', 'Largest group', 'Nodes with missing grouping', 'Groups over one third'],
      dimensions.map(item => [item.label, deltaNode(item.distinct), deltaNode(item.largest),
        deltaNode(item.unknown), deltaNode(item.coefficient)])),
    el('p', thresholdNote),
    distances && el('div', el('p', distances.coverage),
      table(['Registered distance', 'Before and result'], distances.columns.map(row => [row.label, deltaNode(row.delta)]))),
    ...dimensions.flatMap(item => {
      const groups = rows.filter(row => row.key === item.key);
      return groups.length ? [el('details', el('summary', item.label + ' distribution'),
        table(['Recorded group', 'Nodes'], groups.map(row => [row.group, deltaNode(row.delta)])))] : [];
    }));
}

export function mountPreparedMembership({ review, membership }) {
  const subnets = new Map(review.report.scenarios[0]?.subnets.map(([id, view]) => [principal(id), view]));
  const profiles = new Map(membership?.comparisons.map(([id, profile]) => [principal(id), profile]));
  const evidence = {
    Nodes: new Map(membership?.nodes.map(([id, record]) => [principal(id), [id, record]])),
    Operators: new Map(membership?.operators.map(([id, record]) => [principal(id), [id, record]])),
    DataCenters: new Map(membership?.data_centers.map(([id, record]) => [id, [id, record]])),
  };
  const ids = [...subnets.keys()];
  const labels = shortIds(ids);
  const subnet = choose('Affected subnet', ids.map(id => [id, labels.get(id)]));
  const body = el('div');
  const section = el('section', el('h2', 'Proposed committee changes'),
    ids.length > 1 ? subnet.label : null, body);
  let map;

  function render(subnetId) {
    map?.dispose();
    map = undefined;
    if (!subnetId) {
      body.replaceChildren(el('p', 'No affected subnet roster could be established from the checked records.'));
      return;
    }
    const view = subnets.get(subnetId);
    const result = view.after_steps[0]?.[0];
    const heading = el('h3', 'Subnet ' + labels.get(subnetId));
    heading.title = subnetId;
    const record = el('p', 'Observed committee: ' + view.baseline.member_count + ' nodes.');
    if (!result) {
      body.replaceChildren(heading, record, el('p', 'Projected committee unavailable.'));
      return;
    }
    const summary = el('p', 'The proposed result has ' + result.member_count + ' nodes. '
      + result.added.length + ' join and ' + result.removed.length + ' leave.');
    const profile = profiles.get(subnetId);
    if (!profile) {
      body.replaceChildren(heading, summary, record,
        el('p', 'This revision contains the committee counts. A location map and enriched topology comparison are unavailable.'));
      return;
    }
    const selection = choose('Map view', [
      ['result', 'Resulting committee'], ['changes', 'Before and after changes'],
    ]);
    const surface = el('div');
    const membersWithRoles = Object.entries({ Removed: result.removed, Added: result.added, Retained: result.retained })
      .flatMap(([role, nodes]) => nodes.map(id => memberEvidence(evidence, principal(id), role, { work: 'settled' })));
    const nodeLabels = shortIds(membersWithRoles.map(member => member.id));
    membersWithRoles.forEach(member => { member.label = nodeLabels.get(member.id); });
    function renderMap() {
      map?.dispose();
      const resultOnly = selection.input.value === 'result';
      const title = resultOnly ? 'Resulting committee' : 'Before and after changes';
      map = nodeMap({ existing: resultOnly, membershipLabel: resultOnly ? 'Result members' : 'Subnet members' });
      map.section.querySelector('h3').textContent = title;
      map.section.querySelector('.map-frame').setAttribute('aria-label', title + ' registered locations');
      surface.replaceChildren(map.section);
      const members = resultOnly ? membersWithRoles.filter(member => member.role !== 'Removed')
        .map(member => ({ ...member, role: 'Retained' })) : membersWithRoles;
      map.update({ key: subnetId + '/' + selection.input.value, members });
    }
    selection.input.addEventListener('change', renderMap);
    body.replaceChildren(heading, summary, record, selection.label, surface, topologyComparison(profile.baseline, profile.selected));
    renderMap();
  }

  subnet.input.addEventListener('change', () => render(subnet.input.value));
  render(ids[0]);
  return { section, dispose: () => map?.dispose() };
}
