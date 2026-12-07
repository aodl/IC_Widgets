import { IDL } from '@icp-sdk/core/candid';
import { liveError, result } from './client.js';
import { dashboardUrl } from './dashboard.js';
import { publicationReview } from './publication-preparation.js';
import { sha256 } from './review-case.js';
import { reviewZip } from './review-export.js';
import { escape, markdownTable } from './review-markdown.js';
import { idlFactory } from './reviewer.did.js';
import { branch, hex, option, principal } from './view.js';

export const schema = 'ic-widgets-administration-case/1';
const encoder = new TextEncoder();
const limit = 2 * 1024 * 1024;
const types = method => idlFactory({ IDL }).fieldsAsObject()[method].retTypes;
const captureMethod = 'observe_administration';
const relationshipMethod = 'check_administration_relationships';
const fromHex = value => {
  if (typeof value !== 'string' || !value.length || value.length > 2 * limit || value.length % 2 || /[^0-9a-f]/.test(value)) {
    throw new Error('Invalid retained Candid evidence.');
  }
  return Uint8Array.from(value.match(/../g), byte => parseInt(byte, 16));
};

function readOutcome(reply) {
  const response = result(reply);
  if ('Err' in response.outcome) throw new Error(liveError(response.outcome.Err));
  return [response, response.outcome.Ok];
}

const identity = value => 'AddOrRemoveNodeProvider' in value
  ? 'AddOrRemoveNodeProvider/v1/' + hex(value.AddOrRemoveNodeProvider)
  : 'ExecuteNnsFunction/' + value.ExecuteNnsFunction.function + '/' + hex(value.ExecuteNnsFunction.payload_hash);
const selection = value => [String(value.proposal), value.predecessor.map(principal), value.operators.map(principal), value.nodes.map(principal)];

async function verifyEvidence(response, evidence) {
  if (!evidence) return;
  const receipt = response.receipts.find(row => row.id === evidence.receipt);
  if (!receipt || !receipt.reply_hash.length || evidence.bytes.length !== Number(receipt.reply_bytes)
      || await sha256(Uint8Array.from(evidence.bytes)) !== hex(option(receipt.reply_hash))) {
    throw new Error('A retained source reply does not match its receipt.');
  }
}

export async function retainAdministration(reply, fixture) {
  readOutcome(reply);
  const wire = new Uint8Array(IDL.encode(types(captureMethod), [reply]));
  if (wire.length > limit) throw new Error('The observation exceeds the portable case limit.');
  const body = JSON.stringify({ schema, fixture, observation: hex(wire) });
  return openAdministration({ body, caseSha256: await sha256(encoder.encode(body)) });
}

export async function openAdministration(record) {
  if (typeof record?.body !== 'string' || record.body.length > 2 * limit + 256
      || await sha256(encoder.encode(record.body)) !== record.caseSha256) {
    throw new Error('The retained administration case digest does not match.');
  }
  const body = JSON.parse(record.body);
  if (body.schema !== schema || typeof body.fixture !== 'boolean') throw new Error('Unsupported administration case.');
  const [reply] = IDL.decode(types(captureMethod), fromHex(body.observation));
  const [response, row] = readOutcome(reply);
  const actionIdentity = identity(row.initial.identity);
  const last = option(row.final_proposal);
  const pin = option(response.registry_version);
  if (row.accepted && (!pin || !last || identity(last.identity) !== actionIdentity || row.initial.status !== last.status
      || ![1, 3].includes(last.status) || last.executed || last.failed || !row.initial_providers.length || !row.final_providers.length)) {
    throw new Error('The accepted observation is missing its unchanged before-state bracket.');
  }
  const wires = [row.initial.source, last?.source, option(row.initial_providers)?.source, option(row.final_providers)?.source,
    ...[...row.original_operators, ...row.final_operators].map(([, item]) => item.source.length
      ? { receipt: item.receipt, bytes: option(item.source) } : undefined)];
  await Promise.all(wires.map(wire => verifyEvidence(response, wire)));
  return { record, row, id: String(row.selection.proposal), pin: pin ? String(pin) : undefined, actionIdentity,
    fixture: body.fixture, sourceTime: response.receipts.find(receipt => receipt.id === row.initial.source.receipt)?.observed_at,
    providerTimes: [option(row.initial_providers), option(row.final_providers)].map(item =>
      response.receipts.find(receipt => receipt.id === item?.source.receipt)?.observed_at).filter(Boolean) };
}

export async function openAdministrationRelationships(data, wire) {
  const [reply] = IDL.decode(types(relationshipMethod), fromHex(wire));
  const [response, row] = readOutcome(reply);
  if (String(row.binding.registry) !== data.pin || String(option(response.registry_version)) !== data.pin
      || identity(row.binding.identity) !== data.actionIdentity || identity(row.lifecycle.identity) !== data.actionIdentity
      || JSON.stringify(selection(row.binding.selection)) !== JSON.stringify(selection(data.row.selection))) {
    throw new Error('These relationship findings belong to a different case, action or Registry pin.');
  }
  await verifyEvidence(response, row.lifecycle.source);
  return { ...row, wire, observedAt: response.usage.finished_at };
}

export async function retainAdministrationRelationships(data, reply) {
  readOutcome(reply);
  return openAdministrationRelationships(data, hex(IDL.encode(types(relationshipMethod), [reply])));
}

export const date = nanos => new Date(Number(nanos / 1000000n)).toISOString().replace('T', ' ').replace('Z', ' UTC');
export const lifecycleText = status => ({ 1: 'Open', 2: 'Rejected', 3: 'Adopted, pending execution',
  4: 'Executed', 5: 'Failed' })[status] ?? 'Unknown lifecycle';

function reward(value) {
  if (!value) return 'Unavailable';
  const account = option(value.account);
  if (!account) return 'Invalid account encoding';
  const encoding = branch(value.encoding);
  return hex(account) + (encoding === 'Default' ? ' (default account)' : encoding === 'HistoricalHash' ? ' (historical hash)' : '');
}

const valueText = (record, field) => {
  const value = record[field];
  if (field === 'ipv6') return option(value) ?? 'Absent';
  if (field.includes('rewardable_nodes')) return value.map(([name, count]) => name + ' × ' + count).join(', ') || 'Empty';
  return value.toText?.() ?? String(value);
};

export function administrationSummary(data) {
  const { row } = data;
  const kind = branch(row.initial.action);
  const action = row.initial.action[kind];
  const operators = row.original_operators.map(([id, item]) => ({ id: principal(id),
    provider: 'Registered' in item.state ? principal(item.state.Registered.provider) : undefined,
    state: branch(item.state) }));
  const notes = [...row.issues];
  const fields = [];
  let direct;
  if (kind === 'UpdateOperator') {
    const operator = principal(option(action.node_operator_id));
    const before = row.original_operators.find(([id]) => principal(id) === operator)?.[1]?.state.Registered;
    const after = option(row.effective_operator);
    if (before && after && row.accepted) {
      for (const [label, field] of [['Provider', 'provider'], ['Data centre', 'dc_id'], ['Legacy node allowance', 'node_allowance'],
        ['Rewardable nodes', 'rewardable_nodes'], ['Maximum rewardable nodes', 'max_rewardable_nodes'], ['IPv6', 'ipv6']]) {
        fields.push([label, valueText(before, field), valueText(after, field)]);
      }
    }
    direct = 'The instruction updates existing operator ' + operator + '.';
    if (fields.filter(([, a, b]) => a !== b).map(([label]) => label).join() === 'Provider') {
      direct += ' The provider reference is the only change among the fields interpreted here.';
    }
    notes.push('The comparison covers the fields of the audited Registry mutation. Other schema fields and Registry execution invariants were not evaluated.');
    notes.push('Allowance and reward settings are configuration. Registered node counts come from Registry node records.');
    const proposed = option(action.node_provider_id);
    const register = option(option(row.initial_providers)?.providers ?? []);
    if (proposed && register?.some(([id, state]) => principal(id) === principal(proposed) && 'Absent' in state)) {
      notes.push('The proposed provider principal was absent from the observed Governance register.');
    }
  } else {
    const provider = principal(action.provider);
    const add = kind === 'AddProvider';
    direct = (add ? 'This proposal registers provider ' : 'This proposal removes provider ') + provider + ' in Governance. '
      + (add ? 'Registration leaves the operator records and node assignments as they are.' : 'Operator records, registered nodes and their roles remain separate from provider removal.');
    if (row.initial_providers.length && option(row.initial_providers).providers.length) {
      const prior = option(row.before_reward);
      const proposed = option(row.proposed_reward);
      fields.push(['Provider registration', prior ? 'Registered' : 'Absent', add ? 'Registered' : 'Absent']);
      fields.push(['Reward destination', prior ? reward(prior) : 'Absent', add ? reward(proposed) : 'Absent']);
      if (add) notes.push(action.reward_account.length ? 'The instruction explicitly supplies the reward account.' : 'The reward-account field is omitted, so the principal’s default account applies.');
    }
    if (!add && action.ignored_reward_account.length) notes.push('Governance ignores the reward-account field on a provider removal.');
    if (row.selection.predecessor.length) {
      const prior = option(row.predecessor_reward);
      const proposed = option(row.proposed_reward);
      notes.push('Reviewer-supplied predecessor ' + principal(option(row.selection.predecessor))
        + (prior ? ' had reward destination ' + reward(prior) : ' has no confirmed reward destination in this observation') + '.');
      if (option(prior?.account ?? []) && option(proposed?.account ?? [])) {
        notes.push(hex(option(prior.account)) === hex(option(proposed.account))
          ? 'The normalized reward accounts match. Principal control and legal continuity remain unverified.'
          : 'The normalized reward accounts differ.');
      }
    }
  }
  notes.push('Operator and node checks cover only the selected records. Other dependencies have not been ruled out.');
  return { direct, fields, operators, notes };
}

export function relatedSummary(related) {
  if (!related) return [];
  return [
    'Related proposal check at ' + date(related.observedAt) + '. ' + (related.pagination_complete ? 'Open and adopted pagination completed.' : 'Open and adopted pagination was partial.'),
    `${related.textual_checked} full proposal texts checked${related.text_incomplete ? `; ${related.text_incomplete} texts were incomplete` : ''}.`,
    related.executable_unchecked ? `${related.executable_unchecked} executable actions were outside the supported checks or could not be decoded.` : '',
    ...related.issues,
  ].filter(Boolean);
}

export function relatedReasons(row) {
  return [['Text references', row.textual], ['Provider action or reference', row.providers],
    ['Operator update', row.operators], ['Nodes linked through the pinned operator', row.linked_nodes]]
    .filter(([, ids]) => ids.length).map(([label, ids]) => label + ' · ' + ids.map(principal).join(', '));
}

function earlierFindings(data) {
  const key = (proposal, reason) => `${proposal}/${reason}`;
  const seen = new Set((data.related?.proposals ?? []).flatMap(row => relatedReasons(row).map(reason => key(row.proposal, reason))));
  return (data.earlierRelated ?? []).flatMap(item => item.proposals.flatMap(row => relatedReasons(row).flatMap(reason => {
    const identity = key(row.proposal, reason);
    if (seen.has(identity)) return [];
    seen.add(identity);
    return { proposal: row.proposal, reason };
  })));
}

function markdown(data, { vote, summary, attribution }, style) {
  const review = administrationSummary(data);
  return [
    '# ' + escape(style.heading || 'Proposal review') + ` · [#${data.id}](${dashboardUrl('proposal', data.id)})`,
    (attribution || style.attribution) && escape(attribution || style.attribution),
    ...(style.links ?? []).map(({ label, url }) => `[${escape(label)}](${url})`),
    vote && '**VOTE** · ' + escape(vote), summary && '**Conclusion** · ' + escape(summary),
    '**TLDR** · ' + escape(review.direct),
    data.fixture && 'Development fixture. Source access was controlled for verification.',
    data.imported && 'Imported evidence. The original source authentication was not repeated.',
    (data.row.accepted ? 'Accepted before-state' : 'Incomplete or invalid before-state')
      + (data.pin ? ' · Registry ' + data.pin : '') + ' · ' + lifecycleText(data.row.initial.status)
      + (data.sourceTime ? ' at ' + date(data.sourceTime) : '') + '.',
    data.providerTimes.length ? 'Separate Governance register observations · ' + data.providerTimes.map(date).join(' and ') + '.' : '',
    review.fields.length && markdownTable({ headers: ['Field', 'Observed', 'Proposed'], rows: review.fields.map(([label, before, after]) =>
      [label, before === after ? before : { text: before, role: 'del' }, before === after ? after : { text: after, role: 'ins' }]) }),
    review.operators.length ? review.operators.map(item => '- Operator `' + item.id + '` · ' + (item.provider ? 'observed provider `' + item.provider + '`' : item.state)).join('\n') : '',
    review.notes.map(note => '- ' + escape(note)).join('\n'),
    ...relatedSummary(data.related).map(escape),
    ...(data.related?.proposals ?? []).map(row => `- [#${row.proposal}](${dashboardUrl('proposal', String(row.proposal))}) · ${lifecycleText(row.status)} · ${relatedReasons(row).map(escape).join(' / ')}`),
    ...earlierFindings(data).map(row => `- [#${row.proposal}](${dashboardUrl('proposal', String(row.proposal))}) · Earlier observed relationship · ${escape(row.reason)}`),
    style.footer,
  ].filter(Boolean).join('\n\n') + '\n';
}

export const administrationMarkdown = (data, draft, template) => publicationReview(markdown, data, draft,
  { ...template, footer: draft.footer ?? template?.footer });

export async function prepareAdministration(data, draft, template) {
  const technical = JSON.stringify({ ...data.record, ...(data.related && { relationshipEvidence: data.related.wire }),
    ...(data.earlierRelated?.length && { earlierRelationshipEvidence: data.earlierRelated.map(row => row.wire) }) }, null, 2) + '\n';
  const files = [['review.md', encoder.encode(administrationMarkdown(data, draft, template))], ['case.json', encoder.encode(technical)]];
  const manifest = { schema: 'ic-widgets-administration-package/1', proposal: data.id, caseSha256: data.record.caseSha256,
    actionIdentity: data.actionIdentity, registry: data.pin, accepted: data.row.accepted, interpretation: data.row.interpretation,
    files: Object.fromEntries(await Promise.all(files.map(async ([name, bytes]) => [name, await sha256(bytes)]))) };
  const manifestBytes = encoder.encode(JSON.stringify(manifest, null, 2) + '\n');
  const revision = await sha256(manifestBytes);
  const zip = reviewZip([...files, ['manifest.json', manifestBytes]]);
  return { key: 'administration-package/' + data.record.caseSha256 + '/' + revision,
    revision, manifest, zip, bytes: zip.size, preparedAt: Date.now() };
}
