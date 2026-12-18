# Current phase expenditure

The 17 December phase allowance is **0.75 ICP including fees** for qualified releases and finite supervised experiments on existing canisters. Start each top-up with a fresh authenticated reserve gate, certificate-verified conversion and ledger fee, and current codex_local balance. A failed or ambiguous transfer must be reconciled before another transfer.

| Work | Verified ledger block | Cycles credited | Debit including fee | Cumulative debit |
| --- | ---: | ---: | ---: | ---: |
| Combined Subnet Details release | 41108461 | 293,886,370,226 | 0.26376981 ICP | 0.26376981 ICP |
| Inspector instruction release | 41108495 | 7,279,882,856 | 0.00664548 ICP | 0.27041529 ICP |
| Inspector discovery links reserve | 41108732 | 6,875,471,704 | 0.00630306 ICP | 0.27671835 ICP |
| Subnet directory filter release | 41108832 | 5,881,092,336 | 0.00541408 ICP | 0.28213243 ICP |
| Inspector shared Merge topology | 41108982 | 6,891,838,329 | 0.00640601 ICP | 0.28853844 ICP |
| Inspector subnet creation result and map | 41109149 | 6,888,037,068 | 0.00636812 ICP | 0.29490656 ICP |
| Inspector prepared voting count | 41109489 | 6,905,194,089 | 0.00634961 ICP | 0.30125617 ICP |

**Remaining allowance is 0.44874383 ICP.** The observed codex_local balance was **5.93336797 ICP** after settlement. Reviewer had sufficient reserves for the combined upgrade without funding. The intermediate Subnet Details package was skipped. No pilot transfer has been made. [Subnet settlement](https://github.com/aodl/IC_Widgets/blob/c81dec64d6fba465ed71f24d0279365dbad27a2e/docs/composability/subnet-exploration-release/production/funding.json) · [Inspector settlement](https://github.com/aodl/IC_Widgets/blob/b6252fb8709e268cddfc62f70eb5e2dbd2adc7/docs/prepared-proposal-overview/subnet-instruction-release/production/funding.json)

The Inspector discovery top-up covered a confirmed 5,860,034,721-cycle installation reserve shortfall plus one projected idle day. The ledger block matched the destination derived for Inspector, the recorded account, the fee and the amount. The production sandbox verification then revealed a blocked popup. The Inspector module was retained while the sandbox issue was corrected, then upgraded with this reserve. [Inspector closeout](https://github.com/aodl/IC_Widgets/tree/c879d441cf055bcfbcac6a3c70b195833265936d/docs/prepared-proposal-overview/instruction-discovery-release/sandbox/production)

The Subnet Details top-up covered the **4,506,628,119-cycle** fresh shortfall plus one projected idle day. The funded install gate passed, and the released directory reused supplied evidence for connected Node Details. [Subnet filter closeout](https://github.com/aodl/IC_Widgets/tree/ecae804e1d13952cac898e86db755349d28a76ac/docs/composability/subnet-directory-filter-release/production)

The Inspector Merge top-up covered the **5,876,302,549-cycle** fresh shortfall plus one projected idle day. The exact candidate is live, with a settled rollback margin of **294,174,759,292 cycles**. [Inspector Merge release](composability/merge-shared-topology/inspector/production/README.md)

The subnet creation Inspector top-up covered a 5,872,163,069-cycle fresh shortfall plus one projected idle day. Reviewer passed without a transfer. [Production closeout and settlement](composability/subnet-creation-outcome/release/production/README.md)

The voting-count release top-up and fresh Inspector gates are in the [production closeout](prepared-proposal-overview/voting-count-release/production/README.md).
