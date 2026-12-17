import { Actor, HttpAgent } from '@icp-sdk/core/agent';
import { IDL } from '@icp-sdk/core/candid';
import { Principal } from '@icp-sdk/core/principal';
import { verifyPreparedSnapshot } from './prepared-spike-proof.mjs';

export const bytes = IDL.Vec(IDL.Nat8);
export const preparedRead = IDL.Record({
  snapshot_bytes: bytes, certificate: IDL.Opt(bytes), catalogue_bytes: IDL.Opt(bytes),
});
export const observationType = IDL.Record({
  decision_status: IDL.Int32,
  reward_status: IDL.Opt(IDL.Int32),
  deadline_seconds: IDL.Opt(IDL.Nat64),
  received_at_ns: IDL.Nat64,
  receipt_sha256: bytes,
  hydrated: IDL.Opt(IDL.Bool),
});
const evidenceBasis = IDL.Opt(IDL.Record({
  registry_version: IDL.Opt(IDL.Nat64),
  prepared_at_ns: IDL.Nat64,
  refresh_after_ns: IDL.Nat64,
  analysis_version: IDL.Nat16,
  revalidation: IDL.Opt(IDL.Record({ checked_at_ns: IDL.Nat64 })),
}));
const catalogueType = IDL.Record({
  complete_discovery: IDL.Bool,
  scanned_at_ns: IDL.Opt(IDL.Nat64),
  service: IDL.Opt(IDL.Record({ enabled: IDL.Bool, state: IDL.Text })),
  rows: IDL.Vec(IDL.Record({ id: IDL.Nat64, title: IDL.Opt(IDL.Text), family: IDL.Opt(IDL.Text),
    state: IDL.Text, observed: IDL.Opt(observationType), evidence_basis: evidenceBasis, result_sha256: IDL.Opt(bytes), snapshot_sha256: IDL.Opt(bytes) })),
});

export async function readPreparedCatalogue({ snapshot_bytes: data, certificate: [certificate] }, trust,
  { historical = false } = {}) {
  if (!certificate || data.length > 16_384 || certificate.length > 32_768) {
    throw new Error('The catalogue is missing its proof or exceeds its size limit.');
  }
  await verifyPreparedSnapshot({ ...trust, bytes: data, certificate, historical });
  const [catalogue] = IDL.decode([catalogueType], data);
  if (catalogue.rows.length > 8 || new Set(catalogue.rows.map(row => row.id)).size !== catalogue.rows.length) {
    throw new Error('The certified catalogue exceeds its entry limit or repeats an entry.');
  }
  return catalogue;
}

export async function connectPrepared({ host, canisterId, rootKey, local = false }) {
  const canister = Principal.fromText(canisterId);
  const agent = await HttpAgent.create({ host, rootKey, shouldFetchRootKey: local });
  if (!agent.rootKey) throw new Error('The certificate trust root is unavailable.');
  const trust = { canister, rootKey: agent.rootKey, fixture: local || Boolean(rootKey) };
  const actor = Actor.createActor(() => IDL.Service({
    prepared_catalogue: IDL.Func([], [preparedRead], ['query']),
    prepared_result: IDL.Func([IDL.Nat64, bytes], [IDL.Variant({ Ok: preparedRead, Err: IDL.Text })], ['query']),
  }), { agent, canisterId });
  return { trust, catalogue: () => actor.prepared_catalogue(), result: async (id, revision) => {
    const reply = await actor.prepared_result(id, revision);
    if ('Err' in reply) throw new Error(reply.Err);
    return reply.Ok;
  } };
}
