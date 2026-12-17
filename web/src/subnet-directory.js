export function filterSubnets(ids, query) {
  const fragment = query.trim().toLowerCase();
  return fragment ? ids.filter(id => id.toLowerCase().includes(fragment)) : ids;
}
