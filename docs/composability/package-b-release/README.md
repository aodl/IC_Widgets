# Package B release decision

The frozen runtime revision is `9b5ef92a26cebc26f9c78180f73e2505288165b3` with tree `0466b724bae450eaa8cf05351a0458a3adeddff3`. The two exact source histories remain independently reviewable in PRs [#43](https://github.com/aodl/IC_Widgets/pull/43) and [#45](https://github.com/aodl/IC_Widgets/pull/45). This packet is for the separate production installation decision. [Gzip and raw identities and sizes](manifest.json) · [Gzip checksums](SHA256SUMS)

| Target | Frozen candidate gzip SHA-256 | Exact rollback gzip SHA-256 |
| --- | --- | --- |
| Reviewer | `25ba16e5e5d23ae3c2abaa4b9e0dc7420b213ffb2f5ffaba2309905b9a550979` | `e89b1ac7659e4e17962de894da5dfe8476bd3256b953040a9976cb19011db06a` |
| Inspector | `a1f252c1383461b75ca02c513076b753189fb649976c0d437a105712c97ecf68` | `39748e61cc59a9ee2e0560fbba5d61aee7f2231765ae5cd5e5cfcc7f2f539f24` |

Package B adds explicit current proposal discovery, original-pin Membership assignment completion and bounded Administration support for RemoveNodeOperators. An operator with no references found among selected nodes stays unresolved when complete authenticated NodeRecord coverage is unavailable.

## Qualification

The exact Package A Reviewer and incumbent Inspector were installed with canonical NNS source fixtures on PocketIC. The rehearsal prepared a Membership result before the stopped Reviewer upgrade and verified its exact bytes and digest after upgrade and rollback. It exercised the new paired operator-removal capture and validated its portable bytes. The incumbent Inspector binding from `5b9e70742b792b5d08556b07efc149ff595e3f47` decoded the existing Administration action against both Reviewer versions. Only the new binding decoded the new operator-removal action. Existing clients can continue using the previously supported actions. Treat function 23 as available through the new Inspector after both installations. The rehearsal also checked exact module hashes, unchanged Inspector settings and certified Inspector delivery at each stage. [Disposable evidence](verification/exact-upgrade.log) · [Mixed phase](verification/old-inspector-new-reviewer.json) · [Paired phase](verification/paired.json) · [Rollback](verification/rollback.json)

The integrated runtime passed the hosted Rust and Split browser checks. The focused 132-subnet browser test, lifecycle tests and retained case checks remain in PR #43. The test additions in this release packet do not change the frozen runtime. [Integrated runtime checks](https://github.com/aodl/IC_Widgets/pull/46/checks)

## Production reserves and funding

The 17 December production sample verified the two installed rollback identities, settings, subnet placements and zero management-reserved cycles. Preparation was paused and the collector was disabled. Each gate includes both full install prepayments, freezing, fourteen additional idle days, the seven-day practical buffer and the established storage and heap growth allowances. Reviewer also retains its operating floor. [Reserve calculation](production/assessment.json) · [Tariffs](https://docs.internetcomputer.org/references/cycle-costs/)

Reviewer had **832,870,766,422 cycles** above its buffered gate at the preflight observation. Inspector had a freshly verified **5,760,881,161-cycle** shortfall immediately before funding. One authorised transfer credited **6,774,088,400 cycles** to Inspector for **0.00631476 ICP including the fee**, with approximately one extra idle day of margin. The settled balance was **652,696,549,070 cycles** with **1,013,207,239 cycles** above the complete Inspector gate. Both module hashes remained unchanged. Recheck the balances immediately before installation because the margin decays with idle costs. [Funding and ledger block 41103795](production/settled-funding.json) · [Post-funding signed placement](production/post-topup-placement.json)

## Installation decision

When separately authorised, refresh signed module identities and authenticated balances, settings and pause status. Upgrade Reviewer using the stopped procedure and verify certified prepared reads, retained revisions and the disabled scheduler before upgrading Inspector. Verify the paired Inspector through live Nexus, including fresh discovery, saved cases, an ordinary Membership completion and a bounded operator review. Roll back Inspector first if it changed, then stop and restore Reviewer if required. Verify both exact rollback identities, certified assets, retained result and the settled reserve. The installed Package A frontend and Nexus components are outside this release. Preparation activation is a separate decision.
