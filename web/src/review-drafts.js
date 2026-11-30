import { branch, hex, principal } from './view.js';

export function draftsByScene() {
  const drafts = new Map();
  return key => {
    const draft = drafts.get(key) ?? {};
    // Open editors keep their own object. Only written fields need session storage.
    return { draft, changed() {
      if ([draft.vote, draft.summary, draft.attribution].some(value => value?.length)) drafts.set(key, draft);
      else drafts.delete(key);
    } };
  };
}

export function reviewDrafts() {
  const edit = draftsByScene();
  return (report, context) => edit(JSON.stringify([report.manifest.proposals.map(row => [String(row.id), hex(row.payload_hash)]),
    principal(context.subnet), branch(context.scenario.id), context.index]));
}
