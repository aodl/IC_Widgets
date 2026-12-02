# Active review production release

[PR #25](https://github.com/aodl/IC_Widgets/pull/25) released on 2 December 2026. Source `5eae14f2428d0e5886fedc0e8992581ee7766f62` and merge `4baf8a6c194506363cd4892b71ee0f50e3dcb17a` have identical Git trees.

| Component | Installed module SHA-256 | Settled liquid cycles | Observed install-window cycle decrease | Cycles above rollback, freezing and 14 idle days |
| --- | --- | ---: | ---: | ---: |
| Inspector | `d6a1c3c32154575049eda472a8416de8140f300f14a0d831cdc5a5d89d5119b8` | 671,410,211,818 | 5,670,776,539 | 330,092,442,386 |
| Standalone | `641bfa655b9c4fa222a0e71e9392c266c55f9169fb0582bb0f2ca6f1efc6482d` | 2,461,019,129,020 | 18,614,736,255 | 1,559,666,149,022 |

Inspector settled and passed certified asset verification before Standalone began. Immediate Inspector headroom was 35,763,430,737 cycles above full installation and fallback prepayments, freezing and 14 idle days. Both installations settled above their full rollback requirements. The release preserved controllers, management settings and certified placements. All 24 Reviewer observation manifests were preserved, with Registry checkpoint 4,270 of 65,958, collector disabled and no active lease. Reviewer, Activity, Map, Performance and Network Nexus host retained their sampled module hashes.

Production Inspector reopened the combined retained Boundary comparison at its original pin and selected step. The saved editor and connected map persisted through a fixture Activity selection change. Returning to live review restored that selection. Standalone returned focus to the Proposal ID field, restored the draft on reopening #145102 and retrieved an earlier prepared ZIP byte for byte. Direct PNG matched its package image. Historical before-state requests were blocked during the replay checks.

- [Exact package manifest](evidence/manifest.json) and [candidate rollback rehearsal](https://github.com/aodl/IC_Widgets/tree/1bd1fddf4fa002e88203f0fc4fd98c5b92579adf/active-review-pr25)
- [Fresh reserve calculation](evidence/preflight-metrics.json), [Inspector installation](evidence/inspector-install.json), [Standalone installation](evidence/standalone-install.json) and [settled balances](evidence/final-metrics.json)
- [Inspector certification](evidence/inspector-cert.json), [Standalone certification](evidence/standalone-cert.json), [connected production smoke](evidence/composition.json) and [Standalone production smoke](evidence/transitions.json)
- [Task-only walkthrough](evidence/acceptance-walkthrough-notes.md), [walkthrough measurements](evidence/acceptance-unaided-visible-walkthrough.json), [asynchronous transition integrity](evidence/acceptance-transitions.json) and [connected transition integrity](evidence/acceptance-composition.json)

If rollback is required, restore the exact PR #24 Standalone package first, then the PR #24 Inspector package. Recheck each target's full rollback prepayment, freezing and 14 idle days immediately before restoration.
