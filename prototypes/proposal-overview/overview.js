import { cases } from './cases.js';

const overview = document.querySelector('#overview');
const detail = document.querySelector('#detail');
const proposals = document.querySelector('#proposals');
const scope = document.querySelector('#scope');
const subjectFirst = new URLSearchParams(location.search).get('order') === 'subject';
let previousLink;
let overviewScroll = 0;

function element(tag, value) {
  const node = document.createElement(tag);
  if (typeof value === 'string') node.textContent = value;
  else if (value) node.append(...value);
  return node;
}

function proposalList(rows) {
  const list = element('ul');
  list.className = 'proposals';
  list.setAttribute('role', 'list');
  for (const row of rows) {
    const link = element('a', row.title);
    link.href = '#' + row.id;
    link.addEventListener('click', () => {
      previousLink = link;
      overviewScroll = window.scrollY;
    });
    list.append(element('li', [
      element('h3', [link]),
      element('p', row.decision + ' · ' + row.voting),
      element('p', row.result),
      element('p', row.limitation),
    ]));
  }
  return list;
}

function showOverview() {
  const rows = cases.filter(row => scope.value === 'all'
    || (scope.value === 'open' && row.decision === 'Awaiting a decision')
    || (scope.value === 'voting' && row.voting === 'Accepting votes'));
  proposals.replaceChildren();
  if (!subjectFirst) {
    proposals.append(element('h2', 'Proposed changes'), proposalList(rows));
    return;
  }
  for (const subject of new Set(rows.map(row => row.subject))) {
    proposals.append(element('h2', subject), proposalList(rows.filter(row => row.subject === subject)));
  }
}

function committee(state) {
  const dots = element('div');
  dots.className = 'committee-dots';
  dots.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < state.count; i++) {
    const member = element('span');
    if (i < (state.changed ?? 0)) member.className = 'replacement';
    dots.append(member);
  }
  const text = state.count + ' members' + (state.changed ? ', including ' + state.changed + ' replacements' : '');
  return element('li', [element('h3', state.label), element('p', text), dots]);
}

function navigate() {
  const row = cases.find(item => '#' + item.id === location.hash);
  overview.hidden = Boolean(row);
  detail.hidden = !row;
  if (!row) {
    if (previousLink?.isConnected) {
      previousLink.focus({preventScroll: true});
      window.scrollTo(0, overviewScroll);
    }
    return;
  }
  const back = element('a', 'Back to proposals');
  back.href = '#';
  back.addEventListener('click', event => {
    if (!previousLink?.isConnected) return;
    event.preventDefault();
    history.back();
  });
  const heading = element('h1', row.title);
  heading.tabIndex = -1;
  detail.replaceChildren(back, heading, element('p', row.decision + ' · ' + row.voting),
    element('h2', 'Proposed result'), element('p', row.result), element('p', row.limitation));
  if (row.states) {
    const list = element('ul', row.states.map(committee));
    list.className = 'committees';
    list.setAttribute('role', 'list');
    detail.append(element('h2', 'Committee comparison'), list);
  }
  if (row.comparison) detail.append(element('p', row.comparison));
  detail.append(element('details', [
    element('summary', 'Technical evidence'),
    element('p', row.evidence),
  ]));
  heading.focus();
}

scope.addEventListener('change', showOverview);
window.addEventListener('hashchange', navigate);
showOverview();
navigate();
