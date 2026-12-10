import { Actor, HttpAgent } from '@icp-sdk/core/agent';
import { IDL, idlLabelToId } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';
import { idlFactory } from './src/reviewer.did.js';
import { saveableSplitCase } from './src/split-case.js';
import { verifyPreparedSnapshot } from './prepared-spike-proof.mjs';

const bytes = IDL.Vec(IDL.Nat8);
export const preparedRead = IDL.Record({ snapshot_bytes: bytes, certificate: IDL.Opt(bytes) });
const snapshotType = IDL.Record({
  proposal: IDL.Opt(IDL.Nat64),
  observed: IDL.Opt(IDL.Record({
    decision_status: IDL.Int32,
    reward_status: IDL.Opt(IDL.Int32),
    deadline_seconds: IDL.Opt(IDL.Nat64),
    received_at_ns: IDL.Nat64,
    receipt_sha256: bytes,
  })),
  complete_discovery: IDL.Bool,
  result: IDL.Opt(bytes),
  result_sha256: IDL.Opt(bytes),
  result_schema: IDL.Opt(IDL.Nat16),
  state: IDL.Text,
  source_calls: IDL.Nat32,
});
const methods = idlFactory({ IDL }).fieldsAsObject();
const response = methods.review_on_demand.retTypes[0].alternativesAsObject[idlLabelToId('Ok')].fieldsAsObject;
const splitResponse = methods.observe_subnet_split.retTypes[0].alternativesAsObject[idlLabelToId('Ok')];
const sourceReplyType = IDL.Record({
  observation: IDL.Nat64, argument: bytes, reply: IDL.Opt(bytes),
});
const resultTypes = [
  IDL.Nat16, IDL.Record({ governance: IDL.Principal, registry: IDL.Principal }),
  response[idlLabelToId('outcome')].alternativesAsObject[idlLabelToId('Ok')], response[idlLabelToId('receipts')],
];

async function matchesDigest(value, expected) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', value));
  return expected?.length === digest.length && digest.every((byte, index) => byte === expected[index]);
}

async function verifySourceReplies(wire, receipts) {
  const pending = new Map(receipts.filter(row => row.method !== 'list_proposals').map(row => [row.id, row]));
  for (const row of wire) {
    const receipt = pending.get(row.observation);
    const [reply] = row.reply;
    if (!receipt || !await matchesDigest(row.argument, receipt.argument_hash)
        || (reply === undefined
          ? !receipt.reject.length || receipt.reply_hash.length || receipt.reply_bytes !== 0n
          : receipt.reject.length || BigInt(reply.length) !== receipt.reply_bytes
            || !await matchesDigest(reply, receipt.reply_hash[0]))) {
      throw new Error('The source replies do not match their certified receipts.');
    }
    pending.delete(row.observation);
  }
  if (pending.size) throw new Error('The certified source archive is incomplete.');
  return wire;
}

export async function readPreparedReply(reply, trust, { historical = false } = {}) {
  const { snapshot_bytes: data, certificate: [certificate] } = reply;
  if (!certificate || data.length > 300_000 || certificate.length > 32_768) {
    throw new Error('The prepared reply is missing a proof or exceeds its size limit.');
  }
  await verifyPreparedSnapshot({ ...trust, bytes: data, certificate, historical });
  const [snapshot] = IDL.decode([snapshotType], data);
  const [result] = snapshot.result;
  if (!result) return { snapshot };
  const [expected] = snapshot.result_sha256;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', result));
  if (expected?.length !== digest.length || !digest.every((byte, index) => byte === expected[index])) {
    throw new Error('The prepared result does not match its revision digest.');
  }
  const [schema] = snapshot.result_schema;
  const identity = { snapshot, reviewer: trust.canister.toText(),
    revision: Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') };
  if (schema === 2) {
    const [version, sources, response, [wire]] = IDL.decode([
      ...resultTypes.slice(0, 2), splitResponse, IDL.Opt(IDL.Vec(sourceReplyType)),
    ], result);
    if (!wire) throw new Error('The certified source archive is missing.');
    const sourceReplies = await verifySourceReplies(wire, response.receipts);
    const split = await saveableSplitCase({ Ok: response }, true);
    if (split.data.id !== String(snapshot.proposal[0])) {
      throw new Error('The prepared split is inconsistent with the catalogue entry.');
    }
    return { ...identity, split, version, sources, receipts: response.receipts, sourceReplies };
  }
  if (schema !== undefined && schema !== 1) throw new Error('Prepared result schema is unsupported.');
  const [version, sources, review, receipts, archive] = IDL.decode(
    schema === 1 ? [...resultTypes, IDL.Opt(IDL.Vec(sourceReplyType))] : resultTypes, result,
  );
  const [wire] = archive ?? [];
  if (schema === 1 && !wire) throw new Error('The certified source archive is missing.');
  const manifest = review.report.manifest;
  if (manifest.proposals.length !== 1 || manifest.proposals[0].id !== snapshot.proposal[0]
      || version !== manifest.analysis_version || review.review_context.length) {
    throw new Error('The prepared review is inconsistent with the catalogue entry.');
  }
  const sourceReplies = wire && await verifySourceReplies(wire, receipts);
  return { ...identity, version, sources, review, receipts, sourceReplies };
}

export async function connectPrepared({ host, canisterId, rootKey }) {
  const canister = Principal.fromText(canisterId);
  const trust = { canister, rootKey };
  const agent = await HttpAgent.create({ host, rootKey, shouldFetchRootKey: false });
  const actor = Actor.createActor(() => IDL.Service({
    prepared_spike_read: IDL.Func([], [preparedRead], ['query']),
  }), { agent, canisterId });
  return { trust, read: () => actor.prepared_spike_read() };
}
