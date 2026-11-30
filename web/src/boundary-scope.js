import { proposalInput } from './view-inputs.js';

export const boundaryPool = 'api-boundary';
export const boundaryModeProfile = { id: 'urn:ic-widgets:boundary-mode', major: 1 };
export const boundarySubjectProfile = { id: 'urn:ic-widgets:boundary-subject', major: 1 };
export const boundaryMapProfile = { id: 'urn:ic-widgets:boundary-map-scene', major: 1 };

export const hasBoundaryProfile = (value, profile) => value?.kind === 'ready'
  && value.profile?.id === profile.id && value.profile.major === profile.major;
export const isBoundaryMode = input => hasBoundaryProfile(input, boundaryModeProfile) && input.value === boundaryPool;

export function readBoundarySubject(input) {
  if (!hasBoundaryProfile(input, boundarySubjectProfile)) throw new Error('Select a Boundary proposal or inspect the registered pool.');
  const { pool, proposalIds } = input.value ?? {};
  if (pool !== boundaryPool || !Array.isArray(proposalIds) || proposalIds.length > 2
      || proposalIds.some(id => typeof id !== 'string') || Object.hasOwn(input.value, 'subnet')) {
    throw new Error('Invalid Boundary review scope.');
  }
  if (!proposalIds.length) return proposalIds;
  const ids = proposalInput(proposalIds[0], proposalIds[1] ?? '').value;
  if (ids.length !== proposalIds.length || ids.some((id, index) => id !== proposalIds[index])) throw new Error('Invalid Boundary proposal sequence.');
  return ids;
}
