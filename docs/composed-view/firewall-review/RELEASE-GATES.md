# Coordinated IC Widgets release gate

The exact reviewed Membership and Firewall packages remain the production candidates. No IC Widgets package was rebuilt. The combined Standalone package includes the accepted Membership implementation and can go directly from the current installed module to the final combined module. The Membership-only Standalone remains an extra recovery option. The [package reconciliation](evidence/exact-packages.json) records gzip and uncompressed checksums and immutable paths for all candidates and predecessors.

## Focused Firewall acceptance

The disposable source fixture supplied five Open firewall proposals through the installed reviewer's shared Governance discovery call. Chromium selected and captured 990505 from the discovered list. Its two-rule ReplicaNodes baseline and appended rule exercised one newly listed allowance, one covering allowance already listed and one partial or conflicting overlap with a deny rule. Proposal 990504 updated the same scope. The alternate order failed the initial expected hash check, while applying 990505 and then 990504 matched both hashes. Proposal 990503 captured separately against Global and was excluded from the same-scope dependencies.

The shared discovery coverage was incomplete. The widget checked three of four other discovered proposals against its explicit dependency bound and kept 990501 outside the capture trace. It reported incomplete same-scope discovery. These tests used synthetic proposals and documentation addresses. The separately recorded 145100 replay still used the authentic original-pin evidence, with zero source calls for replay. The result concerns a Registry scope. Effective host reachability remains unknown. [Browser evidence](evidence/dependency-gate.json) · [Dependency screenshot](evidence/firewall-dependencies.png) · [Verified fixture ZIP](evidence/firewall-review-990505.zip)

## Operational readiness

The 1 December 2026 09:11:57 UTC sample confirmed all four expected module hashes, running state, controller authority, certified subnets and applicable settings. Reserved balances were zero. The conservative policy accounts for both full installation and full fallback prepayments, the 30-day freezing reserve, the reviewer liquid floor and another 14 days of idle burn.

| Component | Liquid cycles | Required liquid cycles | Additional cycles required |
| --- | ---: | ---: | ---: |
| Activity | 395,326,036,413 | 640,335,898,712 | 245,009,862,299 |
| Inspector | 395,160,471,223 | 641,311,747,520 | 246,151,276,297 |
| Reviewer | 2,319,298,633,835 | 2,199,622,637,400 | 0 |
| Combined Standalone | 2,538,465,404,757 | 1,684,173,109,516 | 0 |

Activity and Inspector each use 300,005,000,000 cycles per full prepayment under the established provision. Reviewer and Standalone each use 784,628,461,538. The reviewer additionally retains a 50,000,000,000-cycle liquid floor. The prior release recorded observed installation-window balance decreases separately. Those observations can include ordinary use and provide no guarantee about a failed installation. This plan holds both full prepayments and does not rely on spending only the preceding observed amount. [Management status and budget arithmetic](evidence/operational-preflight.json)

## Order and rollback

1. After explicit authorization and fresh preflight, the Reviewer can be upgraded independently. Its Candid change is additive. Verify the installed digest, captured-baseline reads, and unchanged controller and settings values after the installation settles.
2. The combined Standalone can follow the Reviewer on the same funded tranche. Install it once from the current production predecessor. Verify both certified documents, the exact Nexus ancestor on Firewall Review, the ordinary site's framing protection, the recorded replay and Membership library access.
3. Hold the existing Nexus Membership Activity and Inspector upgrades for a separate funding decision under the same policy. After both funded preflights pass, upgrade Inspector, then Activity. Verify the structured queue handoff and the retained case export flow.
4. Keep the separate Network Nexus catalogue candidate at its own review gate. The current host can run throughout IC Widgets verification. Verify the production Firewall route before seeking any authorization to install a catalogue package that exposes it.

Restore only changed components in reverse installed order. The exact current Activity, Inspector, Reviewer and Standalone predecessors come from the [capture-first publication](https://github.com/aodl/IC_Widgets/tree/751884e2d98b33e1199d310fb5b0211864d5cc46/docs/composed-view/durable-review-cases-completion). Restore Standalone before rolling the Reviewer back if both were installed. The [Membership-only Standalone package](https://github.com/aodl/IC_Widgets/blob/cff5c094b94eba9b9dd80f7404eb358ea3ae4e4f/docs/composed-view/membership-reliability/packages/standalone.wasm.gz) is an alternative recovery option and is unnecessary in the forward installation order.

After every attempt, re-read the actual installed digest, settled balance, idle rate and remaining fallback reserve before continuing. Preserve the funded fallback after a failed attempt. If installation encounters IC0209, pause the release, keep the fallback reserve, wait for the rate limit and recheck status before retrying. The disposable reviewer rollback previously encountered this rate limit and succeeded after waiting. A failed install's atomic module behavior provides no cycle-budget guarantee. [IC install behavior](https://docs.internetcomputer.org/references/management-canister/) · [Install-code rate limit](https://docs.internetcomputer.org/references/execution-errors/#install-code-rate-limited)

Production installation, funding and settings actions remain paused.
