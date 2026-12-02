# Effective review evidence production release

[PR #26](https://github.com/aodl/IC_Widgets/pull/26) released on 2 December 2026. Source `1bbc5a6da0b9e4f60f1eccd26c0489337d030d99` and merge `ea3f75075cb1fdd73ae322376a9a5fafe4fe3361` have identical Git trees.

| Component | Installed module SHA-256 | Settled liquid cycles | Observed install-window cycle decrease | Cycles above rollback, freezing and 14 idle days |
| --- | --- | ---: | ---: | ---: |
| Inspector | `4726c0c2232a002fdf83f1807084b627a291df49afb84f039a66f28dcb787cbf` | 665,637,629,058 | 5,675,512,504 | 324,317,462,990 |
| Standalone | `80a2575329392f257dcc96da8d1f4b92196127327632bdf33c667f4cb255d3ad` | 2,442,111,597,766 | 18,634,022,456 | 1,540,748,530,680 |

Inspector passed the immediate gate with 29,994,673,106 cycles above two full prepayments, freezing and 14 idle days. Its install and certified asset checks settled before Standalone began. Both targets retained full rollback reserves. Controllers, settings and certified placements matched the preceding release. Reviewer, Activity, Map, Performance and Network Nexus retained their preceding hashes. All 24 Reviewer observation manifests matched, with Registry checkpoint 4,270 of 65,958, collector disabled and no active lease.

Certified production smoke used retained comparisons and blocked historical source requests. Synthetic enrichment inputs exercised accepted unavailable discovery on #145102 and a rejected conflicting binding on #145091. The smoke preserved the earlier ZIP byte for byte, verified assignment findings and complete, pending and incomplete qualifications, and paired Markdown with the selected map and manifest. The connected comparison reopened at Registry 66,565 with the intended step, then returned to the latest fixture Activity selection. Standalone returned focus to a clear live Proposal ID form.

- [Exact manifest and candidate rehearsal](https://github.com/aodl/IC_Widgets/tree/0c1637ce6c4d7b35dc52451f8052c5eafbfe9975/effective-review-pr26)
- [Production reserve calculation](evidence/preflight-metrics.json), [Inspector installation](evidence/inspector-install.json), [Standalone installation](evidence/standalone-install.json) and [final balances and hashes](evidence/final-metrics.json)
- [Inspector certification](evidence/inspector-cert.json), [Standalone certification](evidence/standalone-cert.json), [saved case smoke](evidence/saved-evidence.json), [connected smoke](evidence/composition.json), [diagnosis-binding verification](evidence/diagnosis-binding.json) and [#145102 archive reconciliation](evidence/reconciliation-145102.json)

If rollback is required, restore the exact PR #25 Standalone package first, then the PR #25 Inspector package, after checking each target's full rollback prepayment, freezing and 14 idle days.
