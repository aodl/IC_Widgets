import assert from 'node:assert/strict';
import { verifyPreparedOverviewGateway } from '../../web/verify-embedded-frontend.mjs';
const [gateway, frontend, nanos, phase] = process.argv.slice(2);
const {responses,observed} = await verifyPreparedOverviewGateway({
  frontend, port: new URL(gateway).port,
  origin: 'http://' + frontend + '.localhost:' + new URL(gateway).port,
}, 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net', BigInt(nanos));
const scripts = [...responses].filter(([path]) => path.endsWith('.js')).map(([,asset]) => asset.body.toString()).join('\n');
const candidate = 'No proposals are queued for preparation in this scope.';
const predecessor = 'No proposals were found in this scope.';
assert.equal(scripts.includes(candidate), phase === 'candidate');
assert.equal(scripts.includes(predecessor), phase !== 'candidate');
console.log(JSON.stringify({phase, observed, certifiedEmptyStateCopy: phase === 'candidate' ? candidate : predecessor}));
