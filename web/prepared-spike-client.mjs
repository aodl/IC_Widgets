import { Actor, HttpAgent } from '@icp-sdk/core/agent';
import { IDL, idlLabelToId } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';
import { idlFactory } from './src/reviewer.did.js';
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
  state: IDL.Text,
  source_calls: IDL.Nat32,
});
const response = idlFactory({ IDL }).fieldsAsObject().review_on_demand.retTypes[0]
  .alternativesAsObject[idlLabelToId('Ok')].fieldsAsObject;
const resultTypes = [
  IDL.Nat16, IDL.Record({ governance: IDL.Principal, registry: IDL.Principal }),
  response[idlLabelToId('outcome')].alternativesAsObject[idlLabelToId('Ok')], response[idlLabelToId('receipts')],
];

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
  const [version, sources, review, receipts] = IDL.decode(resultTypes, result);
  const manifest = review.report.manifest;
  if (manifest.proposals.length !== 1 || manifest.proposals[0].id !== snapshot.proposal[0]
      || version !== manifest.analysis_version || review.review_context.length) {
    throw new Error('The prepared review is inconsistent with the catalogue entry.');
  }
  return { snapshot, version, sources, review, receipts,
    revision: Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') };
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
