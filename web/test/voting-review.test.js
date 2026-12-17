import { resolveReviewEvidence } from '../src/review-evidence.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compositionDimensions, compositionRows, distanceSummary, memberEvidence, membershipTopology, metricDelta, reviewReadiness, roleSummary } from '../src/detail-model.js';
import { reviewZip } from '../src/review-export.js';
import { publicationCoverage, publicationInteractions, reportSnapshot, reviewMarkdown, technicalMarkdown } from '../src/review-markdown.js';
import { fitLocations, mapLocations, mapProjection, mapScene, markerDiameter } from '../src/review-map.js';

const group = (label, count) => [{ RegisteredLabel: label }, count];
const distribution = (key, groups, unknown = 0) => new Map([[key, {
  groups, unknown, largest: groups.length ? [Math.max(...groups.map(([, count]) => count))] : [],
}]]);
const view = { width: 310, height: 340 };

test('recorded grouping preserves every tie and uses strict one-third coefficients on a six-member subnet', () => {
  const before = distribution('RegisteredCountry', [group('SE', 1), group('CH', 2), group('US', 2), group('DE', 1)]);
  const after = distribution('RegisteredCountry', [group('SE', 2), group('CH', 1), group('US', 2), group('DE', 1)]);
  for (const row of [before, after]) Object.assign(row.get('RegisteredCountry'), {
    greater_than_one_third: [{ groups_to_reach: [2], nodes_required: 3 }],
    fault_budget_plus_one: [{ groups_to_reach: [1], nodes_required: 2 }],
  });
  const item = compositionDimensions(before, after)[1];
  assert.deepEqual(item.ties.map(list => list.map(row => row.label)), [['CH', 'US'], ['SE', 'US']]);
  assert.deepEqual(item.thresholds, [3, 3]);
  assert.deepEqual([item.distinct.text, item.largest.text, item.coefficient.text], ['4', '2', '2']);
  assert.equal(compositionRows(before, after).find(row => row.group === 'SE').delta.text, '1 → 2');
  before.get('RegisteredCountry').unknown = 1;
  const partial = compositionDimensions(before, after)[1];
  assert.equal(partial.coefficient.text, '2 · Before unavailable');
  assert.equal(partial.distinct.text, '≥4 → 4');
  assert.equal(partial.distinct.direction, 0);
});

test('single registered roster uses full denominators and does not imply a comparison', () => {
  const snapshot = {
    member_count: 7,
    distributions: [[{ RegisteredCountry: null }, {
      groups: [group('SE', 3), group('CH', 3)], unknown: 1, largest: [3],
      greater_than_one_third: [{ nodes_required: 3, groups_to_reach: [] }],
      fault_budget_plus_one: [{ nodes_required: 3, groups_to_reach: [] }],
    }]],
    distances: { valid_pairs: 15n, total_pairs: 21n, minimum_metres: [0], maximum_metres: [25_000], mean_metres: [10_000] },
  };
  const topology = membershipTopology(snapshot, snapshot, { single: true });
  const country = topology.dimensions.find(row => row.key === 'RegisteredCountry');
  assert.equal(country.largestShares[0], '≥42.8%');
  assert.equal(country.unknown.text, '1');
  assert.equal(country.coefficient.text, 'Unavailable from recorded evidence');
  assert.equal(topology.distances.coverage, '15 of 21 registered pairs · known pairs only.');
});

test('distance formatting keeps exact evidence, tiny changes, zero and absent pairs distinct', () => {
  const row = (valid, total, mean) => ({
    valid_pairs: BigInt(valid), total_pairs: BigInt(total), minimum_metres: valid ? [0] : [],
    mean_metres: valid ? [mean] : [], maximum_metres: valid ? [19_461_421] : [],
  });
  const full = distanceSummary(row(780, 780, 7_367_029), row(780, 780, 7_361_847));
  assert.deepEqual(full.columns.map(column => column.delta.text), ['0 km', '7,367.0 km → 7,361.8 km', '19,461.4 km']);
  assert.deepEqual(full.columns[1].metres, [7_367_029, 7_361_847]);
  const partial = distanceSummary(row(1, 3, 0), row(3, 3, 1));
  assert.match(partial.coverage, /1 of 3 pairs before · 3 of 3 pairs proposed · known pairs only/);
  assert.equal(partial.columns[1].delta.text, '0 km → 0.001 km');
  assert.equal(partial.columns[1].delta.direction, 0);
  assert.equal(distanceSummary(row(0, 0), row(0, 0)).columns[0].delta.text, 'Unavailable from recorded evidence');
  assert.equal(metricDelta(28, 28).text, '28');
  assert.equal(metricDelta(2, 3).accessible, '2 before, 3 proposed');
});

test('settled loading, accepted calculations and Governance verification report separate outcomes', () => {
  const accepted = { status: 'partial', calculation: {} };
  assert.deepEqual(reviewReadiness(accepted, { work: 'running', stage: 'Lifecycle' }),
    { calculation: 'Complete', governance: 'Final verification in progress' });
  assert.deepEqual(reviewReadiness(accepted, { work: 'settled', consistency: { reason: 'timeout' } }),
    { calculation: 'Complete', governance: 'Final verification failed' });
  assert.deepEqual(reviewReadiness({ status: 'unavailable' }, { work: 'settled', final: [] }),
    { calculation: 'Failed', governance: 'Final verification passed' });
  assert.equal(reviewReadiness({ ...accepted, status: 'stale' }, { work: 'settled' }).calculation, 'Previous result retained');
});

test('co-location retains identities and facility counts without moving nearby or overlapping locations', () => {
  const node = (id, role, dc = 'site', lon = 20) => ({ id, role, dc, point: { lon, lat: 30 } });
  const nodes = [node('a', 'Added'), node('b', 'Removed'), node('c', 'Retained'), node('d', 'Retained'),
    node('e', 'Retained', 'other'), node('f', 'Removed', 'nearby', 20.001)];
  const geography = mapLocations(nodes);
  assert.equal(geography.locations.length, 2);
  assert.equal(geography.mapped, 6);
  assert.equal(markerDiameter, 12);
  const [shared, nearby] = geography.locations;
  assert.deepEqual(shared.roles, ['Added', 'Removed', 'Retained']);
  assert.deepEqual(shared.sites.map(item => item.id), ['other', 'site']);
  const [site] = shared.sites.slice(1);
  assert.equal(site.count.text, '3');
  assert.equal(site.nodes.length, 4);
  assert.equal(roleSummary(site.nodes), 'Add 1 · Remove 1 · Unchanged 2');
  assert.equal(nearby.sites[0].count.text, '1 → 0');
  for (const size of [view, { width: 750, height: 500 }]) {
    for (const camera of [{ lon: 0, lat: 0, scale: 1 }, { lon: 20, lat: 30, scale: 9 }]) {
      const { project } = mapProjection(size, camera);
      const scene = mapScene(geography, project, size);
      assert.equal(scene.locations.length, 2);
      assert.deepEqual(scene.locations.map(({ x, y }) => ({ x, y })), [project(20, 30), project(20.001, 30)]);
      assert.notEqual(scene.locations[0].x, scene.locations[1].x);
      assert.deepEqual([...scene.labels.map(item => item.site.id), ...scene.overflow.map(item => item.id)].sort(), ['nearby', 'site']);
    }
  }
  const newPin = nodes.map(item => item.dc === 'site' ? { ...item, point: { lon: 40, lat: 30 } } : item);
  assert.equal(mapLocations(newPin).locations[0].point.lon, 40);
  const conflict = mapLocations([{ ...nodes[0], point: { lon: 40, lat: 30 } }, ...nodes.slice(1)]);
  assert.equal(conflict.unmapped.length, 4);
  assert.match(conflict.unmapped[0].locationIssue, /Conflicting coordinates/);
  const outside = mapScene(geography, mapProjection(view, { lon: -160, lat: 0, scale: 10 }).project, view);
  assert.equal(outside.visible.length, 0);
  assert.ok(outside.locations.every(location => location.x > view.width));
});

test('missing owner and coordinate evidence preserve known provider and operator', () => {
  const id = text => ({ toText: () => text });
  const coordinates = { latitude_e7: 12, longitude_e7: 34 };
  const evidence = {
    Nodes: new Map([['node', [null, { Present: { value: { operator: [id('operator')] } } }]]]),
    Operators: new Map([['operator', [null, { Present: { value: { provider: [id('provider')], data_center: 'dc' } } }]]]),
    DataCenters: new Map([['dc', [null, { Present: { value: { registered_owner: '', coordinates: [coordinates] } } }]]]),
  };
  const ready = { work: 'settled' };
  const node = memberEvidence(evidence, 'node', 'Retained', ready);
  assert.equal(node.owner, '');
  assert.equal(node.provider, 'provider');
  assert.equal(node.operatorId, 'operator');
  assert.ok(node.point);
  evidence.DataCenters.set('dc', [null, { Unavailable: { reason: 'fixture error' } }]);
  const failed = memberEvidence(evidence, 'node', 'Retained', ready);
  assert.equal(failed.provider, 'provider');
  assert.match(failed.locationIssue, /^Could not load/);
  evidence.DataCenters.clear();
  assert.ok(memberEvidence(evidence, 'node', 'Retained', { work: 'running', stage: 'DataCenters' }).locationPending);
});

test('snapshot binds scope and accepted digest to a deterministic all-role scene and report', () => {
  const model = {
    ids: ['1', '2'], order: 'AThenB', step: 1, version: 66013n, subnet: 'subnet', scenario: 'Proposal #1 then Proposal #2',
    stateLabel: 'After proposal #1', beforeCount: 13, selectedCount: 40, membership: '2 members', summary: 'Compare.', notes: ['Evidence scope.'],
    governance: [{ id: 1n, lifecycle_status: 1, observed_at_nanos: 1n, payload_hash: Uint8Array.of(12), wire_extra: Uint8Array.of(13) }],
    dimensions: compositionDimensions(new Map(), new Map()), previewRevision: 'preview',
    members: [{ id: 'one', dc: 'site | <test>', role: 'Added', point: { lon: 2, lat: 3 } },
      { id: 'two', dc: 'site | <test>', role: 'Retained', point: { lon: 2, lat: 3 } },
      { id: 'three', dc: 'other', role: 'Removed', point: { lon: 4, lat: 6 } }],
    calculation: { inputHash: 'confirmed-digest', analysis_version: 3 },
  };
  const snapshot = reportSnapshot(model, []);
  const later = reportSnapshot({ ...model, step: 2 }, []);
  assert.notDeepEqual(later.scope, snapshot.scope);
  const projection = mapProjection(view, fitLocations(snapshot.geography.locations, view));
  const scene = mapScene(snapshot.geography, projection.project, view);
  assert.equal(scene.visible.reduce((sum, location) => sum + location.nodes.length, 0), 3);
  model.members[0].dc = 'changed after snapshot';
  assert.ok(Object.isFrozen(snapshot.members[0]));
  assert.ok(Object.isFrozen(snapshot.governance[0].payload_hash));
  assert.equal(snapshot.governance[0].wire_extra, undefined);
  const markdown = reviewMarkdown(snapshot);
  assert.match(markdown, /Assuming proposal #1 is executed before proposal #2/);
  assert.match(markdown, /maximum possible is <del>5<\/del> → <ins>14<\/ins>/);
  assert.match(markdown, /<ins>Add<\/ins>/);
  assert.doesNotMatch(markdown, /Step [0-9]|confirmed-digest|Proposer’s stated purpose|Evidence scope|## Summary|## Review findings|Original verification/);
  assert.match(technicalMarkdown(snapshot), /confirmed-digest/);
  assert.match(markdown, /\]\(map\.png\)/);
  assert.match(markdown, /site \\\| &lt;test&gt;/);
  assert.match(markdown, /Other Nodes \(1\)/);
  assert.match(markdown, /^\|  \| two \|/m);
  assert.doesNotMatch(markdown, /Reviewer vote|Reviewer summary|Reviewer attribution|https:\/\/(?!dashboard\.internetcomputer\.org\/)/);
  assert.match(reviewMarkdown(snapshot, { vote: 'Adopt', summary: 'Opinion', attribution: 'Reviewer' }), /\*\*VOTE\*\*: Adopt/);
});

test('archive puts the exact Markdown and PNG bytes at their relative paths', async () => {
  const files = [['review.md', new TextEncoder().encode('![map](map.png)')], ['map.png', Uint8Array.of(0x89, 0x50, 0x4e, 0x47)]];
  const zip = new Uint8Array(await reviewZip(files).arrayBuffer());
  const header = new DataView(zip.buffer);
  let offset = 0;
  for (const [name, bytes] of files) {
    assert.equal(header.getUint32(offset, true), 0x04034b50);
    const length = header.getUint16(offset + 26, true);
    assert.equal(new TextDecoder().decode(zip.slice(offset + 30, offset + 30 + length)), name);
    const data = offset + 30 + length;
    assert.deepEqual(zip.slice(data, data + header.getUint32(offset + 18, true)), bytes);
    offset = data + bytes.length;
  }
  assert.equal(header.getUint32(offset, true), 0x02014b50);
  assert.equal(header.getUint32(zip.length - 6, true), offset);
});

test('publication marks each changed value and keeps material coverage with the finding', () => {
  const add = '2vxsx-fae';
  const remove = 'aaaaa-aa';
  const subnet = 'tdb26-jop6k-aogll-7ltgs-eruif-6kk7m-qpktf-gdiqx-mxtrf-vb5e6-eqe';
  const before = { valid_pairs: 4, total_pairs: 6, minimum_metres: [2400], mean_metres: [3100], maximum_metres: [5100] };
  const after = { ...before, minimum_metres: [3100] };
  const model = {
    scope: { ids: ['1'], step: 1, subnet }, beforeCount: 13, selectedCount: 12,
    members: [{ id: add, role: 'Added', region: 'South America, CO', dc: 'bo1', owner: '<script>|owner\rsecond line' },
      { id: remove, role: 'Removed', region: 'North America, CA' }],
    dimensions: [{ label: 'Country', distinct: metricDelta(3, 4), largest: metricDelta(4, 4), coefficient: metricDelta(2, 3), partial: true }],
    distances: distanceSummary(before, after), geography: { mapped: 1, total: 2 },
    reviewChecks: { instructions: [{ proposal: '1', publication: { concerns: [],
      transitions: [{ subnet, remaining: 2 }] } }], interactions: { state: 'incomplete', limited: true, findings: [] } },
  };
  const report = reviewMarkdown(model, { summary: '<script>Untrusted</script>' });
  const [added, removed] = report.split('\n').filter(line => /<(ins|del)>(Add|Remove)</.test(line));
  assert.equal(added.match(/<ins>/g).length, 7);
  assert.equal(removed.match(/<del>/g).length, 7);
  assert.match(added, /<ins>\[2vxsx-fae\]\(https:\/\/dashboard\.internetcomputer\.org\/network\/nodes\/2vxsx-fae\)<\/ins>/);
  assert.match(added, /owner second line/);
  assert.match(added, /<ins>Colombia \(CO\)<\/ins>/);
  assert.match(removed, /<del>Canada \(CA\)<\/del>/);
  assert.match(report, /<del>13<\/del> → <ins>12<\/ins>/);
  assert.match(report, /<del>2\.4 km<\/del> → <ins>3\.1 km<\/ins>/);
  assert.match(report, /2 additional faults tolerable/);
  assert.match(report, /Distances use only node pairs with usable registered coordinates/);
  assert.doesNotMatch(report, /<script>|Governance check|Other interactions|3 would exceed|Step [0-9]/);
  model.reviewChecks.interactions.findings.push({ proposal: '2', publication: 'A text reference to ' + add + ' requires context.' });
  assert.match(reviewMarkdown(model), /\[Proposal #2\].*text reference/s);
  assert.match(reviewMarkdown(model), /partial search/);
});


test('publication distinguishes pending, failed, bounded, historical and complete search evidence', () => {
  assert.match(publicationCoverage({ state: 'pending', findings: [] }), /still in progress/);
  assert.match(publicationCoverage({ state: 'failed', findings: [] }), /did not complete/);
  const bounded = publicationCoverage({ state: 'incomplete', findings: [] });
  assert.match(bounded, /in the proposals checked/);
  assert.doesNotMatch(bounded, /no other open proposals/);
  const observedAt = '2026-12-09 12:30 UTC';
  assert.match(publicationCoverage({ state: 'stale', findings: [], previousIncomplete: true, observedAt }),
    /refresh failed.*2026-12-09 12:30 UTC.*part of the relevant proposals/);
  assert.match(publicationCoverage({ state: 'complete', findings: [] }), /The search found no other open proposals referencing these nodes\./);
  assert.match(publicationCoverage({ state: 'complete', findings: [], observedAt }, true), /historical search.*in its scope/);
  assert.match(publicationCoverage({ state: 'incomplete', findings: [{}] }), /partial search/);
  assert.match(publicationCoverage({ findings: [] }), /could not be verified/);
});

test('an explicit recommendation leads the review without changing Pending or the observed facts', () => {
  const snapshot = {
    scope: { ids: ['1'], step: 1, registry: '66344', subnet: 'subnet' }, beforeCount: 13, selectedCount: 7,
    members: [{ id: 'outgoing', role: 'Removed' }], geography: {},
    dimensions: [{ key: 'RegisteredCountry', label: 'Country', largest: metricDelta(2, 2) }],
    governance: [{ id: 1n, lifecycle_status: 1, observed_at_nanos: 1n }],
  };
  const summary = 'I recommend rejection — the provider has not explained why this removal is necessary.';
  const markdown = reviewMarkdown(snapshot, { vote: 'Pending', summary });
  assert.match(markdown, /\*\*VOTE\*\*: Pending\n\n\*\*TLDR\*\*: I recommend rejection —/);
  assert.ok(markdown.includes(summary));
  assert.match(markdown, /largest country group contains 2 nodes in both states, representing 15% before and 29% after/);
  assert.match(markdown, /Registry 66344.*#1 · Open observed/s);
  assert.doesNotMatch(markdown, /I voted|VOTE\*\*: (?:NO|YES)|recommend adoption/);
});

test('publication keeps material checks as paragraphs and preserves the live structure on replay', () => {
  const snapshot = {
    scope: { ids: ['145102'], step: 1, registry: '66344', subnet: 'subnet' },
    beforeCount: 13, selectedCount: 13, members: [{ id: 'incoming', label: 'incoming', role: 'Added' }], dimensions: [], geography: {},
    reviewChecks: { instructions: [{ proposal: '145102', publication: {
      concerns: ['Incoming assignments outside the checked Registry records remain unverified.'],
      transitions: [{ subnet: 'subnet', remaining: 2 }],
    } }], interactions: { state: 'incomplete', findings: [] } },
  };
  assert.equal(reviewMarkdown(snapshot), reviewMarkdown(resolveReviewEvidence({ id: 'case', data: { report: snapshot } }).snapshot));
  const markdown = reviewMarkdown(resolveReviewEvidence({ id: 'case', data: { report: snapshot } }, { details: JSON.stringify({
    caseSha256: 'case', registry: '66344',
    coverage: { checked: 4, listed: 4, assignments: [[{ __principal__: 'incoming' }, { OtherSubnet: { __principal__: 'other' } }]] },
  }) }).snapshot);
  assert.match(markdown, /Modelled margin: 2 additional faults tolerable[\s\S]*Incoming assignment concern for incoming: assigned to other\.\n\nThe search found no other references in the proposals checked\. Coverage was incomplete\./);
  assert.doesNotMatch(markdown, /unverified|## Summary|## Review findings/);
  assert.match(reviewMarkdown({ ...snapshot, replay: { kind: 'Recorded action with synthetic evidence' } }),
    /This comparison uses synthetic evidence\./);
});

test('retained discovery prose links textual and executable evidence without instructions to the reviewer', () => {
  const checks = { state: 'complete', findings: [
    { proposal: '42', publication: 'Node A. The principal appears in proposal text. Inspect its context.' },
    { proposal: '43', publication: 'Node B. Both executable instructions reference this node. Inspect the proposed operations and their applicability.' },
    { proposal: '44', publication: 'Node C. A Boundary role and consensus assignment are incompatible for the same node.' },
  ] };
  const lines = publicationInteractions(checks);
  assert.equal(lines.length, 3);
  assert.match(lines[0], /\[Proposal #42\].*mentions this node in its text/);
  assert.match(lines[1], /\[Proposal #43\].*Both executable instructions refer to this node/);
  assert.match(lines[2], /\[Proposal #44\].*assignments? .*incompatible/);
  assert.doesNotMatch(lines.join(' '), /Inspect|I found no other/);
});
