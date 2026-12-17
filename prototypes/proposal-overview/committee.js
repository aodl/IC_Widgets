export function committee({ label, count, changed = 0, changeLabel = 'replacements' }) {
  const item = document.createElement('li');
  const heading = document.createElement('h3');
  heading.textContent = label;
  const summary = document.createElement('p');
  summary.textContent = count + ' members' + (changed ? ' · ' + changed + ' ' + changeLabel : '');
  const dots = document.createElement('div');
  dots.className = 'committee-dots';
  dots.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < count; index++) {
    const member = document.createElement('span');
    if (index < changed) member.className = 'replacement';
    dots.append(member);
  }
  item.append(heading, summary, dots);
  return item;
}
