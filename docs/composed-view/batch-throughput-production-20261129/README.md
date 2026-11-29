# Batch-throughput production release

On 29 November 2026, IC Widgets upgraded the existing shared reviewer and Membership Inspector with the exact approved gzip packages. The other five production modules kept their previous digests. No rollback was required. [Certified Network Nexus application](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/) · [Standalone test catalogue](https://s45ab-wiaaa-aaaar-qcifq-cai.icp.net/test-cases)

- Runtime and hosted verification revision `ce3c11569bf2ad312139f286cbb1d52376ceda0b`. [Passing hosted CI](https://github.com/aodl/IC_Widgets/actions/runs/46256055537)
- Artifact publication `754b69db36be3d6969626ba9ae9f27e8fc214d57`. [Exact candidate and manifest](../../release-candidates/reviewer-batch-throughput/)
- [PR #14](https://github.com/aodl/IC_Widgets/pull/14) merged at `db61cd0d1a99c6436cda953ea39b6b275ad42bf7`. Its merged tree matched the artifact publication tree. Network Nexus source was unaffected.

## Preflight and installation

The two candidate and rollback packages matched both their gzip and uncompressed manifests. All seven canister IDs, controllers, settings, module digests and certified placements matched the preceding production record. Registry records confirmed a 34-node Fiduciary subnet and a 13-node European application subnet. Authenticated state sizes were below the 750 GiB storage-reservation threshold. Full installation prepayment estimates were 784,628,461,538 and 300,005,000,000 cycles respectively. The preflight included 30 days of freezing reserve, the full fallback prepayment and a projected storage-growth allowance. The inspector had **14.26** additional estimated idle days and **242,593,837** cycles above the 14-day gate. The reviewer had **637,676,441,622** cycles beyond both full install prepayments, projected freezing and the 50-billion-cycle public floor. The deployment account showed zero ICP. [Preflight calculations](evidence/preflight.json) · [Subnet metrics](evidence/subnet-metrics.json) · [IC instruction limits](https://docs.internetcomputer.org/references/resource-limits/) · [IC cycle costs](https://docs.internetcomputer.org/references/cycle-costs/)

| Canister | Installation window UTC | Gzip bytes | Observed installed SHA-256 |
| --- | --- | ---: | --- |
| Shared reviewer `s34gv-3qaaa-aaaar-qcifa-cai` | 13:25:10–13:25:16 | 1,016,836 | `7021654e151f8a1af9fc0381ae7121b67f3100d4830351ee66e668c40c45cd72` |
| Membership Inspector `mepoc-vyaaa-aaaas-am2cq-cai` | 13:28:56–13:28:58 | 730,387 | `db7930aa3953fe240c8fb140b74518a83ecb1028dfedba0b016bbf726e63bf67` |

After the reviewer upgrade and before the inspector upgrade, the preceding inspector completed an actual verified review of #145052 using all seven original Membership updates. The new inspector's HTML, content-hashed JavaScript and CSS matched the approved Wasm under HTTP certification version 2. The exact framing rule remained pinned to the Network Nexus host and its raw origin returned 403. The standalone application, catalogue and direct 144954 case remained certified and accessible. The final identity, controller, setting and placement comparisons matched preflight, and Network Nexus, Activity, map, Performance and standalone digests were unchanged. [Compatibility trace](evidence/preceding-inspector.json) · [Certified inspector assets](evidence/install/nx_inspector.gateway.json) · [Standalone certification](evidence/standalone-gateway.json) · [Final status and placement](evidence/production-status.json)

The preflight, immediate post-reviewer upgrade and final retained-state checks agreed. The reviewer preserved all 24 observation manifests and 151,060,480 stable bytes. Previously sampled raw evidence for observations 14 and 23 remained 7,267 bytes each with identical hashes. Observation 24 was still valid and its raw body was already unavailable before installation. Registry ingestion remained paused at 4,270 with fixed target 65,958, 547 retained mutations and no published version. The collector remained disabled and reported no active lease or in-flight collection. [Retained state](evidence/retained/)

## Mainnet walkthrough

The optimized browser began after the preceding observation expired naturally. Activity showed initial feedback after **3.18 s** and a populated queue after **52.10 s**, with 17 new reads and one reused Registry receipt. It showed 23 distinct observed Membership proposals across 23 affected subnets at Registry 66,286. Voting pagination completed within the observed scope and pending-interaction coverage remained incomplete due to 27 unsupported actions. Reloading with the browser's observation took **3.19 s** and made zero reviewer requests. Both supporting cross-proposal updates reused all 18 receipts with zero new source reads and the original observation windows. An independent shared-arrival restoration was not retimed. [Activity and reviewer trace](evidence/smoke.json) · [Loading arrival](evidence/arrival.png) · [Populated queue](evidence/queue.png)

| Operation | #145052 after compatibility check | #145053 distinct review | #145052 revisit |
| --- | ---: | ---: | ---: |
| Proposal identity | 0.62 s | 0.10 s | 0.09 s |
| Source-observed purpose | 1.58 s | 0.33 s | 0.32 s |
| Preview ingress to certified response | 14.55 s | 20.43 s | 9.12 s |
| Execution ingress to certified response | 9.75 s | 26.79 s | 9.23 s |
| Verified report readiness | **24.70 s** | **47.35 s** | **18.47 s** |
| Final Governance observation UTC | 13:31:09.458 | 13:32:01.351 | 13:32:28.898 |
| Membership updates | 2 | 2 | 2 |
| Physical Membership source reads | 5 | 54 | 5 |
| Logical Membership receipts | 60 | 67 | 60 |
| Newly acquired reply bytes | 24,566 | 32,355 | 24,566 |
| Reused reply bytes | 9,862 | 4,697 | 9,862 |
| Registry record hits / misses | 55 / 0 | 13 / 49 | 55 / 0 |
| Related node identities | 15 | 16 | 15 |

All three reviews used the naturally current Registry pin, **66,286**, and a fresh final Governance check. The compatibility review warmed the first proposal’s graph. The distinct review reused seven exact records seen in the earlier reviewed scope. The revisit reused 55 receipts with the same items, sources, original timestamps and hashes. Its previous summary appeared in **109 ms** before fresh verification finished. Registry-cache weight reached 84,571 bytes and observed Membership evictions were zero. Each review issued one purpose query separately from updates. The first and distinct reviews each issued one support update and one Performance update, while the revisit reused those accepted results without further updates. Performance offered seven native sample choices in each scope. There was no observed contention or admission failure during this walkthrough. [Per-review accounting and signed times](evidence/workflow-accounting.json)

On the preceding release, #145053 was ready in 49.92 s and the five-read revisit of #145052 was ready in 25.46 s. The current timings are individual mainnet observations across different windows. The 24.70 s first optimized review followed an intentional compatibility check, so the earlier 52.05 s first-review observation does not provide a comparable cold baseline. Certified request spans include network and polling time. The replicated spans were 11.81/7.70 s for preview/execution on the first review, 17.48/23.13 s on the distinct review and 7.90/6.30 s on revisit. These spans include canister and source settlement work. They do not isolate individual source-call latency or per-request cycle costs. Fresh source settlement continues to dominate the distinct review.

The browser verified exact input digests, executable payload hashes, record-stamp receipt references, membership and related-node identities and matching map and finite Performance scopes, including removed nodes. All three ZIPs passed integrity checks. The first clipboard copy matched the downloaded Markdown byte for byte. Returning to the first proposal restored the note. Reselecting the active view and editing and saving its presentation preserved the current frames and accepted review. These changes restarted neither Membership nor Activity. The browser allowlist recorded zero unauthorized requests. The screenshots show that the preview and purpose appear before final verification. The map waits for the verified evidence, and the report editor opens low enough in the inspector pane that part of the proposer statement scrolls out of view while the map remains visible. [Execution in progress](evidence/execution-loading.png) · [Verified review and map](evidence/live-desktop.png) · [Report editor](evidence/report-editor.png) · [First ZIP](evidence/first-proposal.zip) · [Distinct ZIP](evidence/distinct-proposal.zip) · [Revisit ZIP](evidence/revisited-proposal.zip)

## Cycles and operating margin

| Canister | Before install | After install | Observed window decrease | Final liquid cycles | Estimated freezing | Full fallback prepayment |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Reviewer | 2,650,513,134,103 | 2,607,675,478,319 | 42,837,655,784 | 2,599,471,624,597 | 377,003,395,260 | 784,628,461,538 |
| Membership Inspector | 347,776,029,482 | 342,317,343,864 | 5,458,685,618 | 342,312,946,008 | 27,896,546,910 | 300,005,000,000 |

The installation windows include idle burn and concurrent work. Final status reported no reserved cycles. At observed idle burn, after freezing and fallback provision, the reviewer had 114.42 additional days, or about 110.44 days after also setting aside the public floor. The inspector had 15.50 additional days. Review all four European widget balances by **30 November 2026**, ahead of the inspector's estimated 14-day margin crossing around 1 December UTC. No funding was converted or transferred and no immediate manual action was required. Disposable infrastructure and browser sessions were stopped. [Final balances, idle rates and headroom](evidence/production-status.json)
