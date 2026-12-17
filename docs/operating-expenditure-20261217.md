# Current phase expenditure

The 17 December phase allowance is **0.75 ICP including fees** for qualified releases and finite supervised experiments on existing canisters. Start each top-up with a fresh authenticated reserve gate, certificate-verified conversion and ledger fee, and current codex_local balance. A failed or ambiguous transfer must be reconciled before another transfer.

| Work | Verified ledger block | Cycles credited | Debit including fee | Cumulative debit |
| --- | ---: | ---: | ---: | ---: |
| Combined Subnet Details release | 41108461 | 293,886,370,226 | 0.26376981 ICP | 0.26376981 ICP |
| Inspector instruction release | 41108495 | 7,279,882,856 | 0.00664548 ICP | 0.27041529 ICP |
| Inspector discovery links reserve | 41108732 | 6,875,471,704 | 0.00630306 ICP | 0.27671835 ICP |

**Remaining allowance is 0.47328165 ICP.** The observed codex_local balance was **5.95790579 ICP** after settlement. Reviewer had sufficient reserves for the combined upgrade without funding. The intermediate Subnet Details package was skipped. No pilot transfer has been made. [Subnet settlement](https://github.com/aodl/IC_Widgets/blob/c81dec64d6fba465ed71f24d0279365dbad27a2e/docs/composability/subnet-exploration-release/production/funding.json) · [Inspector settlement](https://github.com/aodl/IC_Widgets/blob/b6252fb8709e268cddfc62f70eb5e2dbd2adc7/docs/prepared-proposal-overview/subnet-instruction-release/production/funding.json)

The Inspector discovery top-up covered a confirmed 5,860,034,721-cycle installation reserve shortfall plus one projected idle day. The ledger block matched the destination derived for Inspector, the recorded account, the fee and the amount. The production sandbox verification then revealed a blocked popup. The Inspector module was retained while its candidate was corrected. The credited cycles remain with Inspector for its verified next upgrade. [Inspector discovery PR](https://github.com/aodl/IC_Widgets/pull/58)
