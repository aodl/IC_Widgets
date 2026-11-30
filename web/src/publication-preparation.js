import { action, el, saveFile, styled } from './view.js';
import { readCases, writeCaseRows } from './review-case-store.js';

const encoder = new TextEncoder();
const fields = [
  ['heading', 'Reviewer heading'], ['attribution', 'Reviewer attribution'], ['neuronLinks', 'Neuron links (one URL per line)'],
  ['vote', 'Suggested vote, applied only when requested'], ['summary', 'TLDR starting text'], ['mapPlaceholder', 'X map-link placeholder'], ['footer', 'Footer'],
];
const maxBytes = 96 * 1024;
const id = /^[1-9][0-9]{0,19}$/;
const hash = /^[a-f0-9]{64}$/;

export function normalizedTemplate(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid publication template.');
  const out = Object.fromEntries(fields.map(([key]) => {
    const text = value[key] ?? '';
    if (typeof text !== 'string' || text.length > 2_000) throw new Error('Invalid or oversized template field.');
    return [key, text];
  }));
  for (const link of out.neuronLinks.split(/\s+/).filter(Boolean)) {
    if (!/^https:\/\/dashboard\.internetcomputer\.org\/neuron\/[0-9]+\/?$/.test(link)) {
      throw new Error('Neuron links must be HTTPS Dashboard neuron URLs.');
    }
  }
  return out;
}

const validLink = (text, domain, path) => {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && domain.includes(url.hostname) && !url.port && !url.username && !url.password
      && path.test(url.pathname);
  } catch { return false; }
};

export function verifyLedger(value) {
  if (!Array.isArray(value) || value.length > 100) throw new Error('The ledger must be an array of up to 100 entries.');
  return value.map(row => {
    if (!row || typeof row.proposal !== 'string' || !id.test(row.proposal)
        || !([row.subnet, row.pool].filter(Boolean).length === 1)
        || (row.subnet && !/^[a-z2-7-]{13,63}$/.test(row.subnet)) || (row.pool && row.pool !== 'api-boundary')
        || !hash.test(row.caseSha256) || !hash.test(row.mapSha256)
        || (row.topicId && !id.test(row.topicId)) || (row.replyId && !id.test(row.replyId))
        || (row.xPostId && !id.test(row.xPostId))
        || (row.forumTopic && !validLink(row.forumTopic, ['forum.dfinity.org'], /^\/t\//))
        || (row.forumReply && !validLink(row.forumReply, ['forum.dfinity.org'], /^\/t\//))
        || (row.xPost && !validLink(row.xPost, ['x.com', 'twitter.com'], /\/status\/\d+/))
        || (row.xPhoto && !validLink(row.xPhoto, ['x.com', 'twitter.com'], /\/status\/\d+\/photo\/\d+$/))
        || !['confirmed', 'missing', 'unknown'].includes(row.backlink ?? 'unknown')) {
      throw new Error('Invalid publication ledger entry for proposal ' + String(row?.proposal ?? '').slice(0, 20) + '.');
    }
    return {
      proposal: row.proposal, subnet: row.subnet, pool: row.pool, caseSha256: row.caseSha256, mapSha256: row.mapSha256,
      topicId: row.topicId, forumTopic: row.forumTopic, replyId: row.replyId, forumReply: row.forumReply,
      xPostId: row.xPostId, xPost: row.xPost, xPhoto: row.xPhoto, backlink: row.backlink ?? 'unknown',
      provenance: row.provenance === 'user-confirmed' ? 'user-confirmed' : 'user-entered',
    };
  });
}

export function publicationFlags(rows) {
  return rows.flatMap((row, index) => [
    rows.some((other, i) => i !== index && other.proposal === row.proposal) && 'Duplicate proposal #' + row.proposal,
    row.xPhoto && rows.some(other => other.xPhoto === row.xPhoto && other.caseSha256 !== row.caseSha256)
      && 'Verify shared X photo for proposal #' + row.proposal,
    row.forumReply && row.backlink !== 'confirmed' && 'Backlink unconfirmed for proposal #' + row.proposal,
  ].filter(Boolean));
}

export function templatePanel() {
  const template = el('textarea'); template.rows = 8;
  template.spellcheck = false;
  const ledger = el('textarea'); ledger.rows = 9; ledger.spellcheck = false;
  const status = el('p'); status.setAttribute('role', 'status');
  const file = Object.assign(el('input'), { type: 'file', accept: '.json,application/json' });
  const flags = el('ul');
  const panel = el('details', el('summary', 'Publication template and ledger'),
    el('p', 'Your template starts without a vote. The ledger records links you enter or confirm. No forum or X requests are made.'),
    el('label', 'Template JSON', template), el('label', 'Publication ledger JSON', ledger),
    el('label', 'Import publication preparation', file), flags, status);
  const respond = async run => {
    try { await run(); } catch (error) { status.textContent = error.message; }
  };
  file.addEventListener('change', () => void respond(async () => {
    const imported = file.files[0];
    file.value = '';
    if (!imported) return;
    if (imported.size > maxBytes) throw new Error('Publication data exceeds the local limit.');
    const input = JSON.parse(await imported.text());
    if (input?.schema !== 'ic-widgets-publication/1') throw new Error('Unsupported publication preparation format.');
    template.value = JSON.stringify(normalizedTemplate(input.template), null, 2);
    ledger.value = JSON.stringify(verifyLedger(input.ledger), null, 2);
    status.textContent = 'Imported. Review the fields and save to retain them on this browser.';
  }));
  panel.append(styled('div', 'actions', action('Save publication preparation', () => void respond(async () => {
    if (template.value.length + ledger.value.length > maxBytes) throw new Error('Publication data exceeds the local limit.');
    const value = { template: normalizedTemplate(JSON.parse(template.value)), ledger: verifyLedger(JSON.parse(ledger.value)) };
    const bytes = encoder.encode(JSON.stringify(value)).length;
    await writeCaseRows({ key: 'publication', value, bytes });
    flags.replaceChildren(...publicationFlags(value.ledger).map(text => el('li', text)));
    status.textContent = 'Publication preparation saved locally.';
  })), action('Export publication preparation', () => void respond(async () => {
    const saved = (await readCases()).find(row => row.key === 'publication')?.value;
    if (saved) saveFile('publication-preparation.json', JSON.stringify({ schema: 'ic-widgets-publication/1', ...saved }, null, 2), 'application/json');
  })), action('Download confirmed round-up', () => void respond(async () => {
    const rows = (await readCases()).find(row => row.key === 'publication')?.value.ledger ?? [];
    const flagged = publicationFlags(rows);
    const complete = rows.filter(row => row.provenance === 'user-confirmed' && row.forumReply && row.backlink === 'confirmed'
      && !flagged.some(flag => flag.endsWith('#' + row.proposal)));
    const body = ['| Proposal | Forum reply | X post | Map SHA-256 |', '| --- | --- | --- | --- |',
      ...complete.map(row => '| #' + row.proposal + ' | ' + row.forumReply + ' | ' + (row.xPost ?? '') + ' | ' + row.mapSha256 + ' |')].join('\n') + '\n';
    saveFile('publication-round-up.md', body, 'text/markdown');
  }))));
  panel.addEventListener('toggle', () => {
    if (!panel.open) return;
    void respond(async () => {
      const current = (await readCases()).find(row => row.key === 'publication')?.value;
      template.value = JSON.stringify(current?.template ?? normalizedTemplate({}), null, 2);
      ledger.value = JSON.stringify(current?.ledger ?? [], null, 2);
      flags.replaceChildren(...publicationFlags(current?.ledger ?? []).map(text => el('li', text)));
    });
  });
  return panel;
}
