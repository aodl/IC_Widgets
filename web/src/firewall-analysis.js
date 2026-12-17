// Wire shapes and ordered mutations from dfinity/ic e6b6bfd26f49173d007dea16d0b9b2f91c4009be.
import { IDL } from '@icp-sdk/core/candid';
import { sha256 } from './review-case.js';
import { branch, hex, option } from './view.js';

export const firewallAnalysis = 'ic-widgets-firewall-analysis/1';
export const firewallFunctions = new Map([[25, 'Add'], [26, 'Remove'], [27, 'Update']]);
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const text = IDL.Text;
const scopeType = IDL.Variant({ Node: IDL.Principal, Subnet: IDL.Principal, Global: IDL.Null,
  ReplicaNodes: IDL.Null, ApiBoundaryNodes: IDL.Null, CloudEngines: IDL.Null });
const ruleFields = { ipv4_prefixes: IDL.Vec(text), ipv6_prefixes: IDL.Vec(text), ports: IDL.Vec(IDL.Nat32),
  action: IDL.Int32, comment: text, user: IDL.Opt(text), direction: IDL.Opt(IDL.Int32) };
const instructionFields = { scope: scopeType, positions: IDL.Vec(IDL.Int32), expected_hash: text };
const key = label => '_' + Array.from(encoder.encode(label)).reduce((hash, n) => (Math.imul(hash, 223) + n) >>> 0, 0) + '_';
const rejectFields = (value, fields) => {
  if (!Object.keys(value).every(name => fields.includes(name))) throw new Error('Unsupported fields in the firewall instruction.');
};

export function decodeFirewallPayload(fn, bytes) {
  const operation = firewallFunctions.get(fn);
  if (!operation) throw new Error('This executable function is outside Firewall Review.');
  if (bytes.length > 256 * 1024) throw new Error('The firewall instruction exceeds the review size limit.');
  const fields = operation === 'Remove' ? instructionFields : { ...instructionFields, rules: IDL.Vec(IDL.Record(ruleFields)) };
  const [unknown] = IDL.decode([IDL.Unknown], bytes);
  rejectFields(unknown, Object.keys(fields).map(key));
  for (const row of unknown[key('rules')] ?? []) rejectFields(row, Object.keys(ruleFields).map(key));
  const [instruction] = IDL.decode([IDL.Record(fields)], bytes);
  const scope = branch(instruction.scope);
  const scoped = instruction.scope[scope];
  const suffix = { Global: 'global', ReplicaNodes: 'replica_nodes', ApiBoundaryNodes: 'api_boundary_nodes',
    CloudEngines: 'cloud_engines', Node: 'node', Subnet: 'subnet' }[scope];
  const registryKey = 'firewall_rules_' + suffix + (scoped === null ? '' : '_' + scoped.toText());
  const rules = (instruction.rules ?? []).map(row => ({ ...row, ports: Array.from(row.ports), user: option(row.user), direction: option(row.direction) }));
  if (!/^[A-F0-9]{64}$/.test(instruction.expected_hash)) throw new Error('Invalid expected result SHA-256.');
  return { operation, scope, registryKey, positions: Array.from(instruction.positions), rules, expectedHash: instruction.expected_hash };
}

function pbFields(input) {
  let offset = 0;
  const fields = [];
  const read = () => {
    let value = 0n;
    for (let shift = 0n; offset < input.length && shift < 70n; shift += 7n) {
      const next = input[offset++];
      value |= BigInt(next & 127) << shift;
      if (next < 128) {
        if (value > 0xffffffffffffffffn) break;
        return value;
      }
    }
    throw new Error('Malformed protobuf varint.');
  };
  while (offset < input.length) {
    const tag = read();
    const wire = tag & 7n;
    const field = Number(tag >> 3n);
    if (field <= 0 || field > 0x1fffffff) throw new Error('Invalid protobuf field number.');
    if (wire === 0n) fields.push([field, read()]);
    else if (wire === 2n) {
      const size = read();
      if (size > input.length - offset) throw new Error('Truncated protobuf field.');
      fields.push([field, input.subarray(offset, offset + Number(size))]);
      offset += Number(size);
    } else throw new Error('Unsupported protobuf wire type.');
  }
  return fields;
}
const asBytes = value => {
  if (!(value instanceof Uint8Array)) throw new Error('Expected protobuf bytes.');
  return value;
};
const asUint = value => {
  if (typeof value !== 'bigint' || value > 0xffffffffn) throw new Error('Invalid protobuf field value.');
  return Number(value);
};
function packedPorts(bytes) {
  // Each packed uint32 has the same wire representation as an unpacked field's value.
  const packed = [];
  for (let index = 0; index < bytes.length;) {
    let shift = 0, value = 0, done = false;
    while (index < bytes.length && shift <= 28) {
      const byte = bytes[index++];
      value += (byte & 127) * 2 ** shift;
      shift += 7;
      if (byte < 128) { done = true; break; }
    }
    if (!done || value > 0xffffffff) throw new Error('Malformed packed ports.');
    packed.push(value);
  }
  return packed;
}

function readRule(bytes) {
  const rule = { ipv4_prefixes: [], ipv6_prefixes: [], ports: [], action: 0, comment: '' };
  const seen = new Set();
  for (const [field, value] of pbFields(bytes)) {
    if (field >= 4 && seen.has(field)) throw new Error('Duplicate singular firewall rule field.');
    seen.add(field);
    switch (field) {
      case 1: rule.ipv4_prefixes.push(decoder.decode(asBytes(value))); break;
      case 2: rule.ipv6_prefixes.push(decoder.decode(asBytes(value))); break;
      case 3: rule.ports.push(...(typeof value === 'bigint' ? [asUint(value)] : packedPorts(value))); break;
      case 4: rule.action = asUint(value); break;
      case 5: rule.comment = decoder.decode(asBytes(value)); break;
      case 6: rule.user = decoder.decode(asBytes(value)); break;
      case 7: rule.direction = asUint(value); break;
      default: throw new Error('Unsupported field in the stored firewall rule.');
    }
  }
  return rule;
}

export function registryFirewallRecord(raw) {
  if (raw.length > 384 * 1024) throw new Error('The firewall record exceeds the review size limit.');
  const fields = pbFields(raw);
  const one = field => {
    const values = fields.filter(row => row[0] === field);
    if (values.length > 1) throw new Error('Duplicate Registry response field.');
    return values[0]?.[1];
  };
  const error = one(1), version = one(2), value = one(3);
  if (error || !value || typeof version !== 'bigint' || version === 0n) throw new Error('Pinned Registry rule record unavailable.');
  const entries = pbFields(asBytes(value)).map(([field, bytes]) => {
    if (field !== 1) throw new Error('Unsupported field in the Registry rule set.');
    return readRule(asBytes(bytes));
  });
  return { version, entries, encoded: value };
}

const varint = value => {
  let remaining = BigInt(value);
  const bytes = [];
  while (remaining > 127n) {
    bytes.push(Number(remaining & 127n) | 128);
    remaining >>= 7n;
  }
  bytes.push(Number(remaining));
  return bytes;
};
const blob = (field, bytes) => [field * 8 + 2, ...varint(bytes.length), ...bytes];
const string = (field, value) => blob(field, encoder.encode(value));
const uint = (field, value) => [field * 8, ...varint(value)];

// RegistryGetValueRequest carries the requested version as a protobuf wrapper.
export const firewallRegistryArgument = (registryKey, version) => Uint8Array.from([
  ...blob(1, uint(1, version)), ...string(2, registryKey),
]);

function encodeRule(row) {
  return [
    ...row.ipv4_prefixes.flatMap(value => string(1, value)),
    ...row.ipv6_prefixes.flatMap(value => string(2, value)),
    ...(row.ports.length ? blob(3, row.ports.flatMap(varint)) : []),
    ...(row.action ? uint(4, row.action) : []),
    ...(row.comment ? string(5, row.comment) : []),
    ...(row.user !== undefined ? string(6, row.user) : []),
    ...(row.direction !== undefined ? uint(7, row.direction) : []),
  ];
}

function parsePrefix(value, bits) {
  const [address, length, ...rest] = value.split('/');
  if (rest.length || !/^(?:0|[1-9][0-9]{0,2})$/.test(length) || Number(length) > bits) throw new Error('Invalid CIDR: ' + value);
  const ipv4 = input => {
    const bytes = input.split('.');
    if (bytes.length !== 4 || bytes.some(part => !/^(?:0|[1-9][0-9]{0,2})$/.test(part) || Number(part) > 255)) throw new Error('Invalid IPv4: ' + value);
    return bytes.reduce((sum, part) => sum * 256n + BigInt(part), 0n);
  };
  let numeric;
  if (bits === 32) numeric = ipv4(address);
  else {
    let groups = address.toLowerCase();
    if (groups.includes('.')) {
      const boundary = groups.lastIndexOf(':') + 1;
      const last = ipv4(groups.slice(boundary));
      groups = groups.slice(0, boundary) + (last >> 16n).toString(16) + ':' + (last & 65535n).toString(16);
    }
    const halves = groups.split('::');
    const parts = halves.map(part => part ? part.split(':') : []);
    const present = parts.flat();
    if (halves.length > 2 || present.some(part => !/^[0-9a-f]{1,4}$/.test(part))
        || (halves.length === 1 ? present.length !== 8 : present.length >= 8)) throw new Error('Invalid IPv6: ' + value);
    const expanded = halves.length === 1 ? present : [...parts[0], ...Array(8 - present.length).fill('0'), ...parts[1]];
    numeric = expanded.reduce((sum, part) => sum * 65536n + BigInt('0x' + part), 0n);
  }
  const span = 1n << BigInt(bits - Number(length));
  const first = numeric / span * span;
  return { first, last: first + span - 1n };
}

function validateRule(row) {
  if (![0, 1, 2, 3].includes(row.action) || (row.direction !== undefined && ![0, 1, 2].includes(row.direction))) {
    throw new Error('Unsupported firewall action or direction.');
  }
  if (row.ports.some(value => !Number.isInteger(value) || value < 0 || value > 65535)) throw new Error('Firewall port outside the supported range.');
  if (row.ipv4_prefixes.length + row.ipv6_prefixes.length > 256 || row.ports.length > 256
      || row.comment.length > 4096 || (row.user?.length ?? 0) > 1024) throw new Error('Firewall rule exceeds the review size limit.');
  for (const address of row.ipv4_prefixes) parsePrefix(address, 32);
  for (const address of row.ipv6_prefixes) parsePrefix(address, 128);
}

export function simulateFirewall(before, instruction) {
  const { positions, rules, operation } = instruction;
  if (before.length > 256 || positions.length > 64 || rules.length > 64) throw new Error('Rule set exceeds the review size limit.');
  if (positions.some(pos => !Number.isInteger(pos) || pos < 0 || pos > 0x7fffffff)
      || (operation !== 'Remove' && positions.length !== rules.length)) throw new Error('Invalid firewall rule positions or rule count.');
  [...before, ...rules].forEach(validateRule);
  const after = before.map((rule, index) => ({ rule, beforeIndex: index }));
  if (operation === 'Add') {
    const insertions = positions.map((position, index) => ({ position, index })).sort((a, b) => a.position - b.position);
    insertions.forEach(({ position, index }, offset) => {
      if (position > before.length) throw new Error('Insertion position is outside the baseline.');
      after.splice(position + offset, 0, { rule: rules[index], instructionIndex: index });
    });
  } else if (operation === 'Remove') {
    for (const position of [...positions].sort((a, b) => b - a)) {
      if (position >= after.length) throw new Error('Removal position is outside the remaining rule set.');
      after.splice(position, 1);
    }
  } else if (operation === 'Update') {
    positions.forEach((position, index) => {
      if (position >= after.length) throw new Error('Update position is outside the baseline.');
      after[position] = { rule: rules[index], beforeIndex: position, instructionIndex: index };
    });
  } else throw new Error('Unsupported firewall mutation.');
  return after;
}

export async function firewallHash(rows) {
  return (await sha256(Uint8Array.from(rows.flatMap(encodeRule)))).toUpperCase();
}

export function describePermissions(before, after, reverse = false) {
  const prefixes = row => row.ipv4_prefixes.length + row.ipv6_prefixes.length;
  if (before.reduce((count, row) => count + prefixes(row), 0) > 2048
      || after.reduce((count, row) => count + prefixes(row.rule) * row.rule.ports.length, 0) > 4096) {
    throw new Error('Address and port combinations exceed the scoped analysis limit.');
  }
  const lookups = before.flatMap((candidate, index) => [[32, candidate.ipv4_prefixes], [128, candidate.ipv6_prefixes]]
    .flatMap(([bits, addresses]) => addresses.map(address => ({ index, bits, candidate, ...parsePrefix(address, bits) }))));
  return after.flatMap(({ rule, instructionIndex }, afterIndex) => {
    if (instructionIndex === undefined || rule.action !== 1) return [];
    return [[32, rule.ipv4_prefixes], [128, rule.ipv6_prefixes]].flatMap(([bits, addresses]) => addresses.flatMap(address => {
      const range = parsePrefix(address, bits);
      return rule.ports.map(port => {
        const matches = lookups.filter(({ bits: size, first, last, candidate }) =>
          size === bits && first <= range.last && range.first <= last && candidate.ports.includes(port)
          && (candidate.direction === 2) === (rule.direction === 2));
        const covering = matches.filter(({ first, last, candidate }) =>
          candidate.action === 1 && first <= range.first && last >= range.last && candidate.user === rule.user);
        const conflicting = matches.filter(({ candidate }) => [2, 3].includes(candidate.action));
        const comparison = covering.length ? (reverse ? 'Allowance still listed' : 'Repeats listed allowance')
          : matches.length ? 'Partial, differently qualified or conflicting overlap' : reverse ? 'Scoped allowance removed' : 'New scoped allowance';
        return { address, port, afterIndex, comparison, overlappingIndices: matches.map(row => row.index),
          conflictingIndices: conflicting.map(row => row.index) };
      });
    }));
  });
}

export async function analyzeFirewall(instruction, record) {
  const after = simulateFirewall(record.entries, instruction);
  const [baselineHash, resultHash] = await Promise.all([firewallHash(record.entries), firewallHash(after.map(row => row.rule))]);
  return describeComparison(instruction, record, after, baselineHash, resultHash);
}

export function describePreparedFirewall(instruction, record, projection) {
  const { order, baseline_hash, result_hash } = projection;
  if (order.length > 320 || baseline_hash.length !== 32 || result_hash.length !== 32) {
    throw new Error('The certified Firewall projection exceeds its bounds.');
  }
  const after = order.map(position => {
    if ('Retained' in position) {
      const beforeIndex = position.Retained;
      const rule = record.entries[beforeIndex];
      if (!rule) throw new Error('The certified result refers to a rule outside the baseline.');
      return { rule, beforeIndex };
    }
    const [beforeIndex, instructionIndex] = position.Updated ?? [undefined, position.Inserted];
    const rule = instruction.rules[instructionIndex];
    if (!rule || (beforeIndex !== undefined && !record.entries[beforeIndex])) {
      throw new Error('The certified result refers to an unavailable Firewall rule.');
    }
    return { rule, beforeIndex, instructionIndex };
  });
  return describeComparison(instruction, record, after, hex(baseline_hash).toUpperCase(), hex(result_hash).toUpperCase());
}

function describeComparison(instruction, record, after, baselineHash, resultHash) {
  const remaining = new Map(after.filter(row => row.beforeIndex !== undefined).map(row => [row.beforeIndex, row]));
  const removed = record.entries.flatMap((rule, beforeIndex) => {
    const retained = remaining.get(beforeIndex);
    return !retained || retained.instructionIndex !== undefined ? [{ rule, instructionIndex: beforeIndex }] : [];
  });
  return { after, baselineHash, resultHash, matched: resultHash === instruction.expectedHash,
    permissions: [...describePermissions(record.entries, after.filter(row => row.instructionIndex !== undefined)),
      ...describePermissions(after.map(row => row.rule), removed, true)] };
}
