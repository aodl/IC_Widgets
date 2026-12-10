import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { IDL } from '@icp-sdk/core/candid';
import { idlFactory } from '../src/reviewer.did.js';
import { administrationImportedContext, administrationMarkdown, administrationPortableRecord, openAdministration,
  prepareAdministration, restoreAdministration, retainAdministration } from '../src/administration-review.js';

const fixture = name => readFile(new URL('fixtures/administration-browser/' + name, import.meta.url));
const original = JSON.parse(await fixture('145280-recorded-original.json'));
const restore = (record, importContext) => restoreAdministration({
  record: { body: record.body, caseSha256: record.caseSha256 },
  imported: true, validation: record.caseSha256, importContext, validatedAt: '2026-12-08T01:00:00.000Z',
}, []);

test('the unchanged recorded Extragone case carries original and replay provenance into a deterministic new ZIP', async () => {
  const core = await openAdministration(original);
  const context = await administrationImportedContext(core, original);
  const { data } = await restore(original, context);
  const portable = administrationPortableRecord(data);
  assert.deepEqual(portable.recordedSource, original.recordedSource);
  assert.equal(portable.caseSha256, original.caseSha256);
  assert.equal(portable.body, original.body);
  const summary = 'I recommend rejection until the provider confirms the required authority for the new principal.';
  const report = administrationMarkdown(data, { vote: 'Pending', summary });
  assert.match(report, /\*\*VOTE\*\*: Pending\n\n\*\*TLDR\*\*: I recommend rejection/);
  assert.match(report, /requests registration.*normalized reward accounts match/s);
  assert.doesNotMatch(report, /fraud|I voted|VOTE\*\*: NO/);
  assert.match(report, /Comparison scope and qualifications[\s\S]*Reviewer-supplied predecessor .* had reward destination/);
  assert.match(report, /Operator and node checks cover only the selected records/);
  assert.match(report, /21:10:18Z/);
  assert.match(report, /Disposable verification replay began .*22:32:25/);
  assert.match(report, /original source authentication was not repeated/);
  assert.doesNotMatch(report, /imported relationship observations/);
  const first = await prepareAdministration(data, { vote: 'Pending', summary });
  const second = await prepareAdministration(data, { vote: 'Pending', summary });
  assert.equal(first.revision, second.revision);
  const firstZip = Buffer.from(await first.zip.arrayBuffer());
  assert.deepEqual(firstZip, Buffer.from(await second.zip.arrayBuffer()));
  assert.ok(firstZip.includes(Buffer.from(report)));
  assert.ok(firstZip.includes(Buffer.from('case.json')));
  await assert.rejects(administrationImportedContext(core, { ...original, recordedSource: {
    ...original.recordedSource, registry: { ...original.recordedSource.registry, pin: 67060 },
  } }), /does not match/);
  await assert.rejects(administrationImportedContext(core, { ...original, recordedSource: {
    ...original.recordedSource, evidence: original.recordedSource.evidence.map((row, index) => index ? row :
      { ...row, sha256: '0'.repeat(64) }),
  } }), /does not match/);
});

test('fixture history survives export as unchecked, with mismatched case associations rejected', async () => {
  const type = idlFactory({ IDL }).fieldsAsObject().observe_administration.retTypes;
  const core = await retainAdministration(IDL.decode(type, await fixture('observation.didbin'))[0], true);
  const older = (await fixture('relationships.didbin')).toString('hex');
  const later = (await fixture('relationships-terminal.didbin')).toString('hex');
  const unrelated = (await fixture('relationships-removal.didbin')).toString('hex');
  const context = await administrationImportedContext(core, {
    relationshipEvidence: later, earlierRelationshipEvidence: [older],
  });
  const { data } = await restore(core.record, context);
  const portable = administrationPortableRecord(data);
  assert.equal(portable.unverifiedRelationshipEvidence, later);
  assert.deepEqual(portable.unverifiedEarlierRelationshipEvidence, [older]);
  assert.equal(portable.relationshipEvidence, undefined);
  assert.deepEqual((await administrationImportedContext(core, portable)).uncheckedHistory, [older]);
  await assert.rejects(administrationImportedContext(core, { earlierRelationshipEvidence: [unrelated] }),
    /different case, action or Registry pin/);
});


test('an operator update reports the legacy value separately from type-specific admission limits', async () => {
  const type = idlFactory({ IDL }).fieldsAsObject().observe_administration.retTypes;
  const data = await retainAdministration(IDL.decode(type, await fixture('145281.didbin'))[0], true);
  const { row } = data;
  const originalOperator = row.original_operators[0][1].state.Registered;
  const action = row.initial.action.UpdateOperator;
  action.node_provider_id = [];
  action.node_allowance = [1n];
  action.rewardable_nodes = [['type1', 4]];
  action.max_rewardable_nodes = [[['type1', 5]]];
  row.effective_operator = [{ ...originalOperator, node_allowance: 1n, rewardable_nodes: action.rewardable_nodes,
    max_rewardable_nodes: action.max_rewardable_nodes[0] }];
  const report = administrationMarkdown(data, {});
  assert.match(report, /Legacy node allowance.*<ins>1<\/ins>/);
  assert.match(report, /^\| Rewardable nodes .*<ins>type1 × 4<\/ins>/m);
  assert.match(report, /^\| Maximum rewardable nodes .*<ins>type1 × 5<\/ins>/m);
  assert.match(report, /That value alone does not establish registration capacity/);
  assert.match(report, /With node rewards enabled.*type-specific maximum rewardable-node counts, subject to exceptions/);
  assert.match(report, /Comparison scope and qualifications[\s\S]*execution invariants were not evaluated/);
  assert.doesNotMatch(report, /number of additional node registrations|allows? one more node/i);
});
