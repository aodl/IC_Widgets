import { action, el, saveFile, styled } from './view.js';
import { subnetInput } from './view-inputs.js';
import { readCases, writeCaseRows } from './review-case-store.js';

const encoder = new TextEncoder();
const fields = [
  ['heading', 'Review heading'], ['attribution', 'Reviewer attribution'],
  ['neuronLinks', 'Labelled neuron links, one Label | URL per line'],
  ['vote', 'Suggested vote, applied only when requested'], ['summary', 'TLDR starting text'],
  ['mapPlaceholder', 'Forum map link or placeholder'], ['footer', 'Footer Markdown'],
];
const maxBytes = 96 * 1024;
const id = /^[1-9][0-9]{0,19}$/;
const hash = /^[a-f0-9]{64}$/;
const ordinary = text => String(text ?? '').replace(/[–—]/g, '-');
const neuron = /^https:\/\/dashboard\.internetcomputer\.org\/neuron\/[0-9]+\/?$/;

function neuronLinks(text) {
  return text.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const index = line.lastIndexOf('|');
    const label = index < 0 ? 'Neuron' : line.slice(0, index).trim();
    const url = (index < 0 ? line : line.slice(index + 1)).trim();
    if (!label || !neuron.test(url)) throw new Error('Use Label | HTTPS Dashboard neuron URL for each attribution link.');
    return { label, url };
  });
}

export function normalizedTemplate(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid publication template.');
  const out = Object.fromEntries(fields.map(([key]) => {
    const text = value[key] ?? '';
    if (typeof text !== 'string' || text.length > (key === 'footer' ? 12_000 : 2_000)) throw new Error('Invalid or oversized template field.');
    return [key, text];
  }));
  neuronLinks(out.neuronLinks);
  return out;
}

export function publicationOptions(draft, template) {
  const saved = normalizedTemplate(template ?? {});
  const attributionMode = draft.attributionMode ?? (draft.attribution?.trim() ? 'custom' : 'default');
  const footerMode = draft.footerMode ?? (draft.footer === undefined ? 'default' : draft.footer ? 'custom' : 'omit');
  const attribution = attributionMode === 'omit' ? '' : attributionMode === 'custom' ? draft.attribution ?? '' : saved.attribution;
  // Before explicit modes, custom text could still inherit the saved links.
  const neuronLinks = attributionMode === 'omit' ? '' : draft.attributionMode === 'custom' ? draft.attributionLinks ?? '' : saved.neuronLinks;
  const footer = footerMode === 'omit' ? '' : footerMode === 'custom' ? draft.footer ?? '' : saved.footer;
  return { attributionMode, footerMode, template: normalizedTemplate({ ...saved, attribution, neuronLinks, footer }) };
}

export function publicationChoices(draft, changed) {
  function inputFor(key, label) {
    const input = key === 'attribution' ? el('input') : Object.assign(el('textarea'), { rows: 3 });
    input.value = draft[key] ?? '';
    input.maxLength = key === 'footer' ? 12000 : 2000;
    input.addEventListener('input', () => {
      draft[key] = input.value;
      changed();
    });
    return el('label', label, input);
  }
  function optionalBlock(key, label, ...fields) {
    const mode = el('select', [['default', 'Use saved default'], ['custom', 'Customize'], ['omit', 'Omit']]
      .map(([value, name]) => Object.assign(el('option', name), { value })));
    const effective = styled('pre', 'publication-default');
    const custom = el('div', fields);
    const block = el('fieldset', el('legend', label), el('label', label + ' setting', mode), effective, custom);
    mode.addEventListener('change', () => {
      draft[key + 'Mode'] = mode.value;
      changed();
    });
    return { block, mode, effective, custom };
  }
  const attribution = optionalBlock('attribution', 'Attribution', inputFor('attribution', 'Reviewer attribution'),
    inputFor('attributionLinks', 'Attribution links (Label | Dashboard neuron URL)'));
  const footer = optionalBlock('footer', 'Footer', inputFor('footer', 'Footer Markdown'));
  return { fields: [attribution.block, footer.block], show(options) {
    attribution.mode.value = options.attributionMode;
    footer.mode.value = options.footerMode;
    for (const [block, value] of [[attribution, [options.template.attribution, options.template.neuronLinks].filter(Boolean).join('\n')],
      [footer, options.template.footer]]) {
      block.custom.hidden = block.mode.value !== 'custom';
      block.effective.textContent = block.mode.value === 'omit' ? 'Omitted from the review.'
        : (block.mode.value === 'default' ? 'Saved default' : 'Current custom value') + (value ? '\n' + value : ' · empty');
    }
  } };
}

export function publicationReview(renderer, snapshot, draft = {}, template) {
  const heading = ordinary(template?.heading?.trim()).replace(/^#+\s+/, '');
  const links = neuronLinks(template?.neuronLinks ?? '').map(link => ({ ...link, label: ordinary(link.label) }));
  const footer = (template?.footer ?? '').split('\n').map(line => line.startsWith('>') ? line : line
    .split(/(https?:\/\/[^\s>\])]+)/).map(part => /^https?:\/\//.test(part) ? part : ordinary(part)).join('')).join('\n').trim();
  return renderer(snapshot, {
    vote: ordinary(draft.vote), summary: ordinary(draft.summary), attribution: ordinary(draft.attribution),
  }, { heading, links, attribution: ordinary(template?.attribution).trim(), footer });
}

function urlParts(text, hosts, pattern) {
  if (!text) return undefined;
  let url;
  try { url = new URL(text); } catch { throw new Error('Invalid publication URL.'); }
  const match = url.pathname.match(pattern);
  if (url.protocol !== 'https:' || !hosts.includes(url.hostname) || url.port || url.username || url.password || !match) {
    throw new Error('Invalid publication URL or URL path.');
  }
  return match;
}

export const publicationSettingsChanged = 'ic-widgets-publication-settings-changed';

const forum = text => urlParts(text, ['forum.dfinity.org'], /^\/t\/(?:[^/]+\/)?([1-9]\d*)(?:\/([1-9]\d*))?\/?$/);
const xPost = text => urlParts(text, ['x.com', 'twitter.com'], /^\/(?:[^/]+|i\/web)\/status\/([1-9]\d*)(?:\/photo\/([1-9]\d*))?\/?$/);
const canonicalSubnet = value => {
  try { return typeof value === 'string' && subnetInput(value).value === value; }
  catch { return false; }
};

export function splitMapLink(value) {
  if (!value) return '';
  xPost(value);
  return new URL(value).href;
}

export async function recordSplitPublication(data, reply, links, manifest) {
  const rows = await readCases();
  const current = rows.find(row => row.key === 'publication')?.value ?? {};
  const splitMaps = Object.fromEntries(Object.keys(manifest.results).map(key => [
    key, { url: splitMapLink(links[key]), sha256: manifest.files[manifest.results[key].map] },
  ]));
  const [record] = verifyLedger([{
    proposal: data.id, subnet: data.source, caseSha256: data.caseSha256, forumReply: reply, splitMaps,
    provenance: 'user-entered',
  }]);
  const ledger = verifyLedger([...(current.ledger ?? []).filter(entry =>
    entry.proposal !== data.id || entry.caseSha256 !== data.caseSha256), record]);
  const value = { ...current, ledger };
  await writeCaseRows({ key: 'publication', value, bytes: encoder.encode(JSON.stringify(value)).length });
}

export function verifyLedger(value) {
  if (!Array.isArray(value) || value.length > 100) throw new Error('The ledger must be an array of up to 100 entries.');
  return value.map(row => {
    const topic = forum(row?.forumTopic), reply = forum(row?.forumReply), post = xPost(row?.xPost), photo = xPost(row?.xPhoto);
    const consistent = values => new Set(values.filter(Boolean)).size <= 1;
    if (!row || typeof row.proposal !== 'string' || !id.test(row.proposal)
        || (row.pool ? row.pool !== 'api-boundary' || !!row.subnet : !canonicalSubnet(row.subnet))
        || (row.caseSha256 && !hash.test(row.caseSha256)) || (row.mapSha256 && !hash.test(row.mapSha256))
        || (!row.caseSha256 && !reply) || (row.mapSha256 && !row.caseSha256)
        || [row.topicId, row.replyId, row.xPostId].some(value => value && !id.test(value))
        || (topic && topic[2]) || (reply && !reply[2]) || (photo && !photo[2])
        || !consistent([row.topicId, topic?.[1], reply?.[1]]) || !consistent([row.replyId, reply?.[2]])
        || !consistent([row.xPostId, post?.[1], photo?.[1]])
        || !['confirmed', 'missing', 'unknown'].includes(row.backlink ?? 'unknown')) {
      throw new Error('Invalid or mismatched publication fields for proposal ' + String(row?.proposal ?? '').slice(0, 20) + '.');
    }
    let splitMaps;
    if (row.splitMaps !== undefined) {
      if (!row.caseSha256 || !reply || row.mapSha256 || row.xPost || row.xPhoto
          || Object.keys(row.splitMaps ?? {}).length !== 2) throw new Error('A split publication needs a forum reply and two exact map associations.');
      splitMaps = Object.fromEntries(['remaining', 'destination'].map(key => {
        const map = row.splitMaps[key];
        if (!map || !hash.test(map.sha256) || !map.url) throw new Error('Both split map URLs and digests are required.');
        return [key, { url: splitMapLink(map.url), sha256: map.sha256 }];
      }));
    }
    return {
      ...(splitMaps && { splitMaps }),
      proposal: row.proposal, subnet: row.subnet || undefined, pool: row.pool || undefined,
      caseSha256: row.caseSha256 || undefined, mapSha256: row.mapSha256 || undefined,
      topicId: row.topicId || topic?.[1] || reply?.[1], forumTopic: row.forumTopic,
      replyId: row.replyId || reply?.[2], forumReply: row.forumReply,
      xPostId: row.xPostId || post?.[1] || photo?.[1], xPost: row.xPost, xPhoto: row.xPhoto,
      backlink: row.backlink ?? 'unknown',
      provenance: ['user-confirmed', 'imported'].includes(row.provenance) ? row.provenance : 'user-entered',
    };
  });
}

export function publicationFlags(rows) {
  const imageIdentity = value => value ? xPost(value)?.slice(1).join('/') : undefined;
  return rows.flatMap((row, index) => [
    rows.some((other, i) => i !== index && other.proposal === row.proposal) && 'Duplicate proposal #' + row.proposal,
    row.xPhoto && rows.some(other => imageIdentity(other.xPhoto) === imageIdentity(row.xPhoto)
      && (other.proposal !== row.proposal || other.caseSha256 !== row.caseSha256)) && 'Verify shared X photo for proposal #' + row.proposal,
    row.forumReply && row.backlink !== 'confirmed' && 'Backlink unconfirmed for proposal #' + row.proposal,
    row.forumReply && !row.splitMaps && (!row.mapSha256 || !row.xPhoto) && 'Map association incomplete for proposal #' + row.proposal,
  ].filter(Boolean));
}

export function templatePanel() {
  const inputs = Object.fromEntries(fields.map(([key]) => [key, key === 'footer' || key === 'neuronLinks'
    ? Object.assign(el('textarea'), { rows: key === 'footer' ? 5 : 2 }) : el('input')]));
  const ledger = el('textarea'); ledger.rows = 6;
  const status = el('p'); status.setAttribute('role', 'status');
  const file = Object.assign(el('input'), { type: 'file', accept: '.json,application/json' });
  const flags = el('ul');
  const panel = el('details', el('summary', 'Publication template and ledger'),
    el('p', 'Vote and TLDR are reviewer choices. Publication links are entered or confirmed locally.'),
    fields.map(([key, label]) => el('label', label, inputs[key])),
    el('details', el('summary', 'Portable publication ledger'), el('label', 'Publication ledger JSON', ledger)),
    el('label', 'Import publication preparation', file), flags, status);
  const respond = async run => {
    try { await run(); } catch (error) { status.textContent = error.message; }
  };
  let topics = {}, populated = false;
  const edited = new Set();
  for (const [key, input] of Object.entries(inputs)) input.addEventListener('input', () => edited.add(key));
  ledger.addEventListener('input', () => edited.add('ledger'));
  function show(value, preserveEdits = false) {
    const template = normalizedTemplate(value?.template ?? {});
    for (const [key] of fields) if (!preserveEdits || !edited.has(key)) inputs[key].value = template[key];
    if (!preserveEdits || !edited.has('ledger')) ledger.value = JSON.stringify(value?.ledger ?? [], null, 2);
    topics = value?.topics ?? {};
    flags.replaceChildren(...publicationFlags(value?.ledger ?? []).map(text => el('li', text)));
    populated = true;
  }
  file.addEventListener('change', () => void respond(async () => {
    const imported = file.files[0]; file.value = '';
    if (!imported) return;
    if (imported.size > maxBytes) throw new Error('Publication data exceeds the local limit.');
    const input = JSON.parse(await imported.text());
    if (input?.schema !== 'ic-widgets-publication/1') throw new Error('Unsupported publication preparation format.');
    for (const [principal, topic] of Object.entries(input.topics ?? {})) {
      if (!canonicalSubnet(principal) || !forum(topic) || forum(topic)[2]) throw new Error('Invalid saved subnet forum topic.');
    }
    show({ ...input, ledger: verifyLedger(input.ledger).map(row => ({ ...row, provenance: 'imported' })) });
    status.textContent = 'Imported. Review the fields and save to retain them on this browser.';
  }));
  function editor(record, selectedPackage) {
    const scope = record.data.report.scope;
    const proposal = el('select', scope.ids.map(id => Object.assign(el('option', '#' + id), { value: id })));
    const entry = Object.fromEntries(['forumTopic', 'forumReply', 'xPost', 'xPhoto'].map(key => [key, el('input')]));
    const confirmed = Object.assign(el('input'), { type: 'checkbox' });
    const backlink = el('select', ['unknown', 'missing', 'confirmed'].map(value => Object.assign(el('option', value), { value })));
    const notice = el('p');
    void readCases().then(rows => {
      entry.forumTopic.value = rows.find(row => row.key === 'publication')?.value.topics?.[scope.subnet] ?? '';
    }).catch(error => { notice.textContent = error.message; });
    return el('details', el('summary', 'Record publication for this case'), el('label', 'Proposal', proposal),
      Object.entries({ forumTopic: 'Forum topic URL', forumReply: 'Forum reply URL', xPost: 'X post URL', xPhoto: 'X photo URL' })
        .map(([key, label]) => el('label', label, entry[key])),
      el('label', 'Backlink', backlink), el('label', confirmed, ' I confirmed the entered links'),
      action('Save publication record', async () => {
        try {
          const current = (await readCases()).find(row => row.key === 'publication')?.value ?? {};
          const prepared = await selectedPackage();
          const mapSha256 = prepared && JSON.parse(prepared.manifest).files['map.png'];
          const existing = current.ledger ?? [];
          const row = verifyLedger([{
            proposal: proposal.value, subnet: scope.subnet, pool: scope.pool, caseSha256: record.id, mapSha256,
            ...Object.fromEntries(Object.entries(entry).map(([key, field]) => [key, field.value.trim()])),
            backlink: backlink.value, provenance: confirmed.checked ? 'user-confirmed' : 'user-entered',
          }])[0];
          const mapping = { ...current.topics };
          if (scope.subnet && row.forumTopic) mapping[scope.subnet] = row.forumTopic;
          const same = previous => previous.proposal === row.proposal && previous.caseSha256 === row.caseSha256;
          const value = { template: current.template, ledger: [...existing.filter(previous => !same(previous)), row], topics: mapping };
          await persist(value);
          if (panel.open) show(value); else populated = false;
          notice.textContent = mapSha256 && row.xPhoto ? 'Publication record saved.' : 'Publication record saved with incomplete map association.';
        } catch (error) { notice.textContent = error.message; }
      }), notice);
  }
  async function persist(value) {
    const bytes = encoder.encode(JSON.stringify(value)).length;
    if (bytes > maxBytes || value.ledger.length > 100) throw new Error('Publication data exceeds the local limit.');
    await writeCaseRows({ key: 'publication', value, bytes });
    document.dispatchEvent(new CustomEvent(publicationSettingsChanged, { detail: value.template }));
  }
  panel.append(styled('div', 'actions', action('Save publication preparation', () => void respond(async () => {
    if (ledger.value.length > maxBytes) throw new Error('Publication data exceeds the local limit.');
    const value = { template: normalizedTemplate(Object.fromEntries(Object.entries(inputs).map(([key, field]) => [key, field.value]))),
      ledger: verifyLedger(JSON.parse(ledger.value || '[]')), topics };
    await persist(value); show(value);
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
    if (panel.open && !populated) void respond(async () => {
      const saved = (await readCases()).find(row => row.key === 'publication')?.value;
      if (!populated) show(saved, true);
    });
  });
  return { panel, editor };
}
