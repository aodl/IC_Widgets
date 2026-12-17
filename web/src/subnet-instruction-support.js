export const boundaryRolloutFunction = 47;

export function migrationIntakeRequest(functionId) {
  if (functionId === 53) return 'pause';
  if (functionId === 54) return 'resume';
  return undefined;
}

export function hasSubnetInstructionReview(functionId) {
  return functionId === boundaryRolloutFunction || migrationIntakeRequest(functionId) !== undefined;
}
