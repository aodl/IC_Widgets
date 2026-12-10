import test from 'node:test';
import assert from 'node:assert/strict';
import { boundaryGeography, continents } from '../src/boundary-geography.js';
import { boundaryConfiguration, configurationText, ipv4Quality, usableBoundaryDomain } from '../src/boundary-configuration.js';
import { onDemandRequest } from '../src/on-demand-request.js';
import { retainedBoundaryDimensions } from '../src/boundary-model.js';
import { boundaryPublication } from '../src/boundary-report.js';

const node = (id, dc, lon, role = 'Retained', extra = {}) => ({
  id, dc, point: lon === undefined ? undefined : { lat: 0, lon }, region: 'Europe, PL', role, ...extra,
});

test('Boundary configuration distinguishes absent, unavailable, malformed, special-use and duplicate values', () => {
  assert.equal(ipv4Quality(undefined), 'absent');
  assert.equal(ipv4Quality('78.12.3.256'), 'malformed');
  assert.equal(ipv4Quality('0177.0.0.1'), 'malformed');
  assert.equal(ipv4Quality('198.51.100.19'), 'special-use');
  assert.equal(ipv4Quality('10.1.2.3'), 'special-use');
  assert.equal(ipv4Quality('8.8.4.4'), 'public-format');
  assert.ok(usableBoundaryDomain('boundary.example.org.'));
  assert.ok(!usableBoundaryDomain('https://boundary.example.org'));
  assert.ok(!usableBoundaryDomain(undefined));
  assert.equal(configurationText({ configurationKnown: true }).ipv4, 'Not recorded');
  assert.match(configurationText({}).ipv4, /Unavailable/);
  const added = node('incoming', 'wa3', 1, 'Added', { configurationKnown: true, ipv4: '10.0.0.1', domain: 'boundary.example.org' });
  const other = node('other', 'lv1', 2, 'Retained', { configurationKnown: true, ipv4: added.ipv4, domain: 'BOUNDARY.EXAMPLE.ORG.' });
  const findings = boundaryConfiguration([added, other], true);
  assert.equal(findings.length, 3);
  assert.ok(findings.every(line => line.startsWith('Operational configuration:')));
  assert.match(boundaryConfiguration([{ ...added, ipv4: '8.8.4.4', domain: undefined }], true)[0], /absent/);
});

test('geography uses sites, keeps outgoing references and exposes loss of nearest alternative', () => {
  const old = node('old', 'a', 0, 'Removed', { provider: 'shared', owner: 'shared' });
  const atB = node('b1', 'b', 1, 'Retained', { provider: 'shared', owner: 'shared' });
  const secondAtB = node('b2', 'b', 1, 'Retained');
  const remote = node('far', 'c', 8);
  const { regions, rows } = boundaryGeography([old, atB, secondAtB, remote]);
  assert.deepEqual(regions.map(row => row.region), continents);
  assert.equal(regions.find(row => row.region === 'Africa').roles.text, '0');
  const atA = rows.find(row => row.location === 'a');
  assert.deepEqual(atA.states.map(state => state.primary.dc), ['a', 'b']);
  assert.deepEqual(atA.states.map(state => state.alternative.dc), ['b', 'c']);
  assert.equal(atA.states[0].provider, 'Shared');
  assert.equal(atA.states[1].owner, 'Unknown');
  const atBRef = rows.find(row => row.location === 'b');
  assert.notEqual(atBRef.states[1].alternative.dc, 'b');
  assert.ok(atBRef.states[1].alternative.metres > atBRef.states[0].alternative.metres);
  const single = boundaryGeography([old, atB, secondAtB]);
  assert.equal(single.worstAlternative[1], 'No alternative');
  assert.match(single.regions.find(row => row.region === 'Europe').note, /One represented data centre/);
});

test('fixed reference set is independent of stage, co-located sites are distinct and missing coordinates are withheld', () => {
  const a = node('a', 'a', 0);
  const b = node('b', 'b', 0, 'Removed');
  const c = node('c', 'c', 5, 'Added', { region: 'Asia, JP' });
  const references = [a, b, c];
  const stageOne = boundaryGeography([a, b], references);
  const stageTwo = boundaryGeography([a, b, c], references);
  assert.deepEqual(stageOne.rows.map(row => row.location), stageTwo.rows.map(row => row.location));
  assert.deepEqual(stageOne.rows.map(row => row.states[0]), stageTwo.rows.map(row => row.states[0]));
  assert.equal(stageOne.rows[0].states[0].primary.dc, 'a');
  assert.equal(stageOne.rows[0].states[0].alternative.metres, 0);
  assert.equal(stageOne.worstAlternative[1], 'No alternative');
  assert.equal(boundaryGeography([a, { ...b, point: undefined }]).worstPrimary[0], 'Unavailable');
  assert.ok(boundaryGeography([a, { ...b, region: undefined }]).regions.some(row => row.region === 'Unknown'));
  assert.match(boundaryGeography([a, { ...c, role: 'Removed' }]).regions.find(row => row.region === 'Asia').note, /No registered roles/);
});

test('busy selection waits for idle, retries once and drops superseded requests', async () => {
  const request = () => undefined;
  const calls = [];
  const busy = { Err: 'another on-demand request is running' };
  const call = async (_, action) => {
    calls.push(action === request ? 'review' : 'busy');
    if (action === request) return calls.length === 1 ? busy : { Ok: 'ready' };
    return calls.length === 2;
  };
  const reply = await onDemandRequest(call, () => true, request, () => calls.push('waiting'), async () => {});
  assert.deepEqual(reply, { Ok: 'ready' });
  assert.deepEqual(calls, ['review', 'waiting', 'busy', 'review']);
  let active = true;
  let attempts = 0;
  assert.equal(await onDemandRequest(async () => { attempts++; return busy; }, () => active, request,
    undefined, async () => { active = false; }), undefined);
  assert.equal(attempts, 1);
});

test('Boundary publication reuses membership sections and roles without a consensus margin', () => {
  const members = [node('first', 'a', 0), node('second', 'b', 1), node('out', 'c', 2, 'Removed', { configurationKnown: true }),
    node('new', 'd', 4, 'Added', { configurationKnown: true, ipv4: '8.8.4.4', domain: 'custom.example.org' }),
    node('newer', 'e', 5, 'Added')];
  const dimensions = [{ label: 'Country', coefficient: { text: '2' } }];
  const markdown = boundaryPublication({ scope: { ids: ['145096'], registry: '66565', step: 1 }, members,
    proposed: true, beforeCount: 3, selectedCount: 4, notes: [], final: [], dimensions,
    geography: { mapped: 5, total: 5 } });
  assert.match(markdown, /API Boundary Node pool/);
  assert.match(markdown, /<ins>Add<\/ins>/);
  assert.match(markdown, /<ins>8\.8\.4\.4<\/ins> \| <ins>custom\.example\.org<\/ins>/);
  assert.match(markdown, /<del>Not recorded<\/del> \| <del>Not recorded<\/del>/);
  assert.match(markdown, /<summary>Other Nodes \(2\)<\/summary>/);
  assert.match(markdown, /Nakamoto coefficients/);
  assert.match(markdown, /Boundary role removal leaves the node registered/);
  assert.match(markdown, /more than one-third of the pool’s roles/);
  assert.doesNotMatch(markdown, /service health|reachability/);
  assert.doesNotMatch(markdown, /Reviewer vote|Reviewer attribution|fault margin|Configured version \|/);
  assert.match(markdown, /\]\(map\.png\)/);
  const changed = boundaryPublication({ scope: { ids: ['145096'], registry: '66565', step: 1 }, members,
    proposed: true, beforeCount: 2, selectedCount: 3, notes: [], final: [], dimensions,
    geography: { mapped: 5, total: 5 } });
  assert.match(changed, /maximum possible is <del>1<\/del> → <ins>2<\/ins>/);
});

test('legacy Boundary replay with incomplete grouping keeps unknowns and honours saved thresholds', () => {
  const members = new Map([
    ['a', { dc: 'one', region: 'Europe, PL', provider: 'owner' }],
    ['b', { dc: 'one', region: 'Europe, PL', provider: 'owner' }],
    ['c', { dc: 'two', region: 'unstructured' }],
  ]);
  const present = { key: 'Operator', thresholds: [2, 1], coefficient: { text: '1' } };
  const [site, provider, continent, saved] = retainedBoundaryDimensions(
    [{ key: 'DataCenter' }, { key: 'Provider' }, { key: 'RegisteredContinent' }, present],
    members, new Set(['a', 'b', 'c']), new Set(['a', 'b']),
  );
  assert.deepEqual(site.thresholds, [2, 1]);
  assert.equal(site.coefficient.text, '1');
  assert.deepEqual(provider.thresholds, [2, 1]);
  assert.equal(provider.coefficient.text, '1 · Before unavailable');
  assert.equal(continent.coefficient.text, '1 · Before unavailable');
  assert.equal(saved, present);
});
