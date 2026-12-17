import { nodeOperatorEvidence, projectedOperatorRemoval } from './node-operator-evidence.js';
import { IDL } from '@icp-sdk/core/candid';
import { liveError, result } from './client.js';
import { dashboardUrl } from './dashboard.js';
import { publicationOptions, publicationReview } from './publication-preparation.js';
import { sha256 } from './review-case.js';
import { reviewZip } from './review-export.js';
import { collapsed, escape, markdownTable, reviewDecision } from './review-markdown.js';
import { idlFactory } from './reviewer.did.js';
import { branch, hex, option, principal, words } from './view.js';

export const schema = 'ic-widgets-administration-case/1';
const encoder = new TextEncoder();
const limit = 2 * 1024 * 1024;
const digestPattern = /^[a-f0-9]{64}$/;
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
  const operatorRemoval = branch(row.initial.action) === 'RemoveNodeOperators';
  if (row.accepted && (!pin || !last || identity(last.identity) !== actionIdentity || row.initial.status !== last.status
      || ![1, 3].includes(last.status) || last.executed || last.failed
      || (!operatorRemoval && (!row.initial_providers.length || !row.final_providers.length)))) {
    throw new Error('The accepted observation is missing its unchanged before-state bracket.');
  }
  const wires = [row.initial.source, last?.source, option(row.initial_providers)?.source, option(row.final_providers)?.source,
    ...[...row.original_operators.map(([, item]) => item), ...row.final_operators.map(([, item]) => item),
      ...(option(row.operator_nodes ?? []) ?? [])].map(item => item.source.length
      ? { receipt: item.receipt, bytes: option(item.source) } : undefined)];
  await Promise.all(wires.map(wire => verifyEvidence(response, wire)));
  return { record, row, id: String(row.selection.proposal), pin: pin ? String(pin) : undefined, actionIdentity,
    fixture: body.fixture, receipts: response.receipts, sourceTime: response.receipts.find(receipt => receipt.id === row.initial.source.receipt)?.observed_at,
    providerTimes: [option(row.initial_providers), option(row.final_providers)].map(item =>
      response.receipts.find(receipt => receipt.id === item?.source.receipt)?.observed_at).filter(Boolean) };
}

export async function verifyAdministrationImport(data, validate) {
  const bytes = fromHex(JSON.parse(data.record.body).observation);
  const digest = result(await validate(bytes));
  if (hex(digest) !== await sha256(bytes)) throw new Error('Reviewer did not validate these administration evidence bytes.');
}

export async function openAdministrationRelationships(data, wire) {
  const [reply] = IDL.decode(types(relationshipMethod), fromHex(wire));
  const [response, row] = readOutcome(reply);
  if (String(row.binding.registry) !== data.pin || String(option(response.registry_version)) !== data.pin
      || identity(row.binding.identity) !== data.actionIdentity || identity(row.lifecycle.identity) !== data.actionIdentity
      || JSON.stringify(selection(row.binding.selection)) !== JSON.stringify(selection(data.row.selection))) {
    throw new Error('These relationship findings belong to a different case, action or Registry pin.');
  }
  await Promise.all([row.lifecycle.source, ...(option(row.related_replies ?? []) ?? []).map(([, wire]) => wire)]
    .map(wire => verifyEvidence(response, wire)));
  return { ...row, wire, observedAt: response.usage.finished_at };
}

export const administrationKeys = id => ({
  case: 'administration/' + id, draft: 'administration-draft/' + id,
  relationships: 'administration-relationships/' + id, packages: 'administration-package/' + id + '/',
});

export function preparedAdministrationRecord(data, wire) {
  return { key: administrationKeys(data.record.caseSha256).case, record: data.record, proposal: data.id, registry: data.pin,
    preparedWire: wire, savedAt: Date.now(), bytes: encoder.encode(data.record.body).length + wire.length };
}

export async function restoreAdministration(row, rows, opened) {
  const data = opened ?? await openAdministration(row.record);
  if (row.imported && row.validation !== data.record.caseSha256) {
    throw new Error('Open this imported case in the administration editor to validate its retained source replies.');
  }
  const keys = administrationKeys(data.record.caseSha256);
  const relationship = rows.find(item => item.key === keys.relationships);
  const trust = item => !row.imported || item?.observedLocally === true;
  data.preparedWire = row.preparedWire;
  data.imported = row.imported;
  data.importContext = row.importContext;
  data.recordedSource = row.importContext?.recordedSource;
  data.validatedAt = row.validatedAt;
  data.unverifiedRelationships = row.importContext?.uncheckedCurrent?.[0] ?? row.unverifiedRelationships
    ?? (!trust(relationship) ? relationship?.value : undefined);
  data.related = relationship?.value && trust(relationship)
    ? await openAdministrationRelationships(data, relationship.value) : undefined;
  data.earlierRelated = await Promise.all(rows.filter(item => item.key.startsWith(keys.relationships + '/') && trust(item))
    .map(item => openAdministrationRelationships(data, item.value)));
  return { data, draft: { ...rows.find(item => item.key === keys.draft)?.value } };
}

export async function retainAdministrationRelationships(data, reply) {
  readOutcome(reply);
  return openAdministrationRelationships(data, hex(IDL.encode(types(relationshipMethod), [reply])));
}

const validTime = value => typeof value === 'string'
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(value) && Number.isFinite(Date.parse(value));

function recordedContext(data, source) {
  if (source === undefined) return;
  const textList = values => Array.isArray(values) && values.length <= 16
    && values.every(value => typeof value === 'string' && value.length <= 2000);
  const fail = () => { throw new Error('Recorded provenance does not match the retained administration evidence.'); };
  if (!data.fixture || !source || typeof source.authority !== 'string' || !source.authority || source.authority.length > 2000
      || !textList(source.observations) || !textList(source.limitations ?? [])
      || JSON.stringify(source).length > 32768
      || String(source.registry?.pin) !== data.pin || !data.pin
      || typeof source.registry?.method !== 'string' || !Array.isArray(source.registry?.operators)
      || !source.times || !Object.values(source.times).every(validTime)
      || !validTime(source.registry.headReceived)
      || String(data.sourceTime) !== source.verificationReplayStartedAtNanoseconds) fail();
  if (source.announcement) {
    const link = new URL(source.announcement);
    if (link.origin !== 'https://forum.dfinity.org' || link.username || link.password ||
        !/^\/t\/[a-z0-9-]+\/\d+(?:\/\d+)?\/?$/i.test(link.pathname)) fail();
  }
  const { row } = data;
  // A replay can run against a disposable source principal. Original Registry
  // authority is recorded separately, and the replay receipts bind the bytes.
  if (source.registry.registry !== 'rwlgt-iiaaa-aaaaa-aaaaa-cai') fail();
  const anchors = new Map([
    ['proposal.didbin', row.initial.source.receipt],
    ['proposal-final.didbin', option(row.final_proposal)?.source.receipt],
    ['providers.didbin', option(row.initial_providers)?.source.receipt],
    ['providers-final.didbin', option(row.final_providers)?.source.receipt],
    ['registry-head.pb', row.registry_heads?.[0]?.[0]?.receipt],
  ]);
  for (const item of source.registry.operators) {
    const operator = row.original_operators.find(([id]) => principal(id) === item.id)?.[1];
    if (!operator || !/^operator-[1-9]\d*$/.test(item.file) || !validTime(item.received) ||
        !Number.isSafeInteger(item.version) || item.version < 1 || item.version > Number(data.pin)) fail();
    anchors.set(item.file + '.reply.pb', operator.receipt);
  }
  const receipts = new Map(data.receipts.map(item => [item.id, hex(option(item.reply_hash) ?? [])]));
  if (!Array.isArray(source.evidence) || source.evidence.length !== anchors.size
      || new Set(source.evidence.map(item => item.name)).size !== anchors.size ||
      source.evidence.some(({ name, sha256: hash }) => !digestPattern.test(hash) || receipts.get(anchors.get(name)) !== hash)) fail();
  return source;
}

export async function administrationImportedContext(data, record) {
  const earlier = record.earlierRelationshipEvidence ?? [];
  const uncheckedEarlier = record.unverifiedEarlierRelationshipEvidence ?? [];
  const times = record.portableValidationTimes ?? [];
  if (!Array.isArray(earlier) || !Array.isArray(uncheckedEarlier) || !Array.isArray(times) ||
      !times.every(validTime) || times.length > 192 || earlier.length + uncheckedEarlier.length > 192) {
    throw new Error('Invalid portable administration history.');
  }
  const otherCurrent = record.unverifiedCurrentRelationshipEvidence ?? [];
  if (!Array.isArray(otherCurrent) || otherCurrent.length > 192) throw new Error('Invalid portable administration history.');
  const current = [record.relationshipEvidence, record.unverifiedRelationshipEvidence, ...otherCurrent].filter(wire => wire !== undefined);
  const history = [...new Set([...uncheckedEarlier, ...earlier])];
  await Promise.all([...new Set([...current, ...history])].map(wire => openAdministrationRelationships(data, wire)));
  return {
    recordedSource: recordedContext(data, record.recordedSource),
    uncheckedCurrent: [...new Set(current)],
    uncheckedHistory: history,
    validationTimes: [...new Set(times)],
  };
}

export function administrationPortableRecord(data) {
  const [first, ...other] = data.importContext?.uncheckedCurrent ?? (data.unverifiedRelationships ? [data.unverifiedRelationships] : []);
  const uncheckedHistory = data.importContext?.uncheckedHistory ?? [];
  const validationTimes = [...new Set([...(data.importContext?.validationTimes ?? []), ...[data.validatedAt].filter(Boolean)])];
  return {
    ...data.record,
    ...(data.recordedSource && { recordedSource: data.recordedSource }),
    ...(data.related && { relationshipEvidence: data.related.wire }),
    ...(data.earlierRelated?.length && { earlierRelationshipEvidence: data.earlierRelated.map(row => row.wire) }),
    ...(first && { unverifiedRelationshipEvidence: first }),
    ...(other.length && { unverifiedCurrentRelationshipEvidence: other }),
    ...(uncheckedHistory.length && { unverifiedEarlierRelationshipEvidence: uncheckedHistory }),
    ...(validationTimes.length && { portableValidationTimes: validationTimes }),
  };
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
    centre: item.state.Registered?.dc_id,
    state: branch(item.state) }));
  const notes = [...row.issues];
  const technicalNotes = [];
  const fields = [];
  const instruction = [];
  let direct;
  if (kind === 'RemoveNodeOperators') {
    direct = 'The instruction requests removal of ' + action.operators.length + ' Registry operator records.';
    if (action.ignored_legacy_entries) {
      notes.push(action.ignored_legacy_entries + ' malformed legacy principal entries would be skipped by the mutation.');
    }
    for (const id of action.operators.map(principal)) {
      const evidence = nodeOperatorEvidence(row, id);
      const before = evidence.record;
      const outcome = projectedOperatorRemoval(row, evidence);
      fields.push([id, before ? 'Registered' : evidence.status, outcome]);
      if (before) {
        technicalNotes.push('Operator ' + id + ' · Provider ' + principal(before.provider)
          + ' · Data centre ' + before.dc_id + ' · Legacy allowance ' + before.node_allowance
          + ' · Rewardable nodes ' + valueText(before, 'rewardable_nodes')
          + ' · Maximum rewardable nodes ' + valueText(before, 'max_rewardable_nodes') + '.');
      }
      if (evidence.references.length) {
        technicalNotes.push('Registered NodeRecord references for ' + id + ' · ' + evidence.references.join(', ') + '.');
      }
    }
    const selected = option(row.operator_nodes ?? []) ?? [];
    const checked = selected.filter(node => branch(node.state) !== 'Unavailable').length;
    technicalNotes.push('Selected NodeRecord coverage at Registry ' + (data.pin ?? 'unavailable')
      + ' · ' + checked + ' of ' + row.selection.nodes.length + ' selected records resolved.');
    notes.push('Deletion requires a present operator with no registered NodeRecord references. The selected records do not establish complete network coverage.');
    notes.push('This instruction concerns operator records. It leaves node registrations and providers in place.');
  } else if (kind === 'UpdateOperator') {
    const operator = principal(option(action.node_operator_id));
    const before = nodeOperatorEvidence(row, operator).record;
    const after = option(row.effective_operator);
    if (before && after && row.accepted) {
      for (const [label, field] of [['Provider', 'provider'], ['Data centre', 'dc_id'], ['Legacy node allowance', 'node_allowance'],
        ['Rewardable nodes', 'rewardable_nodes'], ['Maximum rewardable nodes', 'max_rewardable_nodes'], ['IPv6', 'ipv6']]) {
        fields.push([label, valueText(before, field), valueText(after, field)]);
      }
    }
    direct = 'The instruction requests an update to operator ' + operator + '.';
    if (!row.accepted) {
      for (const [label, field] of [['Provider', 'node_provider_id'], ['Data centre', 'dc_id'], ['Legacy node allowance', 'node_allowance'], ['IPv6', 'ipv6']]) {
        const value = option(action[field]);
        if (value !== undefined) instruction.push([label, value.toText?.() ?? String(value)]);
      }
      if (option(action.set_ipv6_to_none)) instruction.push(['IPv6 clearing', 'Requested']);
      if (action.rewardable_nodes.length) instruction.push(['Rewardable nodes', valueText(action, 'rewardable_nodes')]);
      if (option(action.max_rewardable_nodes)?.length) instruction.push(['Maximum rewardable nodes', valueText({
        max_rewardable_nodes: option(action.max_rewardable_nodes),
      }, 'max_rewardable_nodes')]);
    }
    if (fields.filter(([, a, b]) => a !== b).map(([label]) => label).join() === 'Provider') {
      direct += ' The provider reference is the only change among the fields interpreted here.';
    }
    if (option(action.node_allowance) !== undefined) {
      notes.push('The instruction sets the legacy node allowance. That value alone does not establish registration capacity.');
    }
    if (action.rewardable_nodes.length) notes.push('The supplied rewardable-node counts replace the recorded totals for the operator.');
    if (option(action.node_allowance) !== undefined || option(action.max_rewardable_nodes)?.length) {
      notes.push('With node rewards enabled, the audited admission code checks type-specific maximum rewardable-node counts, subject to exceptions.');
    }
    technicalNotes.push('The comparison covers the fields of the audited Registry mutation. Other schema fields and Registry execution invariants were not evaluated.');
    if (before && after && row.accepted) technicalNotes.push('The table compares effective values at the pin. Fields omitted by the instruction retain their current values under the audited mutation.');
    const proposed = option(action.node_provider_id);
    const register = option(option(row.initial_providers)?.providers ?? []);
    if (proposed) {
      const observed = register?.find(([id]) => principal(id) === principal(proposed))?.[1];
      notes.push(observed && 'Registered' in observed
        ? 'The proposed provider was registered in the observed Governance register.'
        : observed && 'Absent' in observed
          ? 'The observed Governance register did not contain the proposed provider. Verify that registration before relying on the transfer.'
          : 'The check could not establish whether Governance had registered the proposed provider. Verify the registration before relying on the transfer.');
    }
    const dc = option(action.dc_id);
    if (dc !== undefined && dc !== before?.dc_id) {
      const check = branch(option(row.proposed_data_center ?? [])?.state ?? { Unavailable: null });
      notes.push(check === 'Present' ? 'The proposed data-centre record was verified at the Registry pin.'
        : check === 'Absent' ? 'The proposed data-centre record was absent at the Registry pin.'
          : 'The proposed data-centre record could not be verified at the Registry pin.');
    }
  } else {
    const provider = principal(action.provider);
    const add = kind === 'AddProvider';
    direct = (add ? 'The instruction requests registration of provider ' : 'The instruction requests removal of provider ') + provider + ' in Governance. '
      + (add ? 'Registration leaves operator assignments and existing provider entries in place and adds no physical nodes.'
        : 'Removal changes the Governance entry. It leaves Registry operator records, physical nodes, subnet memberships and Boundary roles in place.');
    if (!add) {
      const dependencies = operators.filter(item => item.provider === provider);
      const checkedNodes = administrationNodes(data);
      for (const item of dependencies) {
        const associated = checkedNodes.filter(node => node.record === 'Registered' && node.operator === item.id);
        notes.push('Operator ' + item.id + ' references this provider in the pinned Registry record. ' + (associated.length
          ? `${associated.length} registered ${associated.length === 1 ? 'node was' : 'nodes were'} observed in the selected records.`
          : 'The operator’s node population has not been established.'));
      }
      const operatorScope = row.selection.operators.length;
      const unavailable = operators.length < operatorScope || operators.some(item => item.state === 'Unavailable');
      if (unavailable) notes.push('The dependency check is incomplete because a selected operator record was unavailable.');
      if (!dependencies.length && operatorScope && !unavailable) notes.push('No matching dependency was found among the selected operator records.');
      if (!operatorScope) notes.push('No operators were selected for a dependency check.');
    }
    if (!row.accepted) {
      instruction.push(['Provider', provider]);
      if (add) instruction.push(['Supplied reward account', action.reward_account.length ? hex(option(action.reward_account)) : 'Default account requested']);
    }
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
      technicalNotes.push('Reviewer-supplied predecessor ' + principal(option(row.selection.predecessor))
        + (prior ? ' had reward destination ' + reward(prior) : ' has no confirmed reward destination in this observation') + '.');
      if (option(prior?.account ?? []) && option(proposed?.account ?? [])) {
        notes.push(hex(option(prior.account)) === hex(option(proposed.account))
          ? 'The normalized reward accounts match. Principal control and legal continuity remain unverified.'
          : 'The normalized reward accounts differ.');
      }
    }
  }
  if (kind === 'RemoveProvider' && row.selection.operators.length) {
    notes.push('The dependency check covers the selected Registry records.');
  } else {
    technicalNotes.push('Operator and node checks cover only the selected records. Other dependencies have not been ruled out.');
  }
  return { direct, fields, operators, operatorRemoval: kind === 'RemoveNodeOperators', findings: notes, technicalNotes, instruction };
}

export function administrationNodes(data) {
  const related = data.related;
  const retainedNodes = option(data.row.operator_nodes ?? []) ?? [];
  const evidence = new Map([
    ...(option(related?.node_states ?? []) ?? []).map(([id, state]) => [principal(id), state]),
    ...retainedNodes.map(node => [principal(node.node), node.state]),
  ]);
  const legacy = new Map((related?.observed_nodes ?? []).map(([id, owner]) => [principal(id), owner]));
  const roles = new Map((option(related?.assignments ?? [])?.assignments ?? []).map(([id, role]) => [principal(id), role]));
  return data.row.selection.nodes.map(principal).map(id => {
    const state = evidence.get(id);
    const assignment = roles.get(id);
    const older = legacy.get(id);
    const record = state ? branch(state) : older?.length ? 'Registered' : related ? 'Unresolved' : 'Unchecked';
    const owner = state?.Registered?.[0] ?? older?.[0];
    const role = assignment ? branch(assignment) : 'Unchecked';
    const label = role === 'OtherSubnet' ? 'Consensus · ' + principal(assignment.OtherSubnet)
      : role === 'Incomplete' || role === 'Inconsistent' ? 'Unresolved · ' + words(role) : words(role);
    return { id, record, operator: owner && principal(owner), assignment: label };
  });
}

export function administrationSourceNotes(data) {
  const verification = data.imported && 'Imported evidence passed internal validation. The original source authentication was not repeated.';
  if (data.recordedSource) {
    const original = data.recordedSource;
    return [verification, data.imported && 'Original capture provenance supplied with this case.', original.authority, ...original.observations,
      data.sourceTime && 'Disposable verification replay began ' + date(data.sourceTime) + '.',
      ...(original.limitations ?? [])].filter(Boolean);
  }
  return [
    data.fixture && 'Development fixture. Source access was controlled for verification.',
    verification,
    data.sourceTime && (data.fixture ? 'Proposal reply replayed ' : 'Proposal observed ') + date(data.sourceTime) + '.',
    data.providerTimes.length && (data.fixture ? 'Governance register replies replayed ' : 'Governance provider register observed ')
      + data.providerTimes.map(date).join(' and ') + '.',
  ].filter(Boolean);
}

export function relatedSummary(related, technical = false) {
  if (!related) return [];
  if (!technical) {
    const matchingText = related.proposals.some(row => row.textual.length);
    const executable = related.proposals.some(row => row.operators.length || row.providers.length || row.linked_nodes.length);
    return [
      related.textual_checked
        ? (matchingText ? 'The checked proposal texts included references to selected principals.'
          : `No selected principal was found in the ${related.textual_checked} full proposal texts checked.`)
        : 'No full proposal texts were checked.',
      related.pagination_complete && !related.text_incomplete ? '' : 'The search had incomplete coverage of open and adopted proposals.',
      related.executable_unchecked ? 'Some executable actions were unsupported or could not be decoded.'
        : !executable && 'No supported executable relationship was found in the checked proposals.',
      ...related.issues,
    ].filter(Boolean);
  }
  return [
    'Related proposal check at ' + date(related.observedAt) + '. ' + (related.pagination_complete ? 'Open and adopted pagination completed.' : 'Open and adopted pagination was partial.'),
    `${related.textual_checked} full proposal texts checked${related.text_incomplete ? `; ${related.text_incomplete} texts were incomplete` : ''}.`,
    related.executable_unchecked ? `${related.executable_unchecked} executable actions were outside the supported checks or could not be decoded.` : '',
    ...related.issues,
  ].filter(Boolean);
}

export function relatedReasons(row, data) {
  const action = data?.row.initial.action.RemoveProvider;
  const records = data?.row.original_operators ?? [];
  const outstanding = row.operators.filter(id => action && records.some(([key, item]) => principal(id) === principal(key)
    && item.state.Registered && principal(item.state.Registered.provider) === principal(action.provider)));
  return [['Mentions these principals in proposal text', row.textual], ['Executable provider action or new provider reference', row.providers],
    ['Changes a selected operator record', row.operators], ['Updates an operator still linked to the provider proposed for removal', outstanding],
    ['Changes the pinned operator of these selected nodes', row.linked_nodes]]
    .filter(([, ids]) => ids.length).map(([label, ids]) => label + ' · ' + ids.map(principal).join(', '));
}

function earlierFindings(data) {
  const key = (proposal, reason) => `${proposal}/${reason}`;
  const seen = new Set((data.related?.proposals ?? []).flatMap(row => relatedReasons(row, data).map(reason => key(row.proposal, reason))));
  return (data.earlierRelated ?? []).flatMap(item => item.proposals.flatMap(row => relatedReasons(row, data).flatMap(reason => {
    const identity = key(row.proposal, reason);
    if (seen.has(identity)) return [];
    seen.add(identity);
    return { proposal: row.proposal, reason };
  })));
}

function markdown(data, { vote, summary, attribution }, style) {
  const review = administrationSummary(data);
  const nodes = administrationNodes(data);
  const changes = review.fields.filter(([, before, after]) => before !== after);
  const sources = administrationSourceNotes(data);
  return [
    '# ' + escape(style.heading || 'Proposal review') + ` · [#${data.id}](${dashboardUrl('proposal', data.id)})`,
    (attribution || style.attribution) && escape(attribution || style.attribution),
    ...(style.links ?? []).map(({ label, url }) => `[${escape(label)}](${url})`),
    ...reviewDecision({ vote, summary }),
    escape(review.direct),
    (data.fixture && !data.recordedSource) && 'This comparison uses a development fixture.',
    data.recordedSource && 'This comparison uses retained source observations.',
    data.imported && 'The imported evidence passed an internal consistency check.',
    data.recordedSource?.announcement && `[Forum announcement](${data.recordedSource.announcement})`,
    (data.unverifiedRelationships || data.importContext?.uncheckedHistory.length) &&
      'Imported relationship observations are retained for reference. Their unchecked findings are excluded from this review.',
    (data.row.accepted ? 'Accepted before-state' : 'Incomplete or invalid before-state')
      + (data.pin ? ' · Registry ' + data.pin : '') + ' · ' + lifecycleText(data.row.initial.status) + '.',
    review.findings.map(escape).join(' '),
    changes.length && (review.operatorRemoval
      ? markdownTable({ headers: ['Operator', 'Record at pin', 'Projected outcome'], rows: changes })
      : markdownTable({ headers: ['Field', 'Observed', 'Proposed'], rows: changes.map(([label, before, after]) =>
        [label, { text: before, role: 'del' }, { text: after, role: 'ins' }]) })),
    review.instruction.length && markdownTable({ headers: ['Proposed instruction', 'Requested value'], rows: review.instruction }),
    nodes.length > 0 && `${nodes.filter(node => node.record === 'Registered').length} registered nodes established among ${nodes.length} selected IDs. Operator populations remain outside this check.`,
    nodes.length > 0 && markdownTable({ headers: ['Selected node', 'Registry record', 'Operator', 'Assignment'],
      rows: nodes.map(node => [node.id, node.record, node.operator ?? 'Unresolved', node.assignment]) }),
    review.operators.length ? review.operators.map(item => '- Operator `' + item.id + '`' + (item.centre ? ' · ' + escape(item.centre) : '')
      + ' · ' + (item.provider ? 'observed provider `' + item.provider + '`' : item.state)).join('\n') : '',
    data.related && 'Related proposals checked ' + date(data.related.observedAt) + '.',
    ...relatedSummary(data.related).map(escape),
    ...(data.related?.proposals ?? []).map(row => `- [#${row.proposal}](${dashboardUrl('proposal', String(row.proposal))}) · ${lifecycleText(row.status)} · ${relatedReasons(row, data).map(escape).join(' / ')}`),
    ...earlierFindings(data).map(row => `- [#${row.proposal}](${dashboardUrl('proposal', String(row.proposal))}) · Earlier observed relationship · ${escape(row.reason)}`),
    review.technicalNotes.length && collapsed('Comparison scope and qualifications', review.technicalNotes.map(escape).join('\n\n')),
    sources.length && collapsed('Source observations', sources.map(escape).join('\n\n')),
    style.footer,
  ].filter(Boolean).join('\n\n') + '\n';
}

export { publicationOptions as administrationPublicationOptions } from './publication-preparation.js';

export function administrationMarkdown(data, draft, template) {
  const options = publicationOptions(draft, template);
  return publicationReview(markdown, data, { vote: draft.vote, summary: draft.summary }, options.template);
}

export async function prepareAdministration(data, draft, template) {
  const technical = JSON.stringify(administrationPortableRecord(data), null, 2) + '\n';
  const files = [['review.md', encoder.encode(administrationMarkdown(data, draft, template))], ['case.json', encoder.encode(technical)]];
  if (data.preparedWire) files.push(['certified-snapshot.didbin', data.preparedWire]);
  const manifest = { schema: 'ic-widgets-administration-package/1', proposal: data.id, caseSha256: data.record.caseSha256,
    actionIdentity: data.actionIdentity, registry: data.pin, accepted: data.row.accepted, interpretation: data.row.interpretation,
    files: Object.fromEntries(await Promise.all(files.map(async ([name, bytes]) => [name, await sha256(bytes)]))) };
  const manifestBytes = encoder.encode(JSON.stringify(manifest, null, 2) + '\n');
  const revision = await sha256(manifestBytes);
  const zip = reviewZip([...files, ['manifest.json', manifestBytes]]);
  return { key: 'administration-package/' + data.record.caseSha256 + '/' + revision,
    revision, manifest, zip, bytes: zip.size, preparedAt: Date.now() };
}
