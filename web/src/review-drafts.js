import { branch, hex, principal } from './view.js';

export function reviewDrafts() {
  const drafts = new Map();
  return (report, context) => {
    const key = JSON.stringify([report.manifest.proposals.map(row => [String(row.id), hex(row.payload_hash)]),
      principal(context.subnet), branch(context.scenario.id), context.index]);
    const draft = drafts.get(key) ?? {};
    // Open editors keep their own object. Only written fields need session storage.
    return { draft, changed() {
      if ([draft.vote, draft.summary, draft.attribution].some(value => value?.length)) drafts.set(key, draft);
      else drafts.delete(key);
    } };
  };
}
