import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeProfile, mergeTopologyView } from '../src/merge-result.js';
import { membershipTopology } from '../src/detail-model.js';
import { recordedSubnetOperation, subnetOperationMarkdown } from '../src/subnet-operation-review.js';

test('the retained Merge uses the destination roster and preserves its historical routing coverage', () => {
  const retained = recordedSubnetOperation('145487');
  const profile = mergeProfile(retained);
  assert.equal(profile.destination.id, retained.destination);
  assert.equal(profile.destination.members.length, 13);
  assert.equal(profile.source.id, retained.source);
  assert.equal(profile.rows.length, 0);
  assert.equal(mergeTopologyView(profile), undefined);
  const review = subnetOperationMarkdown(retained, { vote: 'Pending' });
  assert.match(review, /13-node committee would host both workloads/);
  assert.match(review, /Both Registry subnet records and their node rosters remain in place/);
  assert.match(review, /11 distinct source ranges/);
  assert.match(review, /10 observed source ranges overlap 10 migration entries/);
  assert.match(review, /Full topology distributions are unavailable/);
  const narrower = { ...retained, pin: '67128', sourceRanges: retained.sourceRanges.slice(0, 1), overlaps: [] };
  const laterReview = subnetOperationMarkdown(narrower, {});
  assert.match(laterReview, /1 distinct source range\./);
  assert.match(laterReview, /Historical context · Registry 67096.*11 observed source ranges.*10 migration entries/);
  assert.match(laterReview, /does not reverify or resolve those findings/);
  assert.equal(mergeProfile({ ...retained, bracket: false }), undefined);
});

test('Merge uses each retained roster denominator and suppresses coefficients with missing evidence', () => {
  const subnet = (id, size, unknown) => {
    const members = Array.from({ length: size }, (_, index) => id + index);
    const roster = { id, members };
    const topology = {
      members: members.map(id => ({ __principal__: id })), member_count: size,
      distributions: [[{ Provider: null }, {
        unknown, groups: [[{ Principal: { __principal__: 'fixture-provider' } }, 3]], largest: [3],
        greater_than_one_third: [{ nodes_required: Math.floor(size / 3) + 1, groups_to_reach: unknown ? [] : [1] }],
        fault_budget_plus_one: [{ nodes_required: Math.floor((size - 1) / 3) + 1, groups_to_reach: unknown ? [] : [1] }],
      }]],
      distances: { valid_pairs: '1', total_pairs: String(size * (size - 1) / 2), minimum_metres: [5000], maximum_metres: [5000], mean_metres: [5000] },
    };
    return { roster, observed: { subnet: { __principal__: id }, topology: [topology] } };
  };
  const source = subnet('source', 6, 3), destination = subnet('destination', 3, 0);
  const data = { merge: true, bracket: true, pin: '10', source: 'source', destination: 'destination',
    subnets: [source.roster, destination.roster], technical: { registry_version: ['10'],
      outcome: { Ok: { subnets: [source.observed, destination.observed] } } } };
  const profile = mergeProfile(data);
  const sourceOnly = source.observed.topology[0];
  const current = membershipTopology(sourceOnly, sourceOnly, { single: true });
  const providers = current.dimensions.find(row => row.key === 'Provider');
  assert.deepEqual(providers.largestShares, ['≥50%', '≥50%']);
  assert.equal(providers.coefficient.text, 'Unavailable from recorded evidence');
  assert.equal(current.composition.find(row => row.key === 'Provider').group, 'fixture-provider');
  assert.deepEqual(profile.rows.find(([label]) => label.includes('largest known group')).slice(1), ['≥3 (≥50%)', '3 (100%)']);
  assert.deepEqual(profile.rows.find(([label]) => label.includes('groups over one third')).slice(1),
    ['Unavailable · threshold 3', '1 · threshold 2']);
  assert.deepEqual(profile.rows.find(([label]) => label.includes('fault-budget threshold')).slice(1),
    ['Unavailable · threshold 2', '1 · threshold 1']);
  assert.deepEqual(profile.rows.find(([label]) => label.includes('Registered location pairs')).slice(1), ['1 of 15', '1 of 3']);
  assert.equal(profile.destination.members, destination.roster.members);
  const view = mergeTopologyView(profile);
  const comparedProviders = view.topology.dimensions.find(row => row.key === 'Provider');
  assert.deepEqual(comparedProviders.largestShares, ['≥50%', '100%']);
  assert.match(comparedProviders.coefficient.text, /Source before unavailable/);
  assert.equal(comparedProviders.unknown.direction, 0);
  assert.equal(comparedProviders.unknown.accessible, '3 source before, 0 destination before and result');
  assert.equal(view.topology.distances.coverage, '1 of 15 pairs source before · 1 of 3 pairs destination before and result · known pairs only.');
  const destinationOnly = mergeProfile({ ...data, technical: { ...data.technical,
    outcome: { Ok: { subnets: [destination.observed] } } } });
  assert.deepEqual(destinationOnly.rows.find(([label]) => label.includes('largest known group')).slice(1),
    ['Unavailable from retained evidence', '3 (100%)']);
  assert.equal(mergeTopologyView(destinationOnly).options.state, 'Destination before and result');
  assert.equal(mergeTopologyView(destinationOnly).missing, 'Source before');
  assert.equal(mergeProfile({ ...data, pin: '11' }).rows.length, 0);
});
