const unavailable = 'Unavailable from captured evidence';

export const configurationText = node => ({
  ipv4: node.ipv4 ?? (node.configurationKnown ? 'Not recorded' : unavailable),
  domain: node.domain ?? (node.configurationKnown ? 'Not recorded' : unavailable),
});

export function ipv4Quality(value) {
  if (value === undefined) return 'absent';
  if (!/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(value)) return 'malformed';
  const [a, b, c, d] = value.split('.').map(Number);
  if ([a, b, c, d].some(part => part > 255)) return 'malformed';
  if (a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && (b === 168 || (b === 0 && (c === 2 || (c === 0 && ![9, 10].includes(d))))))
      || (a === 198 && ([18, 19].includes(b) || (b === 51 && c === 100)))
      || (a === 203 && b === 0 && c === 113)) return 'special-use';
  return 'public-format';
}

export function usableBoundaryDomain(domain) {
  if (typeof domain !== 'string' || domain.length > 254) return false;
  const labels = domain.replace(/\.$/, '').split('.');
  return labels.length > 1 && /[a-z]/i.test(labels.at(-1))
    && labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

export function boundaryConfiguration(members, assignmentComplete) {
  const pool = members.filter(node => node.role !== 'Removed');
  const added = pool.filter(node => node.role === 'Added');
  if (!added.length) return [];
  const concerns = [];
  const addresses = new Map();
  for (const node of pool) {
    const quality = ipv4Quality(node.ipv4);
    if (quality === 'public-format' || quality === 'special-use') {
      const entries = addresses.get(node.ipv4) ?? [];
      entries.push(node.dc ?? node.id);
      addresses.set(node.ipv4, entries);
    }
  }
  for (const [address, sites] of addresses) {
    if (sites.length > 1) concerns.push('IPv4 ' + address + ' is recorded more than once in the proposed pool (' + sites.join(', ') + ').');
  }
  for (const node of added) {
    const id = node.dc ?? node.id;
    if (!node.configurationKnown) {
      concerns.push('Incoming address and domain evidence unavailable (' + id + ').');
      continue;
    }
    const quality = ipv4Quality(node.ipv4);
    const domain = usableBoundaryDomain(node.domain);
    if (quality !== 'public-format') concerns.push('Incoming IPv4 is ' + quality + ' (' + id + ').');
    if (!domain) concerns.push('Incoming registered domain is ' + (node.domain === undefined ? 'absent' : 'not in usable hostname format') + ' (' + id + ').');
    if (domain && pool.some(other => other.id !== node.id && typeof other.domain === 'string'
        && other.domain.toLowerCase().replace(/\.$/, '') === node.domain.toLowerCase().replace(/\.$/, ''))) {
      concerns.push('Incoming domain is equivalent to another registered hostname in the proposed pool (' + id + ').');
    }
  }
  if (concerns.length) return concerns.map(note => 'Operational configuration: ' + note);
  if (assignmentComplete && pool.every(node => node.configurationKnown)) {
    return [added.length === 1 ? 'Incoming node unassigned, with IPv4 and domain configured.'
      : 'Incoming nodes unassigned, with IPv4 and domain configured.'];
  }
  return [];
}
