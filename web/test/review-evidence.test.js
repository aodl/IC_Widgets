import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveReviewEvidence, technicalReviewEvidence } from '../src/review-evidence.js';
import { publicationCoverage } from '../src/review-markdown.js';

const scope = { ids: ['101', '102'], registry: '66344', subnet: 'subnet', order: 'A', step: 2 };
const initial = [{ id: '101', function: 31, payloadSha256: '01' }, { id: '102', function: 31, payloadSha256: '02' }];
const search = state => ({ state, overview: 'Search ' + state, findings: [], observations: [] });
const record = state => ({ id: 'retained-comparison', data: { initial, report: {
  scope, members: [{ id: 'incoming', role: 'Added' }],
  reviewChecks: { interactions: search(state), instructions: [] },
} } });
const attach = (source, evidence, binding = {}) => ({ details: JSON.stringify({
  caseSha256: source.id, registry: scope.registry, scope: { subnet: scope.subnet, order: scope.order, step: scope.step }, ...evidence, ...binding,
}) });
const complete = { checked: 101, listed: 101, assignments: [['incoming', { RegisteredUnassigned: null }]] };

test('older embedded discovery drives both publication and manifest without a separate record', () => {
  for (const state of ['pending', 'incomplete', 'complete', 'failed', 'stale']) {
    const effective = resolveReviewEvidence(record(state));
    assert.equal(effective.checks.discovery, state);
    assert.equal(effective.snapshot.reviewChecks.interactions.state, state);
    assert.ok(publicationCoverage(effective.discovery));
    assert.equal(effective.discoveryDetails, undefined);
  }
  const actual = resolveReviewEvidence(record('complete'), undefined, attach(record('complete'), { summary: search('incomplete') }));
  assert.equal(actual.checks.discovery, 'complete');
});

test('stronger discovery fills a gap without mutating the embedded observation and requires exact association', () => {
  const r = record('incomplete');
  const payloads = initial.map(row => ({ ...row }));
  const extra = attach(r, { summary: search('complete'), proposals: payloads });
  const effective = resolveReviewEvidence(r, undefined, extra);
  assert.equal(effective.checks.discovery, 'complete');
  assert.equal(effective.originalDiscovery.state, 'incomplete');
  assert.equal(r.data.report.reviewChecks.interactions.state, 'incomplete');
  assert.match(technicalReviewEvidence(effective), /Original observation: Search incomplete/);
  for (const wrong of [{ caseSha256: 'other' }, { registry: '66345' }, { scope: { order: 'B' } }, { scope: { step: 1 } }]) {
    assert.equal(resolveReviewEvidence(r, undefined, attach(r, { summary: search('complete') }, wrong)).checks.discovery, 'incomplete');
  }
  payloads[1].payloadSha256 = '03';
  assert.equal(resolveReviewEvidence(r, undefined, attach(r, { summary: search('complete'), proposals: payloads })).checks.discovery, 'incomplete');
});

test('assignments affirm only fully covered applicable incoming nodes and retain adverse findings', () => {
  const r = record('pending');
  const full = resolveReviewEvidence(r, attach(r, { coverage: complete }));
  assert.equal(full.checks.assignments, 'Complete');
  assert.deepEqual(full.snapshot.publicationConcerns, ['The incoming node is registered and unassigned.']);
  assert.match(technicalReviewEvidence(full), /101\/101 listed subnets checked/);
  const wrong = resolveReviewEvidence(r, attach(r, { coverage: complete }, { scope: { step: 1 } }));
  assert.equal(wrong.checks.assignments, 'Unavailable');
  assert.doesNotMatch(wrong.snapshot.publicationConcerns.join(' '), /registered and unassigned/);
  for (const coverage of [
    { ...complete, checked: 100 },
    { ...complete, assignments: [['other', { RegisteredUnassigned: null }]] },
    { ...complete, assignments: [...complete.assignments, ...complete.assignments] },
  ]) {
    const partial = resolveReviewEvidence(r, attach(r, { coverage, state: 'Complete' }));
    assert.equal(partial.checks.assignments, 'Incomplete');
    assert.doesNotMatch(partial.snapshot.publicationConcerns.join(' '), /registered and unassigned/);
  }
  const adverse = { id: r.id, ids: scope.ids, registry: scope.registry, scope, state: 'Failed modeled precondition' };
  const actual = resolveReviewEvidence(adverse, attach(adverse, { coverage: {
    ...complete, assignments: [['incoming', { TargetSubnet: null }]],
  } }));
  assert.equal(actual.checks.assignments, 'Complete');
  assert.equal(actual.checks.comparison, adverse.state);
  assert.match(actual.assignment.findings[0], /assigned to the target subnet/);
});

test('Boundary embedded assignment evidence stays scoped to the selected step', () => {
  const r = record('pending');
  r.data.report = { scope: { ...scope, pool: 'api-boundary' }, members: [{ id: 'incoming', role: 'Added' }],
    notes: ['Incoming node unassigned, with IPv4 and domain configured.'], assignmentCoverage: complete,
    interactions: search('incomplete') };
  const effective = resolveReviewEvidence(r, attach(r, { coverage: { ...complete, checked: 1 } }));
  assert.equal(effective.checks.assignments, 'Complete');
  assert.equal(effective.assignment.details, undefined);
  assert.deepEqual(effective.snapshot.notes, ['Incoming IPv4 and domain are configured.']);
  r.data.report.members[0].role = 'Removed';
  const removal = resolveReviewEvidence(r);
  assert.equal(removal.checks.assignments, 'Not applicable');
  assert.deepEqual(removal.snapshot.notes, []);
});
