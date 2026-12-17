import { publicationChoices, publicationOptions, publicationReview } from './src/publication-preparation.js';
import { sha256 } from './src/review-case.js';
import { insertCaseRow, readCases, writeCaseRows } from './src/review-case-store.js';
import { pendingVote } from './src/review-drafts.js';
import { publicationMargin, reviewCheckSummary } from './src/review-checks.js';
import { markdownCopyField, renderPublicationPreview, reviewZip } from './src/review-export.js';
import { escape, markdownTable, membershipNodeSections, membershipDistributionDetails, reviewDecision } from './src/review-markdown.js';
import { action, branch, el, saveFile, styled } from './src/view.js';

const encode = new TextEncoder();

function render(data, draft, style) {
  const { review, revision, sourceReplies } = data;
  const { registry_version: pin, proposals: [proposal] } = review.report.manifest;
  const scenario = review.report.scenarios[0];
  const comparisons = (scenario?.subnets ?? []).map(([subnet, state]) => {
    const projected = state.after_steps[0]?.[0];
    return [subnet.toText(), state.baseline.member_count, projected?.member_count ?? 'Unavailable',
      projected?.added.length ?? 'Unavailable', projected?.removed.length ?? 'Unavailable'];
  });
  const [single] = comparisons;
  let outcome;
  if (comparisons.length === 1 && typeof single[2] === 'number') {
    const [subnet, before, after, added, removed] = single;
    const count = after === before ? 'would stay at ' + after : 'would go from ' + before + ' to ' + after;
    const change = [added && added + (added === 1 ? ' node would join' : ' nodes would join'),
      removed && removed + (removed === 1 ? ' node would leave' : ' nodes would leave')].filter(Boolean);
    outcome = 'Subnet `' + subnet + '` ' + count + (after === 1 ? ' member.' : ' members.')
      + (change.length ? ' ' + change.join(' and ') + '.' : '');
  } else if (comparisons.length) {
    outcome = markdownTable({ headers: ['Subnet', 'Observed members', 'Projected members', 'Added', 'Removed'],
      rows: comparisons });
  }
  const locationLimits = (data.membership?.comparisons ?? []).flatMap(([subnet, profile]) => {
    const { valid_pairs: known, total_pairs: total } = profile.selected.distances;
    return known < total ? ['Registered coordinates cover ' + known + ' of ' + total
      + ' node pairs in the projected committee for `' + subnet.toText() + '`.'] : [];
  });
  const listed = review.total_listed_subnets[0];
  const checks = scenario ? reviewCheckSummary(review.review_checks?.[0], branch(scenario.id)).instructions : [];
  const findings = checks.flatMap(({ publication }) => [
    ...publication.concerns,
    ...publication.transitions.map(transition => 'Modelled fault margin for ' + transition.subnet + ' · '
      + (transition.remaining === undefined ? 'Unavailable' : publicationMargin(transition.remaining))),
  ]).map(escape);
  return [
    '# ' + escape(style.heading || 'Membership review') + ' · #' + proposal.id,
    style.attribution && escape(style.attribution),
    ...style.links.map(({ label, url }) => '[' + escape(label) + '](' + url + ')'),
    ...reviewDecision(draft),
    data.fixture && 'This comparison uses a disposable development fixture.',
    outcome,
    'At Registry version ' + pin + ', the check covered ' + review.listed_subnets
      + (listed === undefined ? ' listed subnets. The total is unavailable.' : ' of ' + listed + ' listed subnets.'),
    ...findings,
    'The projection leaves open whether the change has executed or the incoming nodes have synchronized.',
    ...locationLimits,
    ...Array.from(data.maps ?? [], ([subnet, map]) => [
      '## Resulting committee for subnet `' + subnet + '`',
      '![Resulting committee for subnet ' + subnet + '](' + map.name + ')',
      map.geography.mapped + ' of ' + map.geography.total + ' projected members have usable registered coordinates.',
      ...membershipNodeSections(map.changes),
      membershipDistributionDetails(map.topology),
    ]).flat(),
    !data.maps?.size && 'Node registrations and registered topology are unavailable in this prepared revision.',
    'Evidence revision `' + revision + '`. The attached certified snapshot includes '
      + (sourceReplies ? 'the retained wire requests and replies.' : 'source receipts. Raw replies are unavailable for this revision.'),
    style.footer,
  ].filter(Boolean).join('\n\n') + '\n';
}

export function preparedPublication(data, draft = {}, template) {
  const options = publicationOptions(draft, template);
  return publicationReview(render, data, draft, options.template);
}

export async function openPreparedPublication(data, wire, maps) {
  const identity = data.reviewer + '/' + data.revision;
  const draftKey = 'prepared-membership-draft/' + identity;
  const prefix = 'prepared-membership-package/' + identity + '/';
  const rows = await readCases();
  const draft = { ...rows.find(row => row.key === draftKey)?.value };
  const template = rows.find(row => row.key === 'publication')?.value?.template;
  const vote = Object.assign(el('input'), { value: draft.vote ?? pendingVote, maxLength: 80 });
  const summary = Object.assign(el('textarea'), { value: draft.summary ?? '', maxLength: 2000, rows: 3 });
  const preview = styled('article', 'markdown-preview');
  const downloads = el('div');
  const status = el('p');
  status.setAttribute('role', 'status');
  const generated = markdownCopyField();
  const choices = publicationChoices(draft, edited);
  const section = el('section', el('h2', 'Prepare review'), el('label', 'Vote', vote),
    el('label', 'Reviewer summary', summary), choices.fields, preview);
  let rendered;
  let edit = 0;
  let writes = Promise.resolve();

  function draw() {
    generated.clear();
    try {
      choices.show(publicationOptions(draft, template));
      rendered = preparedPublication({ ...data, maps }, draft, template);
      renderPublicationPreview(preview, rendered);
    } catch (error) {
      rendered = undefined;
      preview.replaceChildren();
      status.textContent = error.message;
    }
  }

  function edited() {
    edit++;
    draft.vote = vote.value;
    draft.summary = summary.value;
    status.textContent = '';
    draw();
    const value = { ...draft };
    const row = { key: draftKey, value, bytes: encode.encode(JSON.stringify(value)).length };
    writes = writes.catch(() => {}).then(() => writeCaseRows(row));
    void writes.catch(error => { status.textContent = error.message; });
  }

  function showPackages(stored) {
    downloads.replaceChildren(...stored.filter(row => row.key.startsWith(prefix))
      .sort((a, b) => b.preparedAt - a.preparedAt || a.key.localeCompare(b.key))
      .map(row => action('Download review ZIP ' + row.revision.slice(0, 12), () => {
        saveFile('prepared-membership-' + data.snapshot.proposal[0] + '-' + row.revision.slice(0, 12)
          + '.zip', row.zip, 'application/zip');
      })));
  }

  const prepare = action('Prepare and retain review ZIP', async () => {
    if (prepare.disabled || !rendered) return;
    const ticket = edit;
    const current = () => section.isConnected && edit === ticket;
    const files = [['review.md', encode.encode(rendered)], ['certified-snapshot.didbin', wire]];
    prepare.disabled = true;
    status.textContent = 'Preparing review ZIP…';
    try {
      const results = {};
      for (const [subnet, map] of maps) {
        const bytes = await map.png();
        if (!current()) return;
        files.push([map.name, bytes]);
        results[subnet] = {
          basis: 'projected',
          image: map.name,
          members: map.members.length,
          located: map.geography.mapped,
          rosterSha256: await sha256(encode.encode(JSON.stringify(map.members.map(member => member.id).sort()))),
        };
      }
      const manifest = {
        schema: 'ic-widgets-prepared-membership-package/1',
        proposal: String(data.snapshot.proposal[0]),
        registry: String(data.review.report.manifest.registry_version),
        reviewer: data.reviewer,
        evidenceRevision: data.revision,
        ...(maps.size > 0 && { results }),
        files: Object.fromEntries(await Promise.all(files.map(async ([name, bytes]) => [name, await sha256(bytes)]))),
      };
      const manifestBytes = encode.encode(JSON.stringify(manifest, null, 2) + '\n');
      const revision = await sha256(manifestBytes);
      if (!current()) return;
      const zip = reviewZip([...files, ['manifest.json', manifestBytes]]);
      await insertCaseRow({ key: prefix + revision, zip, revision, bytes: zip.size, preparedAt: Date.now(),
        caseKey: 'prepared-membership/' + identity, proposal: manifest.proposal, registry: manifest.registry }, current);
      const stored = await readCases();
      if (section.isConnected) showPackages(stored);
      if (current()) status.textContent = 'Review ZIP prepared and retained · ' + revision.slice(0, 12);
    } catch (error) {
      if (current()) status.textContent = error.message;
    } finally {
      prepare.disabled = false;
    }
  });
  const copy = action('Copy review Markdown', async () => {
    if (!rendered) return;
    const ticket = edit;
    await generated.copy(rendered, () => section.isConnected && edit === ticket, status);
  });
  vote.addEventListener('input', edited);
  summary.addEventListener('input', edited);
  section.append(prepare, copy, status, generated.label, downloads);
  draw();
  showPackages(rows);
  return section;
}
