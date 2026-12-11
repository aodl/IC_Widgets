import { pendingVote, summaryPrompt } from './review-drafts.js';
import MarkdownIt from 'markdown-it';
import { replayLabel, roles } from './detail-model.js';
import { drawMap, fitLocations, mapCoverage, mapProjection, mapScene, siteLabel } from './review-map.js';
import { reportScope, reviewMarkdown, technicalMarkdown } from './review-markdown.js';
import { boundaryPublication } from './boundary-report.js';
import { publicationReview } from './publication-preparation.js';
import { resolveReviewEvidence, technicalReviewEvidence } from './review-evidence.js';
import { packageManifest, sha256 } from './review-case.js';
import { caseRecord, insertCaseRow, readCases, writeCaseRows, writeCaseRowsIf } from './review-case-store.js';
import { action, el, number, saveFile, styled } from './view.js';

const publicationPreview = new MarkdownIt({ html: true });
const inlineTags = new Set(['<ins>', '</ins>', '<del>', '</del>']);
publicationPreview.renderer.rules.html_inline = (tokens, i) => inlineTags.has(tokens[i].content) ? tokens[i].content : '';
publicationPreview.renderer.rules.html_block = (tokens, i) => {
  const content = tokens[i].content.trim();
  if (content === '</details>') return content;
  const detail = /^<details>\s*<summary>([^<>\n]{1,240})<\/summary>$/.exec(content);
  return detail ? '<details><summary>' + publicationPreview.utils.escapeHtml(detail[1]) + '</summary>' : '';
};
publicationPreview.renderer.rules.image = (tokens, i) => tokens[i].attrGet('src') === 'map.png' ? '<span data-report-map></span>' : '';

export function renderPublicationPreview(element, markdown) {
  element.innerHTML = publicationPreview.render(markdown);
}

export function markdownCopyField() {
  const input = Object.assign(el('textarea'), { readOnly: true, rows: 8 });
  const label = el('label', 'Generated Markdown', input);
  label.hidden = true;
  return { label, clear() { label.hidden = true; input.value = ''; }, async copy(markdown, active, status) {
    try {
      await navigator.clipboard.writeText(markdown);
      if (active()) status.textContent = 'Review Markdown copied.';
    } catch {
      if (!active()) return;
      label.hidden = false;
      input.value = markdown;
      input.focus();
      input.select();
      status.textContent = 'Review Markdown selected for manual copying. Press Ctrl+C or Command+C, or use the browser’s Copy command.';
    }
  } };
}

export async function mapPng(canvas) {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The map PNG could not be generated.');
  return new Uint8Array(await blob.arrayBuffer());
}

export function reportMap(snapshot, { evidenceRevision } = {}) {
  const view = { width: 1600, height: 790 };
  const projection = mapProjection(view, fitLocations(snapshot.geography.locations, view));
  const scene = mapScene(snapshot.geography, projection.project, view);
  const lines = [
    (evidenceRevision ? 'Resulting committee' : 'Proposal review') + ' · ' + snapshot.scope.ids.map(id => '#' + id).join(' + '),
    reportScope(snapshot),
    'Registry ' + number(snapshot.version) + ' · ' + (snapshot.scope.pool ? 'API Boundary pool' : 'Subnet ' + snapshot.scope.subnet),
    snapshot.replay && replayLabel(snapshot.replay),
    evidenceRevision ? mapCoverage(snapshot.geography, true) : snapshot.membership + ' · ' + mapCoverage(snapshot.geography),
    evidenceRevision ? 'Evidence revision ' + evidenceRevision : 'Calculation input SHA-256 ' + snapshot.scope.inputHash,
    snapshot.countries?.note,
  ].filter(Boolean);
  const header = 24 * lines.length + 52;
  const image = styled('canvas', 'report-map');
  image.width = view.width;
  image.height = header + view.height + (scene.overflow.length ? (Math.ceil(scene.overflow.length / 4) + 1) * 25 + 12 : 0);
  image.setAttribute('role', 'img');
  image.setAttribute('aria-label', 'Report map. ' + mapCoverage(snapshot.geography));
  const ctx = image.getContext('2d');
  ctx.fillStyle = '#f7fbfb';
  ctx.fillRect(0, 0, image.width, image.height);
  ctx.fillStyle = '#132637';
  lines.forEach((line, index) => {
    ctx.font = index === 0 ? 'bold 22px system-ui' : '15px system-ui';
    ctx.fillText(line, 18, 27 + 24 * index, image.width - 36);
  });
  const legend = evidenceRevision ? [{ ...roles.Retained, label: 'Member' }] : Object.values(roles);
  legend.forEach(({ label, color }, index) => {
    const x = 24 + index * 118;
    ctx.beginPath();
    ctx.arc(x, header - 20, 6, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = '#132637';
    ctx.fillText(label, x + 12, header - 15);
  });
  ctx.fillText('Dotted halo: co-located nodes · Cartographic boundaries · Natural Earth', evidenceRevision ? 142 : 392, header - 15);
  ctx.save();
  ctx.translate(0, header);
  ctx.beginPath();
  ctx.rect(0, 0, view.width, view.height);
  ctx.clip();
  drawMap(ctx, scene, projection.project);
  ctx.restore();
  if (scene.overflow.length) {
    ctx.fillText('Changed sites outside map labels', 18, header + view.height + 25);
    scene.overflow.forEach((site, index) => ctx.fillText(siteLabel(site),
      18 + index % 4 * 276, header + view.height + 50 + Math.floor(index / 4) * 25, 260));
  }
  return image;
}

const crcTable = Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});

// A standards-compatible stored ZIP. Markdown is small and PNG is already compressed.
export function reviewZip(files) {
  const encoder = new TextEncoder();
  const entries = [], directory = [];
  let offset = 0, directorySize = 0;
  for (const [name, bytes] of files) {
    const filename = encoder.encode(name);
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, crc ^ 0xffffffff, true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, filename.length, true);
    entries.push(local.buffer, filename, bytes);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer, 6, 24).set(new Uint8Array(local.buffer, 4, 24));
    central.setUint32(42, offset, true);
    directory.push(central.buffer, filename);
    directorySize += central.byteLength + filename.length;
    offset += local.byteLength + filename.length + bytes.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...entries, ...directory, end.buffer], { type: 'application/zip' });
}

export function publicationVariant(markdown, mapLink) {
  if (!mapLink) return markdown;
  const text = String(mapLink).replace(/[–—]/g, '-').replace(/[\r\n]+/g, ' ');
  return markdown.replace(/^!\[[^\n]*\]\(map\.png\)$/m, () => text);
}

export const publicationRevision = scope => scope.pool ? 'boundary-membership/7' : 'subnet-membership/4';

export function membershipPublication(snapshot, draft, template) {
  return publicationReview(snapshot.scope.pool ? boundaryPublication : reviewMarkdown, snapshot, draft, template);
}

export async function prepareReviewPackage(record, markdown, mapLink, renderedMap, evidence = resolveReviewEvidence(record), technical) {
  const assignment = evidence.assignment.details, discovery = evidence.discoveryDetails;
  const snapshot = record.data.report;
  const map = renderedMap ?? await new Promise(resolve => reportMap(snapshot).toBlob(resolve, 'image/png'));
  if (!map) throw new Error('Could not generate the map image. Try again.');
  const encoder = new TextEncoder();
  const markdownBytes = encoder.encode(markdown);
  const mapBytes = new Uint8Array(await map.arrayBuffer());
  const identity = packageManifest(record, await sha256(markdownBytes), await sha256(mapBytes));
  const files = [['review.md', markdownBytes], ['map.png', mapBytes]];
  identity.publicationRevision = publicationRevision(snapshot.scope);
  if (record.preparedWire) {
    identity.files['certified-snapshot.didbin'] = await sha256(record.preparedWire);
    files.push(['certified-snapshot.didbin', record.preparedWire]);
  }
  if (snapshot.scope.pool) {
    if (technical) {
      const bytes = encoder.encode(technical);
      identity.files['technical-evidence.md'] = await sha256(bytes);
      files.push(['technical-evidence.md', bytes]);
    }
  }
  if (assignment) {
    const evidence = JSON.parse(assignment);
    if (evidence.caseSha256 !== record.id || evidence.registry !== snapshot.scope.registry) throw new Error('Assignment evidence belongs to a different case or pin.');
    const bytes = encoder.encode(assignment);
    identity.files['assignments.json'] = await sha256(bytes);
    files.push(['assignments.json', bytes]);
  }
  if (discovery) {
    const observation = JSON.parse(discovery);
    if (observation.caseSha256 !== record.id || observation.registry !== snapshot.scope.registry) throw new Error('Discovery evidence belongs to a different case or pin.');
    const bytes = encoder.encode(discovery);
    identity.files['discovery.json'] = await sha256(bytes);
    files.push(['discovery.json', bytes]);
  }
  identity.checks = evidence.checks;
  const manifest = JSON.stringify(identity, null, 2) + '\n';
  files.push(['manifest.json', encoder.encode(manifest)]);
  const zip = reviewZip(files);
  const forum = publicationVariant(markdown, mapLink);
  return { key: 'package/' + record.id, id: record.id, ids: snapshot.scope.ids, zip,
    map, markdown: new Blob([markdownBytes]), forum, manifest, assignment, discovery,
    technical: snapshot.scope.pool ? technical : undefined,
    bytes: zip.size + map.size + markdownBytes.length + manifest.length + encoder.encode(forum).length + (technical ? encoder.encode(technical).length : 0) + (assignment ? encoder.encode(assignment).length : 0) + (discovery ? encoder.encode(discovery).length : 0) };
}

export async function savePreparedPackage(row, captured, isCurrent = () => true) {
  const previous = (await readCases()).find(item => item.key === row.key);
  const related = captured ? [caseRecord(captured)] : [];
  if (previous && previous.manifest !== row.manifest) {
    const digest = await sha256(new TextEncoder().encode(previous.manifest));
    related.push({ ...previous, key: 'package-version/' + previous.id + '/' + digest });
  }
  await writeCaseRowsIf(isCurrent, ...related, row);
}

export function markdownEditor(report, draft, isCurrent, draftChanged,
  { technical = technicalMarkdown, captured, capture, packageSaved, template, preparedMap,
    evidence = resolveReviewEvidence(captured, undefined, undefined, report) } = {}) {
  const snapshot = evidence.snapshot;
  const technicalReport = () => technical(snapshot, draft) + technicalReviewEvidence(evidence);
  let image, png = preparedMap && Promise.resolve(preparedMap), capturePromise;
  try { image = reportMap(snapshot); } catch { /* Offer a retry in the package action. */ }
  const ensureCapture = () => captured ?? (capturePromise ??= capture?.().catch(error => { capturePromise = undefined; throw error; }));
  const vote = Object.assign(el('input'), { value: draft.vote ?? pendingVote });
  const summary = Object.assign(el('textarea'), { rows: 3, value: draft.summary ?? '', placeholder: summaryPrompt });
  const attribution = Object.assign(el('input'), { value: draft.attribution ?? '' });
  const raw = Object.assign(el('textarea'), { readOnly: true, rows: 14 });
  raw.setAttribute('aria-label', 'Generated Markdown');
  const preview = styled('article', 'markdown-preview');
  const source = el('details', el('summary', 'Generated Markdown source'), raw);
  const status = styled('p', 'status');
  status.setAttribute('role', 'status');
  function update() {
    Object.assign(draft, { vote: vote.value, summary: summary.value, attribution: attribution.value });
    draftChanged?.();
    draw();
  }
  function draw() {
    raw.value = membershipPublication(snapshot, draft, template);
    renderPublicationPreview(preview, raw.value);
    if (image) preview.querySelector('[data-report-map]')?.replaceWith(image);
  }
  for (const input of [vote, summary, attribution]) input.addEventListener('input', update);
  async function exactMap() {
    image ??= reportMap(snapshot);
    if (!image.isConnected) preview.querySelector('[data-report-map]')?.replaceWith(image);
    png ??= new Promise(resolve => image.toBlob(resolve, 'image/png'));
    const map = await png;
    if (!map) {
      png = undefined;
      throw new Error('Could not generate the map image. Try again.');
    }
    return map;
  }
  const suggested = styled('div', 'actions');
  const copyForum = action('Copy forum Markdown with map link', async () => {
    await profile;
    if (!isCurrent()) return;
    try {
      await navigator.clipboard.writeText(publicationVariant(raw.value, template?.mapPlaceholder));
      status.textContent = 'Forum Markdown copied with your map link.';
    } catch { status.textContent = 'Clipboard access was unavailable.'; }
  });
  const showTemplate = () => {
    copyForum.hidden = !template?.mapPlaceholder;
    suggested.replaceChildren(...[
      template?.vote && action('Apply saved vote', () => { vote.value = template.vote; update(); }),
      template?.summary && action('Apply saved reviewer summary', () => { summary.value = template.summary; update(); }),
    ].filter(Boolean));
    draw();
  };
  showTemplate();
  const profile = template === undefined ? readCases().then(rows => {
    template = rows.find(row => row.key === 'publication')?.value.template;
    showTemplate();
  }).catch(() => { status.textContent = 'Saved publication settings are unavailable.'; }) : Promise.resolve();
  return styled('section', 'detail-section',
    styled('div', 'actions',
      action('Copy Markdown', async event => {
        const copyButton = event.currentTarget;
        await profile;
        if (!isCurrent()) return;
        try {
          await navigator.clipboard.writeText(raw.value);
          status.textContent = 'Review Markdown copied.';
        } catch {
          if (!isCurrent()) return;
          const wasOpen = source.open;
          source.open = true;
          raw.focus({ preventScroll: true });
          raw.select();
          let copied = false;
          try { copied = document.execCommand('copy'); } catch { /* Keep the selected text available. */ }
          if (copied) {
            source.open = wasOpen;
            copyButton.focus({ preventScroll: true });
            status.textContent = 'Review Markdown copied.';
          } else status.textContent = 'Select and copy the generated Markdown from the field.';
        }
      }),
      copyForum,
      action('Download review package', async event => {
        const button = event.currentTarget;
        button.disabled = true;
        status.textContent = 'Preparing review package…';
        try {
          await profile;
          if (!isCurrent()) return;
          const markdown = raw.value;
          const record = await ensureCapture();
          if (!isCurrent()) return;
          if (record && !captured) {
            if (record.preparedWire) await insertCaseRow(caseRecord(record), isCurrent);
            else await writeCaseRows(caseRecord(record));
            if (!isCurrent()) return;
            await packageSaved?.();
          }
          const map = await exactMap();
          if (!isCurrent()) return;
          let content;
          if (record) {
            const row = await prepareReviewPackage(record, markdown, template?.mapPlaceholder, map, evidence,
              snapshot.scope.pool ? technicalReport() : undefined);
            if (!isCurrent()) return;
            await savePreparedPackage(row, undefined, isCurrent);
            if (!isCurrent()) return;
            await packageSaved?.();
            status.textContent = 'Package saved locally. Reopen saved reviews to download it again.';
            if (!isCurrent()) return;
            content = row.zip;
          } else {
            content = reviewZip([['review.md', new TextEncoder().encode(markdown)], ['map.png', new Uint8Array(await map.arrayBuffer())]]);
          }
          if (!isCurrent()) return;
          saveFile('proposal-' + snapshot.scope.ids.join('-') + (snapshot.scope.ids.length > 1 ? '-after-' + snapshot.scope.step : '') + '-review.zip', content, 'application/zip');
          status.textContent = record ? 'Verified package saved locally and sent to your browser’s downloads.'
            : 'Review package sent to your browser’s downloads.';
        } catch (error) {
          status.textContent = 'Download failed · ' + error.message;
        } finally {
          button.disabled = false;
        }
      }),
      action('Download map PNG', async () => {
        if (!isCurrent()) return;
        try {
          const map = await exactMap();
          if (isCurrent()) {
            const { scope } = snapshot;
            const selection = scope.ids.join('-') + (scope.ids.length > 1 ? '-step-' + scope.step : '');
            const filename = 'proposal-' + selection + '-' + (scope.pool ? 'boundary' : 'subnet') + '-registry-' + scope.registry + '.png';
            saveFile(filename, map, 'image/png');
          }
        } catch (error) { status.textContent = error.message; }
      }),
      action('Technical evidence', async () => {
        if (!isCurrent()) return;
        try {
          const record = await ensureCapture();
          if (!isCurrent()) return;
          const basis = record ? 'Review case SHA-256: `' + record.id + '`\n\n' : '';
          saveFile('proposal-' + snapshot.scope.ids.join('-') + '-evidence.md', basis + technicalReport(), 'text/markdown');
        } catch (error) { status.textContent = error.message; }
      }), el('span', 'Attach map.png when posting.')), status,
    styled('div', 'markdown-fields', el('label', 'Reviewer vote', vote), el('label', 'Reviewer summary', summary),
      el('label', 'Reviewer attribution', attribution)), suggested,
    preview, source);
}
