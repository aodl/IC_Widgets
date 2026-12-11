# Prepared proposal overview production checkpoint

The three frozen candidates are installed and the service is paused. The settled Reviewer reserve supports the proposed two-hour pilot without another transfer. Activation and release closeout remain separate decisions.

[Open Network Nexus](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/) · [Product evaluation, downloadable preview and facilitated guide](../product-evaluation/README.md) · [Pre-funding decision packet and focused qualification](decision/README.md) · [Exact candidate and predecessor ledger](../product-evaluation/manifest.json)

## Installation and resources

The release checked the gzip and raw Wasm hashes against the frozen manifest. Fresh preflight gates passed before each dispatch. Reviewer was stopped and drained before replacement. All three management upgrades succeeded and their expected module identities were confirmed in repeated management reads and certified state. No rollback was needed.

| Component | Installed gzip SHA-256 | Installation confirmed UTC, 11 Dec 2026 | Pre-install liquid cycles | Install-window debit | Settled liquid cycles at 16:53 UTC | Margin above protection |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| [Reviewer](evidence/reviewer-installation.json) | `abee98d1edbc69c3e0d4ae6956a96d38346c9dc7318464a8561a6e0af04a7054` | 16:48:02 | 2,423,111,891,533 | 62,832,769,587 | 2,358,816,298,453 | 730,794,281,840 |
| [Inspector](evidence/inspector-installation.json) | `7a249a9422299e1359290ec60493f6439e9493bda477bde81e1a8536da756436` | 16:48:43 | 653,370,742,390 | 6,804,344,731 | 646,563,365,945 | 296,254,407,672 |
| [Network Nexus](evidence/nexus-installation.json) | `e5b89458a6d2d2f188c9cac03c6b3caf8ff8200eca75bd7f1121e640679ac01a` | 16:49:59 | 2,210,355,653,544 | 12,542,184,938 | 2,197,808,568,197 | 1,291,650,451,646 |

The install-window debit is the change between the dispatch balance and the third running observation of the installed module. It includes other burn during that window. The later settled sample includes subsequent idle and legitimate foreground traffic. Reviewer stable allocation grew from 176,226,304 to 184,614,912 bytes within its 16 MiB allowance. Reserved cycles were zero for all targets. Management settings and controller sets remained unchanged. Certified placement matched all eight observations, and the installed bytes of Standalone, Activity, Map, Performance and Jupiter matched their preflight identities. [Settled gates](evidence/settled-gates.json) · [Certified placement](evidence/settled-certified-placement.json) · [ICP tariffs](https://docs.internetcomputer.org/references/cycle-costs/#cost-table)

The legacy collector is disabled with no in-flight lease. Its retained observation counter and usage match the preceding checkpoint. The certified prepared catalogue reports **Paused**, zero scheduled jobs and source calls, and no active pilot. [Collector status](evidence/reviewer-collector-status.json) · [Certified Reviewer read](evidence/final-reviewer-certified.json)

## Funding

| Destination | ICP converted | Actual cycles received | Ledger block |
| --- | ---: | ---: | ---: |
| Reviewer | 0.08899173 | 100,071,200,385 | 41049839 |
| Inspector | 0.00444959 | 5,003,563,955 | 41049841 |

Total expenditure from the authorized default account was **0.09364132 ICP**, including two fees of 0.00010000 ICP. The pre-transfer quote was 1.1237 XDR per ICP and the credited amounts imply a settlement rate of 1.1245 XDR per ICP. The post-transfer ledger balance was **3.40690601 ICP**. Nexus required no top-up. [Funding receipts](evidence/funding.json) · [CMC conversion](https://docs.internetcomputer.org/references/system-canisters/#cycles-minting-canister-cmc)

## Production smoke

- Verified certificate v2 for Nexus and Inspector, including the overview, catalogue, exact Inspector frame ancestor, and hashed assets. The unchanged Standalone and Firewall routes also passed. [Nexus](evidence/nexus-certified.json) · [Inspector](evidence/inspector-certified.json) · [Standalone](evidence/standalone-certified.json)
- Chromium showed the reading-first paused overview and keyboard access to Workspace. Activity, the connected Membership inspector, Map and Performance established independent sessions. The embedded Inspector follows a proposal selected in **Subnet Activity**. Manual proposal-ID entry is available in **Standalone**. This clarifies the form fixture used in the earlier product check. [Mobile](evidence/mobile-opening.png) · [Desktop](evidence/desktop-opening.png) · [Browser checks](evidence/browser-smoke.json)
- Historical Split opened at Registry 66,961, with two 13-member result maps and a ZIP matching the visible Markdown. Its ZIP SHA-256 matches the published historical evaluation ZIP. Recorded Merge opened at Registry 67,096, preserved ten overlap findings and generated three distinctly identified maps in its ZIP. [New subnet](evidence/retained-split-new.png) · [Remaining subnet](evidence/retained-split-remaining.png) · [Merge manifest](evidence/retained-merge-manifest.json) · [Publication checksums](evidence/smoke-packages.sha256)

The passing retained-case walkthrough blocked browser ingress and did not submit an individual live review. An earlier pass submitted one ordinary Activity discovery before a browser assertion timed out. The exact-package fixture qualification covers successful on-demand workflows with the frozen Reviewer. Production prepared results and human comprehension will be exercised in the attended pilot.

## Pilot readiness

The settled Reviewer balance covers the full **1,628,022,016,613-cycle** rollback and operating reserve, including freezing, fourteen additional idle days, seven practical days and the public-service floor. Above that reserve, **730,794,281,840 cycles** are available. A **500-billion-cycle accounted allowance**, **1,296,394,698 cycles** of projected two-hour idle burn, and **100 billion cycles** of foreground contingency leave **129,497,887,142 cycles** spare. No follow-up funding was needed. [Pilot calculation](evidence/pilot.json)

On separate activation authorization, refresh the gate and use at most **7,200 seconds**, **500 billion accounted cycles** and **eight entries**. Follow the attended sampling and pause criteria in the [decision packet](decision/README.md#attended-pilot). For rollback, restore only changed components in reverse order **Nexus → Inspector → Reviewer**, pausing Reviewer and draining it before replacement. [Exact predecessors](../product-evaluation/manifest.json)
