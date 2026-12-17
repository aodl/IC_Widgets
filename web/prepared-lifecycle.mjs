import { hasSubnetInstructionReview } from './src/subnet-instruction-support.js';

const decisions = ['Open', 'Rejected', 'Adopted', 'Executed', 'Failed'];
const reviewers = { Membership: 'Membership', Boundary: 'API Boundary Membership', Split: 'Subnet Split',
  Administration: 'Administration', Firewall: 'Firewall', SubnetOperation: 'Subnet operations' };

export function decisionLabel(status) {
  return decisions[status - 1] ?? 'Decision status unavailable';
}

export function discoveryRow(row) {
  const kind = Object.keys(row.review_kind?.[0] ?? {})[0];
  const instructionOnly = kind === 'Unsupported' && hasSubnetInstructionReview(row.function?.[0]);
  const reward = row.reward_status?.[0];
  const deadline = row.deadline[0];
  return {
    decision: decisionLabel(row.decision[0]),
    voting: reward === 1 ? 'Accepting votes at observation'
      : (reward === 2 || reward === 3) && deadline && deadline * 1_000_000_000n <= row.observed_at
        ? 'Voting closed at observation' : 'Voting status unverified',
    review: instructionOnly ? reviewers.SubnetOperation : reviewers[kind],
    support: instructionOnly ? 'Subnet operations · Instruction only'
      : reviewers[kind] ?? (kind === 'InstallCode' ? 'Code proposal · specialist comparison unavailable'
        : kind === 'Unsupported' ? 'Unsupported proposal type' : 'Executable action unverified'),
  };
}

export function discoveryComplete(inventory) {
  return inventory.coverage.pagination_complete === true && inventory.voting_pagination_complete?.[0] === true;
}
