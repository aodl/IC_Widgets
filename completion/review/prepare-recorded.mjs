import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { IDL } from '../../split-review-workflow/web/node_modules/@icp-sdk/core/lib/esm/candid/index.js';
import { idlFactory } from '../../split-review-workflow/web/src/reviewer.did.js';
import { administrationMarkdown, prepareAdministration, retainAdministration } from '../../split-review-workflow/web/src/administration-review.js';
const fixture = name => new URL('../../split-review-workflow/crates/ic-sources/tests/fixtures/administration-145280/' + name, import.meta.url);
const recorded = name => new URL('../' + name, import.meta.url);
const output = name => new URL(name, import.meta.url);
const ret = idlFactory({ IDL }).fieldsAsObject().observe_administration.retTypes;
const file = await readFile(process.argv[2] ?? recorded('work/observation.didbin'));
const [reply] = IDL.decode(ret, file);
const row = reply.Ok.outcome.Ok;
const registry = JSON.parse(await readFile(fixture('registry-observation.json'), 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sources = [
  ['proposal.didbin', row.initial.source],
  ['proposal-final.didbin', row.final_proposal[0].source],
  ['providers.didbin', row.initial_providers[0].source],
  ['providers-final.didbin', row.final_providers[0].source],
  ...registry.operators.map((operator, index) => {
    const result = row.original_operators.find(([key]) => key.toText() === operator.id)[1];
    return [`operator-${index + 1}.reply.pb`, { receipt: result.receipt, bytes: result.source[0] }];
  }),
];
// The disposable source repeated the initial proposal wire reply. The actual
// final reply contains an equivalent ordering of fields in its descriptive map.
// Store the exact retained final wire bytes and their digest in this new revision.
const actualFinal = await readFile(fixture('proposal-final.didbin'));
const originalFinal = await readFile(fixture('proposal.didbin'));
assert.deepEqual(Buffer.from(row.final_proposal[0].source.bytes), originalFinal);
row.final_proposal[0].source.bytes = Uint8Array.from(actualFinal);
const receipt = reply.Ok.receipts.find(record => record.id === row.final_proposal[0].source.receipt);
receipt.reply_hash = [Uint8Array.from(Buffer.from(hash(actualFinal), 'hex'))];
receipt.reply_bytes = BigInt(actualFinal.length);
const originalHead = await readFile(fixture('registry-head.pb'));
const replayedHeads = row.registry_heads[0];
assert.ok(replayedHeads.length > 0);
for (const head of replayedHeads) assert.deepEqual(Buffer.from(head.bytes), originalHead);
const anchors = [{ name: 'registry-head.pb', sha256: hash(originalHead) }];
for (const [name, replay] of sources) {
  const raw = await readFile(fixture(name));
  assert.deepEqual(Buffer.from(replay.bytes), raw, name);
  anchors.push({ name, sha256: hash(raw) });
}
const originalTime = async name => (await readFile(recorded(name + '-captured.txt'), 'utf8')).trim();
const times = { proposal: await originalTime('proposal'), providerRegister: await originalTime('providers'),
  proposalRecheck: await originalTime('proposal-final'), providerRegisterRecheck: await originalTime('providers-final') };
const data = await retainAdministration(reply, true);
assert.equal(data.pin, String(registry.pin));
data.recordedSource = {
  authority: 'Recorded original replies from anonymous public queries to NNS Governance and the Registry. The original Registry queries verified query signatures. The capture does not establish certified replicated replies or an atomic cross-canister baseline.',
  observations: [
    `Governance proposal reply received ${times.proposal}; provider register received ${times.providerRegister}.`,
    `Governance proposal and register rechecked ${times.proposalRecheck} and ${times.providerRegisterRecheck}, respectively.`,
    `Registry ${registry.pin}. Registry head received ${registry.headReceived}; selected operator records received ${registry.operators.map(op => op.received).join(' and ')}.`,
    'The review uses only the authentic proposal, register and two operator records. The disposable replay produced no additional production observations.',
  ],
  limitations: ['The cited ledger transfer, legal continuity, wider operator dependencies and node inventories remain unverified.'],
  announcement: 'https://forum.dfinity.org/t/extragone-change-of-node-provider-principal/76745',
  times, registry, evidence: anchors, verificationReplayStartedAtNanoseconds: String(data.sourceTime ?? ''),
};
const draft = { vote: 'Pending', summary: 'The proposed principal was absent from the recorded Governance register. Its explicit reward account matches the predecessor’s recorded account. Both checked operators still referred to the predecessor at Registry 67,059. This registration leaves those references, the old provider entry and the physical node population in place.' };
const artifact = await prepareAdministration(data, draft);
await writeFile(output('145280-recorded-review.md'), administrationMarkdown(data, draft));
await writeFile(output('145280-recorded-review.zip'), new Uint8Array(await artifact.zip.arrayBuffer()));
await writeFile(output('recorded-validation-input.didbin'), new Uint8Array(IDL.encode(ret, [reply])));
console.log(artifact.revision);
