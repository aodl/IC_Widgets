import { IDL } from '@icp-sdk/core/candid';
import { analyzeFirewall, decodeFirewallPayload, describePreparedFirewall, firewallAnalysis, firewallRegistryArgument, registryFirewallRecord } from './firewall-analysis.js';
import { sha256 } from './review-case.js';
import { hex, option, principal } from './view.js';

const encoder = new TextEncoder();
const codec = IDL.Opt(IDL.Record({
  id: IDL.Opt(IDL.Record({ id: IDL.Nat64 })), status: IDL.Int32,
  executed_timestamp_seconds: IDL.Nat64, failed_timestamp_seconds: IDL.Opt(IDL.Nat64),
  proposal: IDL.Opt(IDL.Record({
    title: IDL.Opt(IDL.Text), summary: IDL.Text,
    action: IDL.Opt(IDL.Variant({ ExecuteNnsFunction: IDL.Record({ nns_function: IDL.Int32, payload: IDL.Vec(IDL.Nat8) }) })),
  })),
}));

export const firewallSchema = 'ic-widgets-firewall-case/1';
export const evidenceLimit = 2 * 1024 * 1024;
export const lifecycle = { 1: 'Open', 2: 'Rejected', 3: 'Adopted', 4: 'Executed', 5: 'Failed' };
const unhex = value => {
  if (typeof value !== 'string' || !/^(?:[0-9a-f]{2})*$/.test(value)) throw new Error('Invalid evidence bytes.');
  return Uint8Array.from(value.match(/../g) ?? [], item => parseInt(item, 16));
};

function observation(raw, id) {
  const [rows] = IDL.decode([codec], unhex(raw));
  const row = option(rows);
  const proposal = option(row?.proposal ?? []);
  if (!row || String(option(row.id)?.id) !== id) throw new Error('The raw observation identifies a different proposal.');
  return { state: row.status, executed: row.executed_timestamp_seconds, failed: option(row.failed_timestamp_seconds),
    title: option(proposal?.title ?? []), description: proposal?.summary, action: option(proposal?.action ?? [])?.ExecuteNnsFunction };
}
const eligible = row => row && [1, 3].includes(row.state) && !row.executed && !row.failed;

export function firewallInput(reply) {
  const value = reply.outcome.Ok;
  return { schema: firewallSchema, analysis: firewallAnalysis, id: String(value.proposal_id),
    registry: option(reply.registry_version)?.toString(), recordVersion: option(value.registry_record_version)?.toString(),
    key: option(value.registry_key), initial: hex(value.initial_governance),
    final: option(value.final_governance) && hex(option(value.final_governance)),
    record: option(value.registry_reply) && hex(option(value.registry_reply)),
    limitation: option(value.limitation),
    receipts: reply.receipts.map(row => ({ id: String(row.id), source: principal(row.source), method: row.method, item: row.item,
      observedNs: String(row.observed_at), argumentSha256: hex(row.argument_hash),
      replySha256: option(row.reply_hash) && hex(option(row.reply_hash)), bytes: String(row.reply_bytes), rejection: option(row.reject) })),
    physicalCalls: reply.usage.calls,
  };
}

export async function inspectFirewall(input, projection) {
  if (input?.schema !== firewallSchema || input.analysis !== firewallAnalysis || !/^[1-9][0-9]{0,19}$/.test(input.id) || BigInt(input.id) > 0xffffffffffffffffn) {
    throw new Error('Unsupported firewall case schema or proposal ID.');
  }
  if (!Array.isArray(input.receipts) || input.receipts.length > 16
      || input.receipts.some(row => !/^[1-9][0-9]{0,19}$/.test(row.id)
        || !/^[0-9]{1,20}$/.test(row.observedNs) || BigInt(row.observedNs) > 0xffffffffffffffffn)) {
    throw new Error('Invalid or oversized firewall source receipt list.');
  }
  if (encoder.encode(JSON.stringify(input)).length > evidenceLimit) throw new Error('Firewall evidence exceeds the local case size limit.');
  const initial = observation(input.initial, input.id);
  const final = input.final ? observation(input.final, input.id) : undefined;
  const result = { initial, final, limitation: input.limitation };
  if (!initial.action) return { ...result, limitation: result.limitation ?? 'No supported executable instruction in the retained observation.' };
  try {
    const instruction = decodeFirewallPayload(initial.action.nns_function, initial.action.payload);
    result.instruction = instruction;
    if (result.limitation) return result;
    if (!eligible(initial) || !eligible(final) || initial.state !== final.state
        || initial.action.nns_function !== final.action?.nns_function
        || hex(initial.action.payload) !== hex(final.action.payload)) {
      return { ...result, limitation: 'The before-state is not bracketed by matching eligible Governance observations.' };
    }
    if (!/^[1-9][0-9]{0,19}$/.test(input.registry) || input.key !== instruction.registryKey) throw new Error('The Registry key or pin does not match the instruction.');
    const registry = registryFirewallRecord(unhex(input.record));
    if (registry.version > BigInt(input.registry) || String(registry.version) !== input.recordVersion) throw new Error('The returned rule record version is inconsistent with the pin.');
    const fromSource = async (method, item, raw, arg) => {
      const bytes = unhex(raw);
      const [replySha256, argumentSha256] = await Promise.all([sha256(bytes), sha256(arg)]);
      return input.receipts.filter(row => row.method === method && row.item === item && row.replySha256 === replySha256
        && row.argumentSha256 === argumentSha256 && String(bytes.length) === row.bytes);
    };
    const registryReceipts = await fromSource('get_value', input.key, input.record, firewallRegistryArgument(input.key, BigInt(input.registry)));
    if (!registryReceipts.length) throw new Error('The raw Registry reply and pinned request do not match a retained source receipt.');
    const proposalArgument = IDL.encode([IDL.Nat64], [BigInt(input.id)]);
    const before = await fromSource('get_proposal_info', input.id, input.initial, proposalArgument);
    const after = await fromSource('get_proposal_info', input.id, input.final, proposalArgument);
    const ordered = before.some(first => registryReceipts.some(row => BigInt(row.id) > BigInt(first.id)
      && BigInt(row.observedNs) >= BigInt(first.observedNs) && after.some(last => last.source === first.source
        && BigInt(last.id) > BigInt(row.id) && BigInt(last.observedNs) >= BigInt(row.observedNs))));
    if (!ordered) throw new Error('The recorded source sequence did not bracket the Registry read.');
    result.registry = registry;
    if (projection?.Err) return { ...result, limitation: projection.Err };
    result.comparison = projection?.Ok ? describePreparedFirewall(instruction, registry, projection.Ok)
      : await analyzeFirewall(instruction, registry);
    return result;
  } catch (error) {
    return { ...result, limitation: error.message };
  }
}
