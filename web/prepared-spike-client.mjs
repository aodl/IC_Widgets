import { IDL, idlLabelToId } from '@icp-sdk/core/candid';
import { idlFactory } from './src/reviewer.did.js';
import { saveableSplitCase } from './src/split-case.js';
import { liveSubnetOperation } from './src/subnet-operation-review.js';
import { retainAdministration } from './src/administration-review.js';
import { firewallInput } from './src/firewall-evidence.js';
import { verifyPreparedSnapshot } from './prepared-spike-proof.mjs';

import { bytes, observationType, readPreparedCatalogue } from './prepared-spike-catalogue.mjs';
export { connectPrepared, preparedRead, readPreparedCatalogue } from './prepared-spike-catalogue.mjs';

const snapshotType = IDL.Record({
  proposal: IDL.Opt(IDL.Nat64),
  observed: IDL.Opt(observationType),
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
const operationResponse = methods.inspect_proposal_operation.retTypes[0].alternativesAsObject[idlLabelToId('Ok')];
const boundaryResponse = methods.api_boundary_review.retTypes[0].alternativesAsObject[idlLabelToId('Ok')];
const capturedFirewall = methods.capture_firewall_review.retTypes[0].alternativesAsObject[idlLabelToId('Ok')].fieldsAsObject;
const firewallOutcome = capturedFirewall[idlLabelToId('outcome')].alternativesAsObject;
const firewallResponse = IDL.Record({
  registry_version: capturedFirewall[idlLabelToId('registry_version')], receipts: capturedFirewall[idlLabelToId('receipts')],
  usage: capturedFirewall[idlLabelToId('usage')],
  outcome: IDL.Variant({ Err: firewallOutcome[idlLabelToId('Err')], Ok: IDL.Record({
    capture: firewallOutcome[idlLabelToId('Ok')], projection: IDL.Opt(IDL.Variant({ Err: IDL.Text,
      Ok: IDL.Record({ baseline_hash: bytes, result_hash: bytes, order: IDL.Vec(
        IDL.Variant({ Retained: IDL.Nat32, Inserted: IDL.Nat32, Updated: IDL.Tuple(IDL.Nat32, IDL.Nat32) })) }) })),
  }) }),
});
const administrationResponse = methods.observe_administration.retTypes[0].alternativesAsObject[idlLabelToId('Ok')];
const specialistResponses = new Map([[2, splitResponse], [3, operationResponse], [4, boundaryResponse],
  [5, firewallResponse], [6, administrationResponse]]);
const splitFields = splitResponse.fieldsAsObject[idlLabelToId('outcome')].alternativesAsObject[idlLabelToId('Ok')].fieldsAsObject;
const comparisonResponse = methods.compare_membership_details.retTypes[0].alternativesAsObject[idlLabelToId('Ok')];
const membershipProfiles = IDL.Record({
  comparisons: IDL.Vec(IDL.Tuple(IDL.Principal, comparisonResponse.fieldsAsObject[idlLabelToId('comparison')])),
  nodes: splitFields[idlLabelToId('nodes')],
  operators: splitFields[idlLabelToId('operators')],
  data_centers: splitFields[idlLabelToId('data_centers')],
});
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

export function routingDiscoveryReceipt(row) {
  return row.method === 'get_changes_since' && row.item === 'Recent routing shard keys';
}

async function verifySourceReplies(wire, receipts, operation = false) {
  const pending = new Map(receipts.filter(row => row.method !== 'list_proposals'
    && !(operation && routingDiscoveryReceipt(row))).map(row => [row.id, row]));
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
  const { snapshot_bytes: data, certificate: [certificate], catalogue_bytes: [catalogueBytes] = [] } = reply;
  if (!certificate || data.length > 300_000 || certificate.length > 32_768) {
    throw new Error('The prepared reply is missing a proof or exceeds its size limit.');
  }
  const catalogue = catalogueBytes && await readPreparedCatalogue({ snapshot_bytes: catalogueBytes, certificate: [certificate] },
    trust, { historical });
  if (!catalogue) await verifyPreparedSnapshot({ ...trust, bytes: data, certificate, historical });
  const [snapshot] = IDL.decode([snapshotType], data);
  const row = catalogue?.rows.find(row => row.id === snapshot.proposal[0]);
  if (catalogue && !await matchesDigest(data, row?.snapshot_sha256[0])) {
    throw new Error('The prepared snapshot does not match the certified catalogue entry.');
  }
  const [result] = snapshot.result;
  if (!result) return { snapshot };
  const [expected] = snapshot.result_sha256;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', result));
  if (expected?.length !== digest.length || !digest.every((byte, index) => byte === expected[index])) {
    throw new Error('The prepared result does not match its revision digest.');
  }
  const [schema] = snapshot.result_schema;
  const identity = { snapshot, reviewer: trust.canister.toText(),
    revision: Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join(''),
    votingObservation: historical ? undefined : (row ? row.observed[0] : snapshot.observed[0]) };
  if (specialistResponses.has(schema)) {
    const [version, sources, response, [wire]] = IDL.decode([
      ...resultTypes.slice(0, 2), specialistResponses.get(schema),
      IDL.Opt(IDL.Vec(sourceReplyType)),
    ], result);
    if (!wire) throw new Error('The certified source archive is missing.');
    const sourceReplies = await verifySourceReplies(wire, response.receipts, schema === 3);
    const family = schema === 2 ? { split: await saveableSplitCase({ Ok: response }, Boolean(trust.fixture)) }
      : schema === 3 ? { operation: liveSubnetOperation(response) } : schema === 4 ? { boundary: response }
        : schema === 6 ? { administration: await retainAdministration({ Ok: response }, true) }
        : { firewall: firewallInput({ ...response, outcome: { Ok: response.outcome.Ok.capture } }),
          firewallProjection: response.outcome.Ok.projection[0] };
    const selection = family.administration?.row.selection;
    if (selection && (selection.predecessor.length || selection.operators.length || selection.nodes.length)) {
      throw new Error('The prepared Administration result includes reviewer-selected records.');
    }
    const proposals = family.boundary?.outcome.Ok?.proposals;
    if (family.firewall && !family.firewallProjection && !family.firewall.limitation) {
      throw new Error('The certified Firewall result is missing its projection or limitation.');
    }
    const proposal = family.split?.data.id ?? family.operation?.id ?? family.firewall?.id ?? family.administration?.id
      ?? (proposals?.length === 1 ? String(proposals[0].evidence.id) : undefined);
    if (proposal !== String(snapshot.proposal[0])) {
      throw new Error('The prepared analysis is inconsistent with the catalogue entry.');
    }
    return { ...identity, ...family, version, sources, receipts: response.receipts, sourceReplies };
  }
  if (schema !== undefined && schema !== 1 && schema !== 7) throw new Error('Prepared result schema is unsupported.');
  const types = schema === undefined ? [...resultTypes] : [...resultTypes, IDL.Opt(IDL.Vec(sourceReplyType))];
  if (schema === 7) types.push(membershipProfiles);
  const [version, sources, review, receipts, archive, membership] = IDL.decode(types, result);
  const [wire] = archive ?? [];
  if (schema !== undefined && !wire) throw new Error('The certified source archive is missing.');
  const manifest = review.report.manifest;
  if (manifest.proposals.length !== 1 || manifest.proposals[0].id !== snapshot.proposal[0]
      || version !== manifest.analysis_version || review.review_context.length) {
    throw new Error('The prepared review is inconsistent with the catalogue entry.');
  }
  const sourceReplies = wire && await verifySourceReplies(wire, receipts);
  if (membership) {
    const subnets = new Map(review.report.scenarios[0]?.subnets.map(([id, view]) => [id.toText(), view]));
    const sameRoster = (before, after) => before?.length === after.length
      && before.every((id, i) => id.toText() === after[i].toText());
    for (const [subnet, comparison] of membership.comparisons) {
      const view = subnets.get(subnet.toText());
      if (!sameRoster(view?.baseline.members, comparison.baseline.members)
          || !sameRoster(view?.after_steps[0]?.[0]?.members, comparison.selected.members)) {
        throw new Error('The certified membership profile differs from the prepared roster.');
      }
    }
  }
  return { ...identity, version, sources, review, receipts, sourceReplies, membership, fixture: trust.fixture };
}
