# European widget funding review

The 29 November 2026 observations at about 14:35 UTC used `codex_local` for read-only status, canonical Registry placement, ICP ledger balance and the cycles minting canister quote. All seven installed digests, controller sets, settings and subnet placements matched the production record. The legacy collector was disabled with no active collection work. All four European widgets had zero reserved cycles, so their liquid and total balances were equal.

| Widget | Total and liquid cycles | Idle cycles/day | Estimated 30-day freezing reserve | Days above freezing and fallback | Suggested cycles | Days after installing once and retaining fallback |
|---|---:|---:|---:|---:|---:|---:|
| Activity | 349,057,693,883 | 916,387,867 | 27,491,636,010 | 23.53 | 68,000,000,000 | 90.09 |
| Membership Inspector | 342,271,697,261 | 929,884,897 | 27,896,546,910 | 15.45 | 77,000,000,000 | 90.73 |
| IC Node Map | 358,910,338,287 | 918,768,663 | 27,563,059,890 | 34.11 | 59,000,000,000 | 90.71 |
| Performance | 353,198,925,590 | 929,854,060 | 27,895,621,800 | 27.21 | 66,000,000,000 | 90.66 |

Keep 300,005,000,000 cycles available for full installation prepayment on each European frontend and the same amount available for fallback after the successful install. The prepayment is temporary. The projected runway includes 7 billion cycles of net spending per widget for a forthcoming frontend release, compared with roughly 5–5.5 billion of observed installation-window debit in prior releases. This is an idle-only estimate. The inspector has the tightest preflight margin. Recheck balances and the applicable install prepayment before a release.

The deployment ICP ledger account held **0 ICP**. At the sampled CMC rate of 1.4423 trillion cycles per ICP, the four direct `dfx ledger top-up` operations would convert 0.18720102 ICP from the deployment account, targeting at least 270 billion cycles. Four 0.0001 ICP ledger fees bring the estimated deployment-account debit to **0.18760102 ICP**. The sender's separate transfer adds a 0.0001 ICP ledger fee. Recheck the current rate before conversion.

If accepted, send **0.20 ICP net** to deployment ledger account `bab708d3f58aad4861d1ece056efbe900721dd02c7037af5cab4488e288f2236`. The sender's wallet pays its transfer fee separately. At the sampled rate, reserve the remaining approximately 0.0124 ICP. The suggested next funding review is **29 January 2027**, assuming prompt funding.

The Network Nexus host, shared reviewer and standalone frontend had about 629, 110 and 664 additional idle days respectively after estimated freezing and fallback provision. The shared reviewer estimate also sets aside its 50-billion-cycle public floor. These three do not need funding for this candidate under the sampled conditions.

[Published previous installation costs and operational checks](../batch-throughput-production-20261129/README.md) · [IC tariffs](https://docs.internetcomputer.org/references/cycle-costs/) · [Ledger fees](https://docs.internetcomputer.org/concepts/ledgers/)
