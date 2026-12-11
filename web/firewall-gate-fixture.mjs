import { IDL } from '@icp-sdk/core/candid';
import { firewallHash, simulateFirewall } from './src/firewall-analysis.js';

const { Record, Variant, Vec, Opt, Text, Int32, Nat32, Null } = IDL;
const rule = Record({ ipv4_prefixes: Vec(Text), ipv6_prefixes: Vec(Text), ports: Vec(Nat32),
  action: Int32, comment: Text, user: Opt(Text), direction: Opt(Int32) });
const scopeType = Variant({ ReplicaNodes: Null, Global: Null });
const withRules = Record({ scope: scopeType, positions: Vec(Int32), rules: Vec(rule), expected_hash: Text });
const withoutRules = Record({ scope: scopeType, positions: Vec(Int32), expected_hash: Text });

const row = (ipv6_prefixes, action) => ({ ipv4_prefixes: [], ipv6_prefixes, ports: [8080], action, comment: 'Synthetic gate' });
const baseline = [row(['2001:db8:1::/48'], 1), row(['2001:db8:2::/48'], 2)];
const addition = row(['2001:db8:10::/48', '2001:db8:1:1::/64', '2001:db8:2:1::/64'], 1);
const selected = { operation: 'Add', positions: [2], rules: [addition] };
const earlier = simulateFirewall(baseline, selected).map(entry => entry.rule);

const definitions = [
  [990505, 25, 'ReplicaNodes', selected, baseline],
  [990504, 27, 'ReplicaNodes', { operation: 'Update', positions: [0], rules: [row(['2001:db8:3::/48'], 1)] }, earlier],
  [990503, 25, 'Global', { operation: 'Add', positions: [0], rules: [addition] }, []],
  [990502, 26, 'ReplicaNodes', { operation: 'Remove', positions: [1], rules: [] }, baseline],
  [990501, 25, 'ReplicaNodes', { operation: 'Add', positions: [0], rules: [addition] }, baseline],
];

const blob = bytes => 'blob "' + Array.from(bytes, byte => '\\' + byte.toString(16).padStart(2, '0')).join('') + '"';
const commands = [];
const proposals = [];
for (const [id, fn, scope, instruction, before] of definitions) {
  const expected_hash = await firewallHash(simulateFirewall(before, instruction).map(entry => entry.rule));
  const value = { scope: { [scope]: null }, positions: instruction.positions, expected_hash };
  if (fn !== 26) value.rules = instruction.rules.map(item => ({ ...item, user: [], direction: [] }));
  const payload = IDL.encode([fn === 26 ? withoutRules : withRules], [value]);
  proposals.push([id, fn, Array.from(payload)]);
  commands.push('record {' + id + ' : nat64; ' + fn + ' : int32; ' + blob(payload) + '}');
}
// The pinned synthetic baseline uses only IPv6, packed ports, action and comment.
function encodeBaselineRule(item) {
  const bytes = (tag, value) => [tag, value.length, ...value];
  const text = value => [...new TextEncoder().encode(value)];
  return [...bytes(18, text(item.ipv6_prefixes[0])), ...bytes(26, [0x90, 0x3f]),
    32, item.action, ...bytes(42, text(item.comment))];
}
const encodeBaseline = rules => rules.flatMap(item => {
  const bytes = encodeBaselineRule(item);
  return [10, bytes.length, ...bytes];
});
const replica = encodeBaseline(baseline);
const refreshed_replica = encodeBaseline([baseline[0], row(['2001:db8:20::/48'], 2)]);
console.log(process.argv.includes('--json') ? JSON.stringify({ proposals, replica, refreshed_replica, global: [] })
  : '(vec {' + commands.join(';') + '}, ' + blob(replica) + ', ' + blob([]) + ')');
