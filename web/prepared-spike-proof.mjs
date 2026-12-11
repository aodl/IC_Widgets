// Verify the disposable spike's catalogue or an earlier directly certified snapshot.
// A valid certificate authenticates bytes; source freshness is separate.
import { Certificate, lookupResultToBuffer } from '@icp-sdk/core/agent';

export async function verifyPreparedSnapshot({ bytes, certificate, canister, rootKey, historical = false }) {
  const proof = await Certificate.create({
    certificate, rootKey, principal: { canisterId: canister }, maxAgeInMinutes: 1,
    disableTimeVerification: historical,
  });
  const encode = label => new TextEncoder().encode(label);
  const committed = lookupResultToBuffer(proof.lookup_path([
    encode('canister'), canister.toUint8Array(), encode('certified_data'),
  ]));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (!committed || committed.length !== digest.length
      || !digest.every((byte, index) => byte === committed[index])) {
    throw new Error('Prepared snapshot does not match the certified digest.');
  }
  return bytes;
}
