# Reviewer experience production release

The exact reviewer-experience packages were installed on 29 November 2026. The [certified Network Nexus application](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/) and the [standalone IC Widgets catalogue](https://s45ab-wiaaa-aaaar-qcifq-cai.icp.net/test-cases) are publicly accessible.

- IC Widgets runtime `523074f81e1d3630574217ddad72570efa84503c`
- Network Nexus runtime `7cd98067e92573e02b0c46846f638950c872dd84`
- [Exact release packages, manifest and reproducibility evidence](https://github.com/aodl/IC_Widgets/tree/9c650b1e816c9fee14ec847ef52943685f3577c1/docs/composed-view/reviewer-experience-20261128)
- [Preceding exact rollback packages](https://github.com/aodl/IC_Widgets/tree/580d94288909518ecf8c62294cd1b5e5f0c58dca/docs/composed-view/first-hosted-install-candidate)

Production preflight confirmed the previous module hashes, both controller sets as applicable, the existing settings, the certified subnet assignments and sufficient install and fallback prepayment. The host's pre-install estimate was 13.87 additional idle days above the freezing reserve and full fallback prepayment. The owner waived the 14-day minimum before installation and separately authorized applying the deployment account's remaining ICP to the host.

## Installation and operating reserves

| Canister | Upgrade window UTC | Gzip bytes | Installed SHA-256 |
| --- | --- | ---: | --- |
| [Subnet Activity](https://mdoiw-yaaaa-aaaas-am2ca-cai.icp.net/embed) | 02:27:06–02:27:09 | 529,250 | `1ad34f8eb5d0e334fc0d75240b5fc72c61392e3420d1a659a00653dde21f48e1` |
| [Membership inspector](https://mepoc-vyaaa-aaaas-am2cq-cai.icp.net/embed) | 02:27:12–02:27:16 | 729,566 | `94c08ebb009f758243bbdc5820b7ec5dd673ddb9512526f41b5c2e10b76c9787` |
| [Performance](https://mkndk-oiaaa-aaaas-am2dq-cai.icp.net/embed) | 02:27:19–02:27:22 | 729,564 | `7b76ac8a34fd6975404d06cb8508fde0cea7f506af8d3870020135388eea8958` |
| [Network Nexus](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/) | 02:27:25–02:27:29 | 448,007 | `dc7849cef29461b8d2daf96026c3ac4af73090b6c2354046a715ae5e9699c1fe` |

| Canister | Balance before install | Balance after install | Observed window decrease | Final observed balance | Reported idle/day | Estimated freezing reserve | Fallback prepayment | Additional idle days |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `nx_activity` | 359,572,637,002 | 354,555,087,590 | 5,017,549,412 | 354,551,128,440 | 916,364,848 | 27,490,945,440 | 300,005,000,000 | 29.52 |
| `nx_inspector` | 359,134,530,554 | 353,678,099,374 | 5,456,431,180 | 353,674,110,564 | 929,854,111 | 27,895,623,330 | 300,005,000,000 | 27.72 |
| `nx_performance` | 359,134,530,583 | 353,677,898,972 | 5,456,631,611 | 353,674,114,643 | 929,854,060 | 27,895,621,800 | 300,005,000,000 | 27.72 |
| `nx_host` | 901,434,122,003 | 888,934,734,601 | 12,499,387,402 | 2,352,927,424,052 | 2,378,081,089 | 71,342,432,670 | 784,628,461,538 | 629.48 |

Balances and daily idle burn are status observations. The window decrease includes activity during the installation window. Extra idle days assume current idle burn, a 30-day freezing reserve and one full fallback prepayment. Actual traffic reduces the available margin. Review European widget funding by **13 December 2026** and reassess the Fiduciary host on **28 February 2027** with usage history.

The host top-up spent **1.04289269 ICP** plus **0.00010000 ICP** in the ledger fee. Ledger block **40779578** credited **1,464,012,758,222 cycles** to the host, leaving **0.00000000 ICP** in the deployment account. The first attempt was rejected on fee validation and the balance was unchanged before the successful transfer. [Funding observations](evidence/funding/)

IC HTTP certificate version 2 verification covered the upgraded HTML, JavaScript, CSS and host catalogue. Certified bytes and the installed packages agreed. The raw-host checks returned HTTP 403 for the upgraded canisters. The verified standalone responses included the catalogue route and recorded 144954 direct link. [Gateway evidence](evidence/install/) · [Standalone certificate evidence](evidence/standalone-gateway.json)

All seven production canisters retained their IDs, controllers and settings. The host remained on the Fiduciary subnet and all four independent widgets remained on the European subnet. The IC Node Map, reviewer and standalone frontend retained their exact installed hashes. Reviewer's collection and Registry status responses were byte-identical before and after. The collector remains disabled with an empty in-flight lease, observation 24, and Registry ingestion through 4,270. No rollback was required and no disposable replicas or temporary services remained running. [Placement](evidence/placement.json) · [Final status and settings](evidence/installed.json) · [Reviewer state](evidence/final/)

## Live workflow

A cold browser automatically loaded the queue. It showed 23 Membership proposals across 23 confirmed affected subnets at Registry 66,282. Voting discovery completed pagination, but cross-proposal coverage remained incomplete because 27 pending actions were unsupported. The observation retained its original Governance timestamp on warm arrival.

Proposal **145052** was eligible when checked. The verified comparison kept 13 members after two removals and two additions. The inspector attributed the provider-offboarding explanation to the proposer. The map showed all 15 related nodes and the actual Performance calls requested those same exact 15 identities. Manual retry issued one metric request and returned seven native sample choices. Assignment outside the target subnet remained unverified. The downloaded ZIP passed integrity checks and its Markdown matched the actual clipboard contents, including the reviewer draft. Active-view reselection, entering and leaving Edit, changing layouts and saving retained all four frame instances, the observation and the draft. These operations issued zero reviewer calls. The saved layout reopened after reload. The browser allowlist registered zero unauthorized requests.

| Production browser measurement | Elapsed |
| --- | ---: |
| Immediate useful feedback from cold navigation | 2.67 s |
| Cold Activity visible | 66.42 s |
| Warm retained queue visible | 1.92 s |
| Proposal identity after selection | 0.15 s |
| Attributed proposer purpose after selection | 23.40 s |
| Accepted calculation and final verification visible | 60.93 s |
| Verified report ready | 60.94 s |
| Initial Performance settlement from selection | 87.99 s |
| Explicit Performance retry | 4.43 s |

Browser timings include setup, transport and rendering. Calculation completion and final verification were measured as a single visible state. Cold Activity emitted one reviewer update and admitted 19 source reads. The selected review used seven Membership reviewer updates and its ZIP records 60 Membership, Registry and final-verification source receipts. Supporting cross-proposal checks made one separate Activity request. Performance made one initial request and one explicit retry. Warm queue restoration and presentation changes made zero reviewer calls. Earlier live observations of about 80 seconds for discovery and 52–53 seconds for Membership came from other proposals. The fresh figures are individual observations and still show substantial source-acquisition latency.

This bounded smoke reviewed one live proposal. Next/Previous and verified restoration after reselecting a prior proposal were not retimed on mainnet. The [candidate gateway evidence](https://github.com/aodl/IC_Widgets/tree/9c650b1e816c9fee14ec847ef52943685f3577c1/docs/composed-view/reviewer-experience-20261128/evidence) covers deterministic cases. [Browser trace](evidence/smoke.json) · [Cold arrival](evidence/cold-arrival.png) · [Warm queue](evidence/warm-queue.png) · [Desktop review](evidence/live-desktop.png) · [Report editor](evidence/report-editor.png) · [Verified review ZIP](evidence/live-review.zip)

## Open the new prepared layout

A fresh browser opens the three-column prepared dashboard. A returning browser retains its saved workspace and layout. To try the updated example as a separate dashboard, download [the prepared NNS review configuration](prepared-nns-review.json), open **Edit dashboard → Import dashboard**, select the file and click **Save dashboard**. The import retains the existing dashboard and creates a new local dashboard ID. A separate browser check also observed that a presentation-only change preserved an unchanged declared input without sending another configure message. [Returning-workspace verification](evidence/returning.json)

## Repository lineage

For IC Widgets, published candidate `9c650b1e816c9fee14ec847ef52943685f3577c1` and the first hosted production record `c1b437eadc7a73076ccc4c5caafd30b0f3c7535e` were joined in `83c20ea3e324bcd6bf5debecc16e5000351ac66c`. For Network Nexus, candidate publication `799ba2a041b8a93d3efa46f7bfec4411f54bae1b` and first hosted production record `c058ee4cca2bd611770c528057689362619a459f` were joined in `a0c43c5fd1ed9dbde47e1866dd1d55fcec893666`. The integration preserved the exact runtime trees outside documentation and did not rebuild the installed packages.

At 390 CSS pixels, the host's jump control scrolled to the inspector, which rendered its waiting state. This narrow rerun blocked reviewer calls to avoid repeating discovery. The populated narrow review remains covered by the disposable walkthrough. [Production mobile navigation](evidence/mobile-navigation.png)
