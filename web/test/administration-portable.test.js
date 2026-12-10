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
  assert.match(report, /21:10:18Z/);
  assert.match(report, /Disposable verification replay began .*22:32:25/);
  assert.match(report, /original source authentication was not repeated/);
  assert.doesNotMatch(report, /imported relationship observations/);
  const first = await prepareAdministration(data, { vote: 'Pending' });
  const second = await prepareAdministration(data, { vote: 'Pending' });
  assert.equal(first.revision, second.revision);
  assert.deepEqual(await first.zip.arrayBuffer(), await second.zip.arrayBuffer());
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
