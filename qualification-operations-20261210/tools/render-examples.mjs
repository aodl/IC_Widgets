import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
const base = resolve('.local/final-qualification');
const load = (root, name) => import(pathToFileURL(join(root,'web/src',name+'.js')));
const current = resolve('.'), before = join(base,'before');
const { IDL } = await import(pathToFileURL(join(current,'web/node_modules/@icp-sdk/core/lib/esm/candid/index.js')));
const { idlFactory } = await load(current,'reviewer.did');
const types = idlFactory({IDL}).fieldsAsObject().observe_administration.retTypes;
const fixtures = join(current,'web/test/fixtures/administration-browser');
const admin = await load(current,'administration-review');
const old = await load(before,'administration-review');
const getAdmin = async file => (await admin.retainAdministration(IDL.decode(types,await readFile(join(fixtures,file)))[0],true));
const original = JSON.parse(await readFile(join(fixtures,'145280-recorded-original.json')));
const originalCore = await admin.openAdministration(original);
const {data: rotation} = await admin.restoreAdministration({record:original,imported:true,
  validation:original.caseSha256,importContext:await admin.administrationImportedContext(originalCore,original)},[]);
const metric = (await load(current,'detail-model')).metricDelta;
const membership = (await load(current,'review-export')).membershipPublication;
const previousMembership = (await load(before,'review-export')).membershipPublication;
const split = await load(current,'split-replay');
const oldSplit = await load(before,'split-replay');
const ops = await load(current,'subnet-operation-review');
const oldOps = await load(before,'subnet-operation-review');
const readZip = (file, name) => execFileSync('unzip',['-p',file,name]);
const zip = resolve('.local/split-fixtures/earlier.zip');
const splitRecord = JSON.parse(readZip(zip,'split-case.json'));
const splitData = (await (await load(current,'split-case')).openSplitCase(splitRecord,{acceptedDigest:splitRecord.caseSha256})).data;
const oldSplitData = (await (await load(before,'split-case')).openSplitCase(splitRecord,{acceptedDigest:splitRecord.caseSha256})).data;
const merge = ops.recordedSubnetOperation();
const rosters = ['source','destination'].map(role=>({role,label:role[0].toUpperCase()+role.slice(1)+' subnet registered roster'}));
const when = '2026-12-09 12:30 UTC';
const country = { key:'RegisteredCountry',label:'Country', distinct:metric(5,6),largest:metric(4,3),coefficient:metric(2,3) };
const existing = merge.subnets[0].members.map((id, index) => ({id,role:index===0?'Removed':'Retained'}));
const incoming = {id:merge.subnets[1].members[0],role:'Added',dc:'pl1',region:'Europe, PL'};
const snapshot = {
  scope:{ids:['990901'],registry:'70000',step:1,subnet:merge.source}, beforeCount:13, selectedCount:13,
  members:[...existing,incoming],
  fixtureLabel:'Synthetic wording fixture', geography:{mapped:1,total:14}, dimensions:[country], notes:[],
  governance:[{id:990901n,lifecycle_status:1,observed_at_nanos:BigInt(Date.parse('2026-12-09T12:30:00Z'))*1000000n}],
  reviewChecks:{instructions:[],interactions:{state:'complete',observedAt:when,findings:[]}}
};
const boundary = {...snapshot, scope:{ids:['990902'],registry:'70000',step:1,pool:true},beforeCount:2,selectedCount:2,proposed:true,
  governance:[], interactions:{state:'incomplete',observedAt:when,findings:[]},
  geography:{mapped:1,total:3},
  dimensions:[{...country,distinct:metric(2,2),largest:metric(1,1),coefficient:metric(1,1)}],
  members:[{...existing[0],configurationKnown:true},{...existing[1],configurationKnown:true},
    {...incoming,configurationKnown:true,ipv4:'192.0.2.10',domain:'fixture.example'}]};
const beforeAdmin=(data,draft)=>old.administrationMarkdown(data,draft), afterAdmin=(data,draft)=>admin.administrationMarkdown(data,draft);
const examples=[];
async function pair(stem, provenance, draft, beforeRender, afterRender) {
  const input={vote:'Pending',summary:draft};
  const prior=beforeRender(input), next=afterRender(input);
  assert.ok(prior.endsWith('\n') && next.endsWith('\n'));
  assert.match(next,/\*\*VOTE\*\*: Pending/);
  if (draft) assert.ok(next.includes(draft));
  const dir=join(base,'examples',stem);
  await mkdir(dir,{recursive:true});
  await writeFile(join(dir,'before.md'),prior);
  await writeFile(join(dir,'after.md'),next);
  examples.push({stem,provenance,priorWords:prior.trim().split(/\s+/).length,newWords:next.trim().split(/\s+/).length});
}
const operator = await getAdmin('145281.didbin');
const removal = await getAdmin('145285.didbin');
await pair('01-affirmative-administration','Controlled Administration reply; accepted operator changes. Illustrative recommendation.',
  'I recommend adoption. The accepted comparison establishes the requested operator changes at the pinned Registry version.',
  d=>beforeAdmin(operator,d),d=>afterAdmin(operator,d));
await pair('02-unverified-requirement','Original retained provider-rotation case. Authority is a requirement chosen for this example.',
  'I recommend rejection until the existing provider confirms that it authorised this replacement and identifies the new principal.',
  d=>beforeAdmin(rotation,d),d=>afterAdmin(rotation,d));
await pair('03-contradicted-requirement','Controlled provider removal reply with established operator references. Illustrative recommendation.',
  'I recommend rejecting the removal. The operator records still reference this provider. Update those references before removing the provider.',
  d=>beforeAdmin(removal,d),d=>afterAdmin(removal,d));
const unresolved={...removal,row:{...removal.row,original_operators:[]}};
await pair('03c-incomplete-dependency','Synthetic variant removes the selected operator replies. It establishes no positive dependency result.',
  'I recommend rejection until the selected operator records can be checked. Their absence from this review leaves the dependency unresolved.',
  d=>beforeAdmin(unresolved,d),d=>afterAdmin(unresolved,d));
const allowance = {...operator,row:{...operator.row}};
allowance.row.initial={...allowance.row.initial,action:{UpdateOperator:{...allowance.row.initial.action.UpdateOperator,
  node_provider_id:[],node_allowance:[1n],rewardable_nodes:[['type1',4]]}}};
const registered=operator.row.original_operators[0][1].state.Registered;
allowance.row.effective_operator=[{...registered,node_allowance:1n,rewardable_nodes:[['type1',4]]}];
await pair('03b-operator-field-semantics','Synthetic variation of a controlled reply, holding the operator and source pin fixed for wording review.',
  'The allowance permits one additional registration. The rewardable count is the requested total. The proposal leaves the data centre as recorded.',
  d=>beforeAdmin(allowance,d),d=>afterAdmin(allowance,d));
await pair('04-membership-distribution','Synthetic calculation input representing improved distribution and a separate required provider rationale.',
  'I recommend rejection until the provider explains why the node must be removed. The replacement would spread the subnet across more countries.',
  d=>previousMembership(snapshot,d),d=>membership(snapshot,d));
const shrinking={...snapshot,selectedCount:7,
  members:existing.map((node,index)=>({...node,role:index<6?'Removed':'Retained'})),
  geography:{mapped:0,total:13},dimensions:[{...country,distinct:metric(7,5),largest:metric(2,2),coefficient:metric(3,2)}]};
await pair('04b-concentration-denominator','Synthetic 13-to-seven comparison. The largest group count stays at two.',
  'I recommend rejection until the proposer explains why the smaller subnet is acceptable at this concentration.',
  d=>previousMembership(shrinking,d),d=>membership(shrinking,d));
const blockmaking={observation:'Synthetic separate blockmaking check', availability:'up',
  peerPeriod:'same synthetic observation window', blocksProposed:5, blockProposalsFailed:15};
await pair('04c-blockmaking','Synthetic Membership comparison with a separately supplied synthetic blockmaking sample. The renderer acquires no extra measurements.',
  `I recommend adoption of the replacement. The node stayed up during the separate check and failed ${blockmaking.blockProposalsFailed} block proposals while proposing ${blockmaking.blocksProposed} blocks. The replacement improves the registered distribution.`,
  d=>previousMembership(snapshot,d),d=>membership(snapshot,d));
await writeFile(join(base,'examples','04c-blockmaking','synthetic-performance.json'),JSON.stringify(blockmaking,null,2)+'\n');
await pair('05-nonblocking-uncertainty','Same retained administration evidence; only the review question changes. Illustrative scope judgment.',
  'I recommend adoption of the operator update. The pinned records establish the effective change. A dashboard display-name question is outside this instruction.',
  d=>beforeAdmin(operator,d),d=>afterAdmin(operator,d));
await pair('06-boundary-role','Synthetic role addition/removal and documented address fixture. No operational health observations.',
  'I recommend adoption on the registered configuration evidence. This proposal changes the role assignments.',
  d=>previousMembership(boundary,d),d=>membership(boundary,d));
await pair('07-split-sequence','Retained projected Split capture with an observed 13-node parent and projected 26-node preparation.',
  'I recommend rejection until the required preparation order and synchronisation between stages can be verified.',
  d=>oldSplit.splitReplayMarkdown(oldSplitData,d),d=>split.splitReplayMarkdown(splitData,d));
await pair('08-merge-overlaps','Retained Registry 67096 Merge evidence. The optional roster image links are those of the original pin.',
  'I recommend rejection while the migration overlaps remain. Verify that the conflicting entries have cleared before relying on this routing change.',
  d=>oldOps.subnetOperationMarkdown(merge,d,{},rosters),d=>ops.subnetOperationMarkdown(merge,d,{},rosters));
const narrower={...merge,pin:'67128',observed:'2026-12-09 12:47:35.232 UTC',finalTime:'2026-12-09 12:48:28.423 UTC',
  subnets:[],sourceRanges:merge.sourceRanges.slice(0,1),overlaps:[],related:[],technical:undefined,
  provenance:'Synthetic reconstruction of the observed one-range coverage shape. Endpoint is illustrative.'};
await pair('08b-narrower-merge','Synthetic reconstruction of the narrower Edge observation. It uses an illustrative endpoint and has no reconstructed rosters.',
  'I recommend rejection until the earlier migration conflicts are checked against the ranges they affected.',
  d=>oldOps.subnetOperationMarkdown(narrower,d),d=>ops.subnetOperationMarkdown(narrower,d));
const bounded={...snapshot,reviewChecks:{instructions:[],interactions:{state:'stale',previousIncomplete:true,
  findings:[{proposal:'990903',publication:'The proposal mentions this node in its text.'}],observedAt:when}}};
await pair('09-historical-discovery','Synthetic dated partial search. A failed refresh retains its older text-reference observation.',
  '',d=>previousMembership(bounded,d),d=>membership(bounded,d));
await pair('10-retained-provenance','Original retained provider-rotation case. The summary identifies the material actually consulted.',
  'I compared the two reward destinations shown in the retained records. They match.',
  d=>beforeAdmin(rotation,d),d=>afterAdmin(rotation,d));
const pending = 'I recommend rejection until the required explanation for removing the node is supplied.';
await pair('11-bulk-pending','Synthetic comparison using the same explicit Pending recommendation as the separately qualified exact-package Membership bulk workflow.',
  pending,d=>previousMembership(snapshot,d),d=>membership(snapshot,d));
const corrected={...snapshot,reviewChecks:{instructions:[],interactions:{state:'complete',observedAt:'2026-12-10 14:30 UTC',findings:[]}}};
await pair('12-correction','Synthetic correction on the same original pin. The later provider explanation is supplied by the reviewer in this example.',
  'I recommend adoption. The provider has since supplied the required explanation for the removal. That resolves the reason for my earlier objection.',
  d=>previousMembership(corrected,d),d=>membership(corrected,d));
await writeFile(join(base,'examples','12-correction','earlier-recommendation.md'),membership(snapshot,{vote:'Pending',summary:pending}));
const unchanged=execFileSync('git',['show','HEAD:docs/composed-view/firewall-review/evidence/firewall-review-145100.zip']);
await writeFile(join(base,'firewall-example.zip'),unchanged);
const f=readZip(join(base,'firewall-example.zip'),'review.md');
const fw=join(base,'examples','firewall-unchanged');
await mkdir(fw,{recursive:true});
for (const name of ['before','after']) await writeFile(join(fw,name+'.md'),f);
await writeFile(join(base,'examples','index.json'),JSON.stringify(examples,null,2)+'\n');
