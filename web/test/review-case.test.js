import { reviewMarkdown } from '../src/review-markdown.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testCatalogue } from '../test-cases/catalogue.mjs';
import { openBundledReplay } from '../src/bundled-replay.js';
import { captureQueuedProposal } from '../src/review-capture.js';
import { packageManifest, proposalQueue, sha256, verifyCase } from '../src/review-case.js';
import { normalizedTemplate, publicationFlags, publicationReview, verifyLedger } from '../src/publication-preparation.js';
import { reviewZip } from '../src/review-export.js';

const encode = value => new TextEncoder().encode(value);

test('retains the captured Subnet comparison and map inputs without the caller token', async t => {
  const catalogue = await testCatalogue();
  const row = catalogue.cases.find(item => item.proposalIds.includes('145077') && item.asset)
    ?? catalogue.cases.find(item => item.id === 'nns-144954-recorded-open');
  t.mock.method(globalThis, 'fetch', async path => {
    assert.equal(path, '/' + row.asset);
    return new Response(catalogue.assets[row.asset]);
  });
  const client = await openBundledReplay(row);
  let calls = 0;
  const capture = await captureQueuedProposal('subnet', row.proposalIds[0],
    (active, run) => { calls++; return active() ? run(client) : undefined; }, () => true, () => {});
  const count = calls;
  const reopened = await verifyCase(JSON.parse(JSON.stringify({ id: capture.id, body: capture.body })));
  assert.equal(calls, count);
  assert.equal(reopened.data.report.scope.registry, row.registryVersion);
  assert.deepEqual(reopened.data.report.geography, capture.data.report.geography);
  assert.ok(reopened.data.input instanceof Uint8Array);
  assert.equal(reopened.data.initial[0].lifecycle, 1);
  await assert.rejects(verifyCase({ id: capture.id, body: capture.body + ' ' }), /hash/);
  const altered = JSON.parse(capture.body);
  altered.report.scope.registry = '1';
  const body = JSON.stringify(altered);
  await assert.rejects(verifyCase({ body, id: await sha256(encode(body)) }), /scope and membership/);
  const shifted = JSON.parse(capture.body);
  const location = shifted.report.members.find(row => row.point);
  assert.ok(location, 'rehearsal has mapped nodes');
  location.point.lat = location.point.lat > 89 ? 88 : location.point.lat + 1;
  const moved = JSON.stringify(shifted);
  await assert.rejects(verifyCase({ body: moved, id: await sha256(encode(moved)) }), /do not match the captured records/);
  const png = Uint8Array.from([137, 80, 78, 71]);
  const markdown = encode('Example publication');
  const manifest = packageManifest(reopened, await sha256(markdown), await sha256(png));
  assert.equal(manifest.caseSha256, capture.id);
  assert.equal(manifest.files['review.md'], await sha256(markdown));
  assert.equal(manifest.files['map.png'], await sha256(png));
  const zip = await reviewZip([['review.md', markdown], ['map.png', png], ['manifest.json', encode(JSON.stringify(manifest))]]).arrayBuffer();
  for (const name of ['review.md', 'map.png', 'manifest.json']) assert.ok(Buffer.from(zip).includes(name));
});

test('captures the checked Boundary scope with the original payload and lifecycle', async t => {
  const catalogue = await testCatalogue();
  const row = catalogue.cases.find(item => item.boundary);
  t.mock.method(globalThis, 'fetch', async () => new Response(catalogue.assets[row.asset]));
  const client = await openBundledReplay(row);
  const capture = await captureQueuedProposal('boundary', '990430', (_, run) => run(client), () => true, () => {}, true);
  const { data } = await verifyCase(capture);
  assert.equal(data.report.scope.pool, 'api-boundary');
  assert.equal(data.report.scope.subnet, undefined);
  assert.equal(data.report.scope.registry, '70000');
  assert.equal(data.payloads[0].id, '990430');
  assert.equal(data.final[0].payloadSha256, await sha256(data.payloads[0].bytes));
  assert.equal(data.report.members.filter(row => row.role === 'Added').length, 1);
  const forged = JSON.parse(capture.body);
  forged.report.members.find(row => row.role === 'Added').role = 'Retained';
  const forgedBody = JSON.stringify(forged);
  await assert.rejects(verifyCase({ body: forgedBody, id: await sha256(encode(forgedBody)) }), /Boundary scope and roster|Boundary roles/);
  const changed = JSON.parse(capture.body);
  changed.final[0].lifecycle = 4;
  const body = JSON.stringify(changed);
  await assert.rejects(verifyCase({ body, id: await sha256(encode(body)) }), /verification record/);
});

test('queue accepts the representative burst and enforces a finite unique scope', () => {
  const burst = Array.from({ length: 23 }, (_, i) => String(145052 + i));
  assert.deepEqual(proposalQueue(burst.join(', ') + ' #145052'), burst);
  assert.throws(() => proposalQueue(Array.from({ length: 33 }, (_, i) => String(i + 1)).join(' ')), /1 to 32/);
  assert.throws(() => proposalQueue('18446744073709551616'), /1 to 32/);
});

test('publication records flag an existing reply without a backlink, a duplicate proposal and a shared photo', () => {
  const row = { proposal: '145053', pool: 'api-boundary', caseSha256: 'a'.repeat(64), mapSha256: 'b'.repeat(64),
    forumReply: 'https://forum.dfinity.org/t/topic/42/5', xPhoto: 'https://x.com/user/status/1/photo/1' };
  const list = verifyLedger([row, { ...row, proposal: '145054', caseSha256: 'c'.repeat(64) }, row]);
  const flags = publicationFlags(list);
  assert.ok(flags.includes('Duplicate proposal #145053'));
  assert.ok(flags.includes('Verify shared X photo for proposal #145054'));
  assert.ok(flags.includes('Backlink unconfirmed for proposal #145053'));
  assert.throws(() => verifyLedger([{ ...row, forumReply: 'https://example.com/t/test' }]), /Invalid/);
  assert.equal(normalizedTemplate({}).vote, '');
  assert.equal(normalizedTemplate({ vote: 'YES' }).vote, 'YES');
});

test('publication template controls the title, preserves footer structure and leaves vote explicit', () => {
  const template = normalizedTemplate({ heading: 'Review', vote: 'YES',
    neuronLinks: 'Sample reviewer | https://dashboard.internetcomputer.org/neuron/123',
    footer: '**Footer** — [Link](https://dashboard.internetcomputer.org/)\n\n<details>\n<summary>Notes</summary>\n</details>' });
  const snapshot = { scope: { ids: ['145052'], subnet: 'subnet' }, members: [], dimensions: [], geography: {} };
  const result = publicationReview(reviewMarkdown, snapshot, { summary: 'Explicit TLDR' }, template);
  assert.match(result, /^# Proposal \[145052\].*Review \| \[Sample reviewer\]/);
  assert.match(result, /\*\*TLDR\*\*: Explicit TLDR/);
  assert.match(result, /\*\*Footer\*\* - \[Link\]/);
  assert.match(result, /<summary>Notes<\/summary>/);
  assert.match(result, /## Node changes/);
  assert.doesNotMatch(result, /YES|[–—]|Default title/);
});

test('publication ledger accepts a forum reply without a map and checks encoded identifiers', () => {
  const entry = { proposal: '145052', pool: 'api-boundary', forumReply: 'https://forum.dfinity.org/t/topic/42/5',
    backlink: 'missing', provenance: 'imported' };
  const [row] = verifyLedger([entry]);
  assert.equal(row.replyId, '5');
  assert.equal(row.topicId, '42');
  assert.equal(row.mapSha256, undefined);
  assert.equal(row.provenance, 'imported');
  assert.throws(() => verifyLedger([{ ...entry, topicId: '8' }]), /mismatched/);
  assert.throws(() => verifyLedger([{ ...entry, replyId: '6' }]), /mismatched/);
  assert.throws(() => verifyLedger([{ ...entry, xPostId: '2', xPhoto: 'https://x.com/user/status/1/photo/1' }]), /mismatched/);
});
