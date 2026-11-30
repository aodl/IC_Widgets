import { proposalInput, subnetInput } from './view-inputs.js';

export function captureSelection(input, profile, domain) {
  if (input?.kind !== 'ready' || input.profile?.id !== profile.id || input.profile.major !== profile.major
      || input.value?.kind !== 'capture-queue' || input.value.domain !== domain) return undefined;
  const rows = input.value.proposals;
  if (!Array.isArray(rows) || !rows.length || rows.length > 32) throw new Error('Invalid Activity capture selection.');
  const seen = new Set();
  return rows.map(({ id, observed, lifecycle, deadline, subnet }) => {
    if (typeof id !== 'string' || proposalInput(id, '').value[0] !== id || seen.has(id)
        || !['Open', 'AdoptedPendingExecution'].includes(lifecycle)
        || typeof observed !== 'string' || !/^\d{1,20}$/.test(observed)
        || (deadline !== undefined && (typeof deadline !== 'string' || !/^\d{1,20}$/.test(deadline)))
        || (subnet !== undefined && (domain !== 'subnet' || subnetInput(subnet).value !== subnet))) {
      throw new Error('Invalid observed proposal in the Activity capture selection.');
    }
    seen.add(id);
    return { id, domain, observed, lifecycle, deadline, subnet };
  });
}
