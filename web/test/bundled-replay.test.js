import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testCatalogue } from '../test-cases/catalogue.mjs';
import { openBundledReplay } from '../src/bundled-replay.js';
import { createReviewSession, reviewContexts } from '../src/review-session.js';
import { option } from '../src/view.js';

test('bundled replay uses the normal review session and rejects IDs outside its captured case', async t => {
  const catalogue = await testCatalogue();
  const row = catalogue.cases.find(item => item.id === 'nns-144954-recorded-open');
  t.mock.method(globalThis, 'fetch', async path => {
    assert.equal(path, '/' + row.asset);
    return new Response(catalogue.assets[row.asset]);
  });
  const client = await openBundledReplay(row);
  await assert.rejects(client.begin_membership_review([144940n]), /outside the captured test case/);
  const live = (await client.begin_membership_review([144954n])).Ok;
  const { report, subnet_rules } = live.outcome.Ok;
  const contexts = reviewContexts(report, option(subnet_rules));
  const selected = contexts.find(context => context.index && context.state);
  const session = createReviewSession({
    live, contexts, active: () => true, call: (active, run) => active() ? run(client) : undefined,
    updated() {}, progress() {},
  });
  session.select(selected);
  await session.settled();
  assert.equal(session.section().stage, 'Finished');
  assert.ok(session.section().final?.length);
  assert.equal(selected.calculation.comparison.selected.members.length, 40);
  assert.equal(selected.calculation.comparison.selected.added.length, 1);
});

test('the synthetic Boundary catalogue serves a checked pool and both captured comparison orders', async t => {
  const catalogue = await testCatalogue();
  const row = catalogue.cases.find(item => item.boundary);
  assert.equal(catalogue.cases.length, 46);
  t.mock.method(globalThis, 'fetch', async path => {
    assert.equal(path, '/' + row.asset);
    return new Response(catalogue.assets[row.asset]);
  });
  const client = await openBundledReplay(row);
  const current = (await client.api_boundary_review([])).Ok.outcome.Ok;
  assert.equal(current.pool[0].registry_version, 70000n);
  assert.equal(current.pool[0].roster.length, 2);
  const comparison = (await client.api_boundary_review([990440n, 990431n])).Ok.outcome.Ok;
  assert.equal(comparison.final_verification[0].Ok.length, 2);
  assert.equal(comparison.scenarios[0].steps[1].issues.length, 0);
  assert.ok(comparison.scenarios[1].steps[0].issues.some(issue => 'AlreadyBoundary' in issue));
  await assert.rejects(client.api_boundary_review([144954n]), /outside the captured test case/);
});
