import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assignmentComplete, resolveReviewEvidence } from '../src/review-evidence.js';

const report = { scope: { subnet: 'target', registry: '67319' }, members: [{ id: 'incoming', role: 'Added' }] };
const coverage = (checked, assignment) => ({ listed: 132, checked, assignments: [['incoming', assignment]] });

test('same-pin completion can verify an adverse result without altering the scoped comparison', () => {
  const scoped = { ...report, assignmentCoverage: coverage(1, { Incomplete: null }) };
  assert.equal(resolveReviewEvidence(undefined, undefined, undefined, scoped).assignment.state, 'Incomplete');
  for (const [value, label] of [[{ OtherSubnet: 'elsewhere' }, /assigned to elsewhere/],
    [{ ApiBoundary: null }, /API Boundary/], [{ RegisteredUnassigned: null }, /registered and unassigned/]]) {
    const completed = coverage(132, value);
    assert.equal(assignmentComplete(completed), true);
    const evidence = resolveReviewEvidence(undefined, undefined, undefined, { ...scoped, assignmentCoverage: completed });
    assert.equal(evidence.assignment.state, 'Complete');
    assert.match(evidence.assignment.findings.join(' '), label);
  }
  assert.equal(scoped.assignmentCoverage.checked, 1);
  assert.equal(scoped.scope.registry, '67319');
});

test('missing scope and contradictory assignment never produce verified unassigned', () => {
  for (const observed of [coverage(131, { RegisteredUnassigned: null }),
    coverage(132, { Incomplete: null }), coverage(132, { Inconsistent: null })]) {
    assert.equal(assignmentComplete(observed), false);
    assert.equal(resolveReviewEvidence(undefined, undefined, undefined, { ...report, assignmentCoverage: observed })
      .assignment.state, 'Incomplete');
  }
});
