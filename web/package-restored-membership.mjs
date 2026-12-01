import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';
import { diagnosisMarkdown } from './src/review-diagnosis.js';
import { reviewZip } from './src/review-export.js';

const [sourceDir, baselineIndex, output] = process.argv.slice(2);
assert.ok(sourceDir && baselineIndex && output, 'Provide continuation inputs, recovery index, and output ZIP.');
const index = JSON.parse(await readFile(baselineIndex, 'utf8'));
const baselineDir = dirname(baselineIndex);
const json = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const sha = value => createHash('sha256').update(value).digest('hex');
const read = (id, role) => readFile(sourceDir + '/' + id + '-' + role + '.json');
const attached = 'Separate cross-proposal discovery evidence was unavailable for this restoration.';
const js = await build({
  stdin: {
    resolveDir: new URL('.', import.meta.url).pathname,
    contents: `
      import { verifyCase } from './src/review-case.js';
      import { reviewMarkdown } from './src/review-markdown.js';
      import { prepareReviewPackage } from './src/review-export.js';
      window.prepareMembership = async ({ portable, assignment, observation, notice }) => {
        const record = await verifyCase(portable);
        const original = record.data.report;
        let checks = original.reviewChecks;
        if (checks) checks = { ...checks, interactions: { ...checks.interactions, state: 'failed', findings: [] },
          instructions: checks.instructions.map(item => !item.publication ? item : ({
            ...item, publication: { ...item.publication, concerns: item.publication.concerns.filter(text =>
              text !== 'Incoming assignments outside the checked Registry records remain unverified.') },
          })),
        };
        const body = reviewMarkdown({ ...original, reviewChecks: checks });
        const markdown = body.replace(/\\n\\n/, '\\n\\n' + notice + '\\n\\n' + observation + '\\n\\n' + assignment.summary + '\\n\\n');
        const pkg = await prepareReviewPackage(record, markdown, undefined, undefined, JSON.stringify(assignment),
          JSON.stringify({ caseSha256: record.id, registry: original.scope.registry, summary: { state: 'failed', findings: [] },
            reason: 'Separate cross-proposal discovery unavailable for this restoration.' }));
        return { markdown, map: Array.from(new Uint8Array(await pkg.map.arrayBuffer())), manifest: JSON.parse(pkg.manifest) };
      };
    `,
  },
  write: false, bundle: true,
});

const server = createServer((request, response) => {
  if (request.url === '/render.js') {
    response.writeHead(200, { 'content-type': 'application/javascript' });
    response.end(js.outputFiles[0].contents);
  } else {
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end('<!doctype html><title>Offline Membership package preparation</title><script src="/render.js"></script>');
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  const unexpected = [];
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    unexpected.push(route.request().url());
    return route.abort();
  });
  await page.goto(origin);
  await page.waitForFunction(() => typeof window.prepareMembership === 'function');
  const files = [], rows = [];
  for (const anchor of index) {
    const id = anchor.proposal;
    const applicable = anchor.outcome === 'Applied';
    const lifecycleBytes = await read(id, 'lifecycle');
    const lifecycleWire = await readFile(sourceDir + '/' + id + '-lifecycle.did.bin');
    const lifecycle = JSON.parse(lifecycleBytes);
    assert.equal(lifecycle.payloadSha256, anchor.originalGovernanceObservations[0].payload_hash);
    assert.equal(lifecycle.replySha256, sha(lifecycleWire));
    const record = JSON.parse(await read(id, applicable ? 'portable' : 'diagnosis'));
    const assigned = JSON.parse(await read(id, 'assignments'));
    assert.equal(assigned.coverage.checked, assigned.coverage.listed);
    assert.equal(assigned.coverage.missing_subnets.length, 0);
    const assignment = {
      ...assigned, caseSha256: record.id, registry: anchor.registry, state: 'Complete',
      summary: 'Incoming assignment check at Registry ' + anchor.registry + ' - ' + assigned.coverage.checked + '/' + assigned.coverage.listed
        + ' listed subnets checked. ' + assigned.coverage.assignments.map(([principal, kind]) =>
          principal.__principal__ + ' is ' + ({ RegisteredUnassigned: 'registered and unassigned', TargetSubnet: 'already assigned to the target subnet' }
            [Object.keys(kind)[0]] ?? Object.keys(kind)[0])).join('. ') + '.',
    };
    const reviewerReply = await readFile(join(baselineDir, id + '-baseline.did.bin'));
    assert.equal(sha(reviewerReply), anchor.reviewerReplySha256);
    const observation = 'Separate Governance lifecycle refresh: ' + lifecycle.lifecycle + ' at ' + lifecycle.observedAt + '.';
    const notice = '**Reviewer judgement required. No vote selected.**';
    const data = [
      ['original-reviewer-reply.did.bin', reviewerReply],
      ['governance-lifecycle.json', lifecycleBytes],
      ['governance-lifecycle.did.bin', lifecycleWire],
    ];
    let manifest;
    if (applicable) {
      const prepared = await page.evaluate(value => window.prepareMembership(value), { portable: record, assignment, observation, notice });
      const map = Buffer.from(prepared.map);
      assert.ok(map.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
      manifest = prepared.manifest;
      const markdown = Buffer.from(prepared.markdown);
      assert.equal(sha(markdown), manifest.files['review.md']);
      assert.equal(sha(map), manifest.files['map.png']);
      data.push(['review.md', markdown], ['map.png', map], ['portable-case.json', json(record)]);
    } else {
      assert.equal(sha(record.evidence), record.id);
      const markdown = diagnosisMarkdown(record, assignment, [observation, attached, notice]);
      manifest = { schema: 'ic-widgets-membership-diagnosis-package/1', proposalIds: [id], registryVersion: anchor.registry,
        scope: record.scope, caseSha256: record.id, comparison: record.state, originalObservation: record.observed };
      data.push(['review.md', Buffer.from(markdown)], ['diagnosis.json', json(record)]);
    }
    data.push(['assignments.json', json(assignment)]);
    manifest.checks = { baseline: applicable ? 'Verified comparison at the original pin' : 'Retained failed modeled precondition',
      assignments: 'Complete at the original pin', discovery: 'Unavailable', governanceLifecycle: lifecycle.lifecycle, lifecycleObservedAt: lifecycle.observedAt,
      reviewerJudgement: 'Required' };
    manifest.files = Object.fromEntries(data.map(([name, bytes]) => [name, sha(bytes)]));
    const folder = 'proposal-' + id;
    rows.push({ folder, id, pin: anchor.registry, comparison: manifest.checks.baseline,
      checked: assigned.coverage.checked, listed: assigned.coverage.listed, assignments: assignment.summary,
      discovery: 'Unavailable', lifecycle: lifecycle.lifecycle, observedAt: lifecycle.observedAt, reviewerJudgement: 'Required',
      manifestSha256: sha(json(manifest)) });
    files.push(...[...data, ['manifest.json', json(manifest)]].map(([name, content]) => [folder + '/' + name, content]));
  }
  assert.deepEqual(unexpected, []);
  assert.equal(rows.length, 11);
  files.push(['batch-index.json', json(rows)]);
  files.push(['README.md', Buffer.from('# Recovered Membership reviews\n\n'
    + 'Read each review.md and its manifest. Import a portable-case.json for any of the six applicable cases through Capture queue and saved reviews. '
    + 'The five adverse reviews have separate diagnostics and retained wire evidence. Each case uses Registry 66344. '
    + 'The dated lifecycle refresh and assignments are separate evidence. Discovery was unavailable for this restoration. All eleven require reviewer judgement.\n')]);
  const zip = reviewZip(files);
  await writeFile(output, new Uint8Array(await zip.arrayBuffer()));
  console.log('Verified six portable cases and maps. Packed eleven original-pin reviews.');
} finally {
  await browser.close();
  server.close();
}
