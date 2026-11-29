# Reviewer evidence reuse

This candidate changes the existing reviewer and the independent Activity and Membership inspector frontends. The public Network Nexus host, Node Map, Node Performance and standalone frontend remain on their accepted packages. The widget contract and host source are unchanged.

The production starting point was IC Widgets `4bf28a06ceeb4e3e598fbc4d56ab03dc44ff8b95` and Network Nexus `8dc9741bf56f53bae41cb212dac6f267cd01d6ee`. Read-only mainnet status confirmed all seven module hashes recorded in those deployment ledgers on 29 November 2026. No mainnet install, funding or collector operation was performed. [Baseline receipt analysis](evidence/bottlenecks.md)

## Evidence boundaries

- The reviewer keys Registry records by source principal, `get_value` representation, decoder revision, full key and exact requested version. A fresh Registry head is still acquired for a new preview or subnet snapshot. Arbitrary unscoped legacy detail requests never access the shared cache. Contextual detail pages use the caller-bound pin and retain the existing admitted-record graph, validation and retry limits.
- Admission requires a validated source reply at an admitted pin, successful record decoding or a matching Registry `KeyNotPresent` reply. Transient rejects, malformed records, unsupported decodes and corrupt chunks are excluded. The on-demand source represents confirmed missing records as Missing. Stable historical deletion semantics are untouched.
- Each successful assembled record preserves its mutation version and time, value hash, source, original argument and reply hashes and time, and verified chunk identities. Cache use remaps receipt IDs into the receiving request. It leaves the timestamps and hashes intact and marks the receipts as reused. The resolver still deduplicates chunks within each fresh read sequence. The heap cache reuses verified assembled records and does not hold a separate global chunk store.
- The Registry LRU is bounded to 2,048 entries, 4 MiB of accounted record, receipt and index weight, and 64 KiB per entry. Both reused and freshly read evidence count against the existing per-request 384 receipt and 4 MiB logical materialization budgets. The 120-second deadline, 1 MiB result cap, eight-call batch ceiling, single-flight guard, public update and physical source allowances, and 50-billion-cycle liquid floor remain in force.
- One Governance observation can be reused for 120 seconds after its original completion. Admission requires resolved Registry associations and settled pending and voting pagination without operational coverage failures. Unsupported actions still qualify the observation as incomplete. A failed refresh never replaces the retained observation. The observation's provenance includes original timestamps, full receipts, scope and coverage including omitted findings. The retained pending text and reference index are capped at 1 MiB of text and 16,384 references, apart from the existing result and receipt caps.
- The pending and voting scans run in the same bounded batches while maintaining separate sequential cursors. Explicit refresh still acquires new source observations. The inspector projects recent pending evidence against its exact accepted instruction identities and roles. The projection works even when the selected proposal is absent from the scan. Browser-supplied references select a bounded public projection and cannot seed the cache or authorize a comparison.
- The inspector can show a sanitized, attributed earlier Governance statement from the reviewer while the fresh Membership preview runs. This is a display-only query. Proposal text and executable evidence used by the report still come from the accepted live workflow. Final Governance verification remains fresh and after calculation. Contexts are newly authorized on revisit. Calculations are executed again with independently checked context and exact inputs.
- Heap caches reset on upgrades and rollbacks. No stable schema, collector, generic host scheduling or inter-widget authority was added. Optional Performance keeps its exact finite filter, retry and admission behavior.

The additive Candid methods are `subnet_activity_cached` and `observed_proposal_purpose`. Existing `subnet_activity` retains fresh discovery semantics. Optional fields carry the original discovery window, reused receipt marker and per-request accounting. Physical calls and newly acquired bytes exclude reused receipts. The optional counters distinguish record hits, misses, evictions, reused reply bytes and retained weight. [Exact public interface](reviewer.did)

## Disposable measurements

The two exact mainnet-compatible reviewer packages were exercised with the same clearly synthetic 24-subnet source, on the same disposable replica. This benchmark times replicated previews rather than complete browser reports. It includes a replacement, an add, a combined scenario, an untargeted removal and a revisit. The same 91 logical receipts were resolved. [Exact-package and rollback trace](evidence/backend.log)

| Measure | Prior package | Candidate |
| --- | ---: | ---: |
| Physical source calls | 91 | 48 |
| Newly acquired source bytes | 90,826 | 44,550 |
| Record cache hits | 0 | 43 |
| Replica cycles used in batch | 891,959,375 | 602,179,317 |
| Wall time in this run | 7.98 s | 3.50 s |
| Reported Wasm memory after batch | 2,097,152 B | 2,228,224 B |
| Physical calls on the revisit | 9 | 3 |

The first cold preview still took nine calls. An independent caller at the same valid pin reused four records and needed three of the original seven calls. Advancing the synthetic Registry head from version 5 to 6 produced no previous-version hits. Combined proposal orders and the two-subnet removal retained all affected nodes.

A separate Activity fixture recorded seven physical calls and 594 ms cold. A second identity reused the original seven receipts in 107 ms with zero new source calls. Scoped projection took 89 ms with zero new reads, versus 232 ms and three calls for an explicitly fresh projection with equivalent findings. An incomplete recorded refresh retained its original qualification and did not replace the accepted cached overview. After 121 seconds the next request acquired source evidence again. [Activity trace](evidence/evidence-cache-discovery.log)

Historical replay verification covered both combined orders, intermediate states, missing and corrupt chunk evidence, lifecycle change, final verification failure and all five recorded proposals at Registry 66,264. The archived single page continues to show incomplete Governance discovery. The permanent catalogue's encoded fixture replies are unchanged. Its Candid compatibility pin was updated after adding optional fields. [Historical replay trace](evidence/evidence-cache-historical.log)

These are disposable timings on synthetic or recorded evidence. The known production baseline remains 66.42 seconds for cold Activity, 23.40 seconds to proposer purpose and 60.93 seconds to Membership verification. Fresh source acquisition across new pins, cursor-dependent listing, detail dependencies, browser ingress round trips and final Governance verification remain material. A heap miss or a rejected acquisition is possible. The single-flight guard still rejects competing requests with its established retryable condition. No backend metric cache or new request queue was introduced.

## Installation plan for separate approval

Upgrade the reviewer, then Activity and the inspector. Verify each exact installed digest and preserve controllers, settings and existing subnet placements. The reviewer and host remain Fiduciary and both specialist frontends remain European. Use the exact preceding packages for rollback, in reverse order. Leave the compatible newer reviewer running if a frontend rollback is rate limited.

The disposable exact-package rehearsal compared configured collector and Registry status, stable-memory size and controller settings before upgrade and after rollback. The collector remained disabled. This rehearsal used a fresh disposable state with the production storage ceiling. It did not import the nonempty production archive. No state layout changed. During production preflight and after any upgrade or rollback, verify the actual retained observation 24, its evidence, the Registry checkpoint through 4,270, actual stable size, and the absence of a collector lease. [Current reviewer and rollback gzip](../activity-86110949/reviewer.wasm.gz) · [Current widget packages](https://github.com/aodl/IC_Widgets/tree/9c650b1e816c9fee14ec847ef52943685f3577c1/docs/composed-view/reviewer-experience-20261128)

The read-only balance sample was 2.711 trillion cycles for the reviewer, 354.542 billion for Activity and 353.665 billion for the inspector. Reported reviewer idle burn was 12.547 billion per day. Using the previously verified 34-node schedule and 300-billion install instruction cap gives approximately 784.63 billion cycles for a reviewer install prepayment. Reserving a 30-day freeze estimate plus two such prepayments leaves approximately 765 billion cycles at the sampled reviewer balance, before traffic, storage reservation and actual installation charges. The two widget balances leave roughly 26–27 billion cycles after their estimated freezing reserves and one 300.005-billion install prepayment. Recheck actual liquid balances and net install and fallback costs at approval time. The benchmark grew Wasm memory by 128 KiB, equivalent to about 8.8 million cycles per idle day at the published Fiduciary storage tariff if sustained. Actual traffic, retained observations and Wasm heap high water determine operating costs. [ICP cycle prices](https://docs.internetcomputer.org/references/cycle-costs/) · [Install instruction limits](https://docs.internetcomputer.org/references/resource-limits/)

The bounded post-approval walkthrough should compare a cold Activity load, a second browser, one eligible fresh proposal, a distinct same-pin review when available and the first review again. Check exact map and Performance identities, fresh Governance verification and the exported receipts. Record physical calls, logical receipts, source bytes, cache occupancy, cycles and user-visible timings. Keep the standalone catalogue and existing dashboard independently accessible.

## Packages and verification

The install artifact SHA-256 is the digest of the gzip the IC installs. The uncompressed Wasm has its own digest and size. [Exact packages and manifest](manifest.json)

Two independent clean source archives with identical production build inputs produced byte-identical reviewer, Activity and inspector Wasms and gzip files. The public interface extraction also matched. The final source archive used `916fbfb77b0250ad9f61e4e73c1ae511a485cb68`. The earlier clean archive was taken before verification-only edits, and those edits did not affect production build inputs. The replay-only reset export is absent from the production reviewer. [Build commands](evidence/build-copy.sh) · [Archive A digests](evidence/build-archive-A.sha256) · [Archive B digests](evidence/build-archive-B.sha256)

The Activity and inspector rehearsal installed the preceding exact packages, upgraded to the exact candidate packages and restored the preceding hashes. The disposable gateway verified certified responses after upgrade and after rollback, including raw-host refusals. The production-candidate packages were served as assets during this check. The full cross-origin interaction used separately built disposable profiles with fixture origins. [Widget install and gateway evidence](evidence/widget-rehearsal/)

The runtime revision passed the hosted verification workflow, including formatting, Clippy, the reviewer suite, the historical corpus, generated bindings and the production bundle gate. The local final backend run passed all six on-demand scenarios and the local JavaScript suite passed all 43 tests. [Hosted CI](https://github.com/aodl/IC_Widgets/actions/runs/46218587387) · [Backend test trace](evidence/backend.log) · [Web tests](evidence/web-tests.log)

The certified standalone catalogue pass exercised all 45 routes and their supported workflows, with zero live reviewer calls and zero outside requests. The separate committed historical backend suite replayed the recorded proposal burst with its original incomplete Governance boundary. [Catalogue verification](evidence/catalogue-gateway.json) · [Catalogue browser trace](evidence/catalogue-browser.log) · [Recorded burst](evidence/recorded-burst-navigator.png)

A reused disposable replica eventually exhausted its unchanged public source allowance during repeated browser runs. The inspector surfaced the allowance error. The bounded rerun used a fresh fixture reviewer. The production allowance still charges a public update on cache hits. At seven Membership updates per proposal, 23 reviews can take 161 updates before supporting work. The global update bucket starts at 96 and refills by one per 30 seconds. This limits how quickly even a warm analyst can process a full burst, particularly with concurrent users. The candidate preserves the protection and cuts physical source use instead of changing admission. [Observed allowance error](evidence/budget-exhaustion.log)

The gateway harness now waits for the next saved dashboard revision before inspecting persistent storage. The test-only revision is `bc479c01ae33ae65d9bad444051906279938f964`. It leaves the three packaged runtimes unchanged. [Final test revision CI](https://github.com/aodl/IC_Widgets/actions/runs/46219470972)

The focused certified composition run kept the Activity timestamp across a warm reload and a reload with Activity browser storage cleared. Browser-local restoration emitted no reviewer ingress. The cleared-storage case used one cached reviewer update and zero physical source calls. The recorded 144954 comparison rendered all 41 related nodes and exported the verified Markdown and map. The ZIP identifies three reused Registry receipts and the separate Governance verification. Both the screenshot and the ZIP identify the fixture clearly. [Composed gateway evidence](evidence/composed-gateway.json) · [Desktop walkthrough](evidence/measured-review.png) · [Mobile map](evidence/activity-map-mobile.png) · [Sample review ZIP](evidence/measured-review.zip)

| Disposable Chromium measurement | Elapsed |
| --- | ---: |
| Cold Activity | 1.62 s |
| Browser-local warm restore | 1.01 s |
| Reviewer-held restore after clearing browser Activity storage | 1.94 s |
| Attributed purpose from selection | 0.71 s |
| Verified report ready from selection | 4.00 s |

The measurement includes gateway and Chromium work. The fast fixture preview supplied the purpose first in this timing run. The separately tested earlier statement is useful when live preview acquisition is slower. The measured run exercised no unauthorized requests.

The extended disposable browser runs separately exercised the 144940 seven-related-node and five-proposed-node filters, current-subnet inspection, narrow map rendering, clipboard and downloads. A single uninterrupted run of that extended script did not finish. One run hit an asynchronous save assertion in the harness, which now waits for persistence. Another hit the existing source allowance during repeated review work. The verified focused composition and catalogue runs above covered the optimized path, with the longer live-navigation rehearsal still unqualified. The mainnet latency comparison and actual retained-state checks remain part of the separately authorized production smoke test.
