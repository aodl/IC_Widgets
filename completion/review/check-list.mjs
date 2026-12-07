import { readFile } from 'node:fs/promises';
import { IDL } from '../../../split-review-workflow/web/node_modules/@icp-sdk/core/lib/esm/candid/index.js';
import { idlFactory } from './governance-bindings.mjs';
const types = idlFactory({ IDL }).fieldsAsObject().list_proposals.retTypes;
const [list] = IDL.decode(types, Buffer.from((await readFile(new URL('list-latest.hex', import.meta.url), 'utf8')).trim(), 'hex'));
const scope = /extragone|76745|yngfj-akg4s|5atxd-q4jom|hyv6d-zudsu/i;
const entries = list.proposal_info.filter(row => row.id[0].id >= 145280n).map(row => {
  const proposal = row.proposal[0];
  const action = proposal?.action?.[0];
  return { proposal: String(row.id[0].id), status: row.status, topic: row.topic, title: proposal?.title?.[0], action: Object.keys(action ?? {})[0],
    registryFunction: action?.ExecuteNnsFunction?.nns_function, mentionsSubject: scope.test(`${proposal?.title?.[0]} ${proposal?.summary} ${proposal?.url}`) };
});
console.log(JSON.stringify({ observation: (await readFile(new URL('list-observed-at.txt', import.meta.url), 'utf8')).trim(),
  method: 'Anonymous public Governance list_proposals query, limit 20, omit_large_fields true', reachedRegistration: entries.some(row => row.proposal === '145280'), entries }, null, 2));
