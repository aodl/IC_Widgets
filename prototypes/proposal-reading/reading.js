// Descriptions follow the pinned replay packages. The historical voting window is not reconstructed.
const cases = [
  { id: '144954', name: 'Replace one member of tdb26', decision: 'Recorded open', lane: 'Recorded open',
    pin: '66,013', review: 'membership.md', steps: ['40 before', '40 projected'], change: 'One node moves into the committee at sh1. One leaves at zh2.',
    limit: 'Only the target subnet was checked for this comparison.',
    maps: [['membership.png', 'Registered locations for the Membership change']] },
  { id: '145487', name: 'Move routing from qj5wi to pae4o', decision: 'Historical routing check', lane: 'Other retained cases',
    pin: '67,096', review: 'merge.md', steps: ['qj5wi routes', 'pae4o · 13 members'],
    change: 'The destination’s existing committee would host the moved routes.',
    limit: 'Ten overlaps in eleven observed source ranges. Inventory incomplete. Full topology unavailable.',
    maps: [['merge.png', 'Destination registered committee']] },
  { id: '145276', name: 'Split a subnet after preparation', decision: 'Historical projected comparison', lane: 'Other retained cases',
    pin: '66,961', review: 'split.md', steps: ['13 observed', '26 projected', '13 + 13'],
    change: 'The same projected parent would yield two independent 13-member committees.',
    limit: 'The 26-node parent depends on the explicit 13 → 16 → 20 → 26 preparation sequence.',
    maps: [['split-remaining.png', 'Projected remaining subnet'], ['split-new.png', 'Projected new subnet']] },
];
const make = (tag, ...children) => {
  const node = document.createElement(tag);
  node.append(...children);
  return node;
};
const overview = document.querySelector('#overview');
const detail = document.querySelector('#detail');
const statistics = make('ul', ...['3 retained results', '1 recorded open', 'Current voting unknown'].map(value => make('li', value)));
statistics.className = 'statistics';
overview.append(statistics);
function card(row) {
  const button = make('button', 'Open #' + row.id);
  button.onclick = () => {
    const back = make('button', 'Back to results');
    back.onclick = () => {
      detail.hidden = true;
      overview.hidden = false;
      button.focus();
    };
    const review = Object.assign(make('a', 'Read the complete retained Markdown'), { href: './reviews/' + row.review });
    detail.replaceChildren(back, make('h2', row.name), make('p', row.change), make('p', 'Registry ' + row.pin + '. ' + row.limit),
      make('p', review),
      ...row.maps.map(([file, label]) => {
        const image = Object.assign(make('img'), { src: './maps/' + file, alt: label });
        return make('figure', image, make('figcaption', label));
      }));
    overview.hidden = true;
    detail.hidden = false;
    detail.tabIndex = -1;
    detail.focus();
  };
  const line = make('p', row.steps.join(' → '));
  line.className = 'change';
  return make('li', make('h2', row.name), make('p', '#' + row.id + ' · ' + row.decision), line,
    make('p', row.change), make('p', row.limit), button);
}
const laneMode = new URLSearchParams(location.search).get('layout') === 'lanes';
if (laneMode) {
  const lanes = make('div');
  lanes.className = 'lanes';
  const selector = make('select');
  selector.setAttribute('aria-label', 'Decision lane');
  for (const label of ['Recorded open', 'Other retained cases']) {
    const lane = make('section', make('h2', label), make('ul', ...cases.filter(row => row.lane === label).map(card)));
    lane.dataset.lane = label;
    lanes.append(lane);
    selector.append(make('option', label));
  }
  function selectLane() {
    for (const lane of lanes.children) lane.classList.toggle('selected', lane.dataset.lane === selector.value);
  }
  selector.addEventListener('change', selectLane);
  selectLane();
  overview.append(selector, lanes);
} else {
  overview.append(make('ul', ...cases.map(card)));
}
