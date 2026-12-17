import { branch, option, principal } from './view.js';

export function nodeOperatorEvidence(row, id) {
  const record = row.original_operators.find(([operator]) => principal(operator) === id)?.[1];
  const selected = option(row.operator_nodes ?? []) ?? [];
  const references = selected.filter(node => {
    const operator = option(node.state.Registered ?? []);
    return operator && principal(operator) === id;
  }).map(node => principal(node.node));
  return {
    record: record?.state.Registered,
    status: record ? branch(record.state) : 'Unavailable',
    references,
  };
}

export function projectedOperatorRemoval(row, evidence) {
  if (!row.final_proposal?.length || !row.accepted) return 'Unresolved at the observed basis';
  if (evidence.status === 'Absent') return 'Already absent';
  if (evidence.status !== 'Registered') return 'Unresolved because the operator record is unavailable';
  if (evidence.references.length) return 'Retained because a registered node references it';
  return 'Unresolved because complete NodeRecord coverage is unavailable';
}
