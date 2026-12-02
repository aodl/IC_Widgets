import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

const [input, output] = process.argv.slice(2).map(path => resolve(path));
const files = (await readdir(input)).filter(path => path.endsWith('-portable.json')).sort();
assert.equal(files.length, 6);
const records = await Promise.all(files.map(async path => ({
  name: path.replace(/-portable\.json$/, ''), record: JSON.parse(await readFile(resolve(input, path), 'utf8')),
})));
const source = await build({ stdin: { resolveDir: resolve('web'), contents: `
import { verifyCase } from './src/review-case.js';
import { boundaryPublication, boundaryTechnical } from './src/boundary-report.js';
import { boundaryGeography } from './src/boundary-geography.js';
import { prepareReviewPackage } from './src/review-export.js';
import { resolveReviewEvidence, technicalReviewEvidence } from './src/review-evidence.js';
window.revise = async (records) => {
  const verified = await Promise.all(records.map(async item => ({ name: item.name, accepted: await verifyCase(item.record) })));
  const fixed = new Map();
  for (const { accepted: { data: { report } } } of verified) {
    const key = report.scope.inputHash;
    if (!fixed.has(key)) fixed.set(key, new Map());
    for (const member of report.members) fixed.get(key).set(member.id, member);
  }
  const output = [];
  const bytes = async content => Array.from(new Uint8Array(await content.arrayBuffer()));
  for (const { name, accepted } of verified) {
    const report = accepted.data.report;
    report.referenceMembers = [...fixed.get(report.scope.inputHash).values()];
    const analysis = boundaryGeography(report.members, report.referenceMembers);
    const effective = resolveReviewEvidence(accepted);
    const markdown = boundaryPublication(effective.snapshot);
    const technical = boundaryTechnical(effective.snapshot) + technicalReviewEvidence(effective);
    const pkg = await prepareReviewPackage(accepted, markdown, undefined, undefined, effective, technical);
    output.push({ name, digest: accepted.id, report: markdown, technical, manifest: JSON.parse(pkg.manifest),
      png: await bytes(pkg.map), zip: await bytes(pkg.zip), count: [report.beforeCount, report.selectedCount],
      registry: report.scope.registry, assignments: report.assignmentCoverage, geography: analysis,
      coefficients: report.dimensions.map(row => row.coefficient.text), thresholds: report.dimensions.map(row => row.thresholds) });
  }
  return output;
};
` }, bundle: true, write: false });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const populations = {
  22: { threshold: 8, coefficients: [1, 2, 7, 4, 4, 7] },
  23: { threshold: 8, coefficients: [1, 2, 7, 4, 4, 7] },
  20: { threshold: 7, coefficients: [1, 2, 6, 3, 3, 6] },
  21: { threshold: 8, coefficients: [2, 2, 7, 4, 4, 7] },
};
const delta = (a, b) => a === b ? String(a) : a + ' → ' + b;
const markup = (a, b) => a === b ? String(a) : '<del>' + a + '</del> → <ins>' + b + '</ins>';
const expected = { '145096': [22, 23], '145097': [22, 20],
  'combined-0-step-1': [22, 23], 'combined-0-step-2': [22, 21],
  'combined-1-step-1': [22, 20], 'combined-1-step-2': [22, 21] };
try {
  const page = await browser.newPage();
  const requests = [];
  await page.route('**/*', route => {
    if (route.request().isNavigationRequest() && route.request().url() === 'http://localhost/') {
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Retained Boundary evidence replay</title>' });
    }
    requests.push(route.request().url());
    return route.abort();
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: source.outputFiles[0].text });
  const rendered = await page.evaluate(items => window.revise(items), records);
  await mkdir(output, { recursive: true });
  const results = [];
  for (const { name, digest, report, technical, manifest, png, zip, count, registry, assignments, geography, coefficients, thresholds } of rendered) {
    assert.deepEqual(count, expected[name]);
    assert.equal(registry, '66565');
    if (name !== '145097') assert.deepEqual([assignments.checked, assignments.listed], [101, 101]);
    if (after > before || (name.startsWith('combined') && !name.includes('1-step-1'))) {
      assert.equal(manifest.checks.assignments, 'Complete');
      assert.match(report, /incoming node is registered and unassigned/);
    } else {
      assert.equal(manifest.checks.assignments, 'Not applicable');
    }
    assert.match(technical, new RegExp('Cross-proposal discovery status: ' + manifest.checks.discovery + '\\.'));
    assert.equal(manifest.caseSha256, digest);
    assert.equal(manifest.publicationRevision, 'boundary-membership/5');
    assert.match(report, /API Boundary Node pool/);
    assert.match(report, /\| IPv4 \| Domain \|/);
    assert.match(report, /<summary>Other Nodes/);
    const [before, after] = count.map(size => populations[size]);
    assert.deepEqual(coefficients, before.coefficients.map((value, i) => delta(value, after.coefficients[i])), name);
    assert.deepEqual(thresholds, before.coefficients.map(() => [before.threshold, after.threshold]), name);
    const coefficientRow = '| ' + before.coefficients.map((value, i) => markup(value, after.coefficients[i])).join(' | ') + ' |';
    const maximum = 'The maximum possible is ' + markup(before.threshold, after.threshold) + '.';
    for (const text of [report, technical]) {
      const section = text.split('### Nakamoto coefficients\n')[1]?.split('### Distances between registered node locations')[0];
      assert.ok(section?.includes(coefficientRow), name + ': rendered coefficients');
      assert.ok(section?.includes(maximum), name + ': rendered maximum');
    }
    assert.match(technical, /Descriptive concentration recomputed from the original pinned registered grouping evidence/);
    assert.match(report, /\]\(map\.png\)/);
    assert.doesNotMatch(report, /Reviewer vote|Reviewer attribution|fault margin|\| Configured version \|/);
    const image = Buffer.from(png);
    assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    const folder = resolve(output, name);
    await mkdir(folder, { recursive: true });
    await writeFile(resolve(folder, 'review.md'), report);
    await writeFile(resolve(folder, 'map.png'), image);
    await writeFile(resolve(folder, 'technical-evidence.md'), technical);
    await writeFile(resolve(folder, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    const packageFile = resolve(folder, 'review.zip');
    await writeFile(packageFile, Buffer.from(zip));
    for (const [file, digest] of Object.entries(manifest.files)) {
      const extracted = execFileSync('unzip', ['-p', packageFile, file]);
      assert.equal(hash(extracted), digest);
      assert.equal(hash(await readFile(resolve(folder, file))), digest);
    }
    const originalArchive = await readFile(resolve(input, name + '-review.zip'));
    results.push({ name, count, registry, assignments, geography, manifest, coefficients, thresholds,
      newZip: hash(Buffer.from(zip)), originalZip: hash(originalArchive) });
  }
  const combined = results.filter(row => row.name.startsWith('combined'));
  assert.ok(combined.every(row => JSON.stringify(row.geography.rows.map(item => [item.location, item.states[0]]))
    === JSON.stringify(combined[0].geography.rows.map(item => [item.location, item.states[0]]))));
  assert.deepEqual(requests, []);
  await writeFile(resolve(output, 'verification.json'), JSON.stringify({ requests, results }, null, 2) + '\n');
  console.log('Six retained cases regenerated in Chromium with zero network requests.');
} finally { await browser.close(); }
