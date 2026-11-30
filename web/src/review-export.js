import MarkdownIt from 'markdown-it';
import { replayLabel, roles } from './detail-model.js';
import { drawMap, fitLocations, mapCoverage, mapProjection, mapScene, siteLabel } from './review-map.js';
import { reportScope, reviewMarkdown, technicalMarkdown } from './review-markdown.js';
import { action, el, number, saveFile, styled } from './view.js';

const publicationPreview = new MarkdownIt({ html: true });
const inlineTags = new Set(['<ins>', '</ins>', '<del>', '</del>']);
publicationPreview.renderer.rules.html_inline = (tokens, i) => inlineTags.has(tokens[i].content) ? tokens[i].content : '';
publicationPreview.renderer.rules.html_block = (tokens, i) => {
  const content = tokens[i].content.trim();
  if (content === '</details>') return content;
  const otherNodes = /^<details>\s*<summary>Other Nodes \(([0-9]+)\)<\/summary>$/.exec(content);
  return otherNodes ? '<details><summary>Other Nodes (' + otherNodes[1] + ')</summary>' : '';
};
publicationPreview.renderer.rules.image = (tokens, i) => tokens[i].attrGet('src') === 'map.png' ? '<span data-report-map></span>' : '';

function reportMap(snapshot) {
  const view = { width: 1600, height: 790 };
  const projection = mapProjection(view, fitLocations(snapshot.geography.locations, view));
  const scene = mapScene(snapshot.geography, projection.project, view);
  const lines = [
    'Proposal review · ' + snapshot.scope.ids.map(id => '#' + id).join(' + '),
    reportScope(snapshot),
    'Registry ' + number(snapshot.version) + ' · ' + (snapshot.scope.pool ? 'API Boundary pool' : 'Subnet ' + snapshot.scope.subnet),
    snapshot.replay && replayLabel(snapshot.replay),
    snapshot.membership + ' · ' + mapCoverage(snapshot.geography),
    'Calculation input SHA-256 ' + snapshot.scope.inputHash,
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
  Object.values(roles).forEach(({ label, color }, index) => {
    const x = 24 + index * 118;
    ctx.beginPath();
    ctx.arc(x, header - 20, 6, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = '#132637';
    ctx.fillText(label, x + 12, header - 15);
  });
  ctx.fillText('Dotted halo: co-located nodes · Cartographic boundaries · Natural Earth', 392, header - 15);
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

export function markdownEditor(snapshot, draft, isCurrent, draftChanged,
  { publication = reviewMarkdown, technical = technicalMarkdown } = {}) {
  const image = reportMap(snapshot);
  const png = new Promise(resolve => image.toBlob(resolve, 'image/png'));
  const vote = Object.assign(el('input'), { value: draft.vote ?? '' });
  const summary = Object.assign(el('textarea'), { rows: 3, value: draft.summary ?? '' });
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
    raw.value = publication(snapshot, draft);
    preview.innerHTML = publicationPreview.render(raw.value);
    preview.querySelector('[data-report-map]')?.replaceWith(image);
  }
  for (const input of [vote, summary, attribution]) input.addEventListener('input', update);
  update();
  return styled('section', 'detail-section',
    styled('div', 'actions',
      action('Copy Markdown', async event => {
        if (!isCurrent()) return;
        const copyButton = event.currentTarget;
        try {
          await navigator.clipboard.writeText(raw.value);
          status.textContent = 'Review Markdown copied.';
        } catch {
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
      action('Download review', async event => {
        const button = event.currentTarget;
        button.disabled = true;
        status.textContent = 'Preparing review package…';
        try {
          const markdown = raw.value;
          const map = await png;
          if (!isCurrent()) return;
          if (!map) throw new Error('Could not generate the map image.');
          const bytes = new Uint8Array(await map.arrayBuffer());
          if (!isCurrent()) return;
          const content = reviewZip([['review.md', new TextEncoder().encode(markdown)], ['map.png', bytes]]);
          saveFile('proposal-' + snapshot.scope.ids.join('-') + (snapshot.scope.ids.length > 1 ? '-after-' + snapshot.scope.step : '') + '-review.zip', content, 'application/zip');
          status.textContent = 'Review package sent to your browser’s downloads.';
        } catch (error) {
          status.textContent = 'Download failed · ' + error.message;
        } finally {
          button.disabled = false;
        }
      }),
      action('Download technical evidence', () => {
        if (!isCurrent()) return;
        saveFile('proposal-' + snapshot.scope.ids.join('-') + '-evidence.md', technical(snapshot, draft), 'text/markdown');
      }), el('span', 'Attach map.png when posting.')), status,
    styled('div', 'markdown-fields', el('label', 'Reviewer vote', vote), el('label', 'Reviewer summary', summary),
      el('label', 'Reviewer attribution', attribution)),
    preview, source);
}
