# Node Details qualification

Node Details uses the existing IC Widgets frontend build with `IC_WIDGET_EMBED_VIEW=node`. Its root is usable directly. The same certified asset can be framed by the configured exact Nexus host through `/embed`. Subnet Details keeps its existing local card and can also publish the selected node to a separately mounted Node Details widget. Prepared Membership uses the same card for its retained evidence.

## Contracts and acquisition

The narrow `urn:ic-widgets:node-evidence` major 1 projection contains one node, registration state, registered properties, a Registry pin, an evidence revision, an observation clock when supplied, and explicit consensus and API Boundary observations. The receiving widget validates the envelope, revision, scope, identities, sizes and coverage counts. Clearing or superseding a selection removes the old card. Hypothetical roster membership supplies no observed assignment. An incoming connected value only selects presentation.

For a connected Subnet instance, add a `node` output of this profile alongside the existing `scene` and `filter` outputs, and set its configuration value to `{"nodeDetails":1}` under version 1. Bind `node` to the matching Node Details input. The output is opt-in because the existing Nexus contract rejects a batch with any undeclared port. Older Subnet definitions still publish their established two outputs. The disposable runner contains the complete working catalogue and bindings.

The explicit entity lookup reads a current head, resolves the finite requested node set through `RegistryGraph`, reads applicable Boundary roles and checks available exact-pin consensus evidence in the existing resolver cache. The public API admits up to four distinct IDs through the existing Reviewer foreground guard. A separate explicit check can fill missing listed consensus coverage at the card's pin, provided it remains the current head. There is no public historical lookup or cache invalidation. A positive role can be shown with partial coverage. Unassigned requires registration, complete listed consensus coverage and authoritative absence of the Boundary role. Unavailable records preserve uncertainty. Conflicting observations remain visible.

## Assignment cost on a 34-node disposable subnet

The latency profile used controlled 2.8-second head and 2.9-second record delays. The replica used its real 34-node call prices. These are disposable observations, with synthetic source data and pricing matched to the measured production subnet size.

| Case | Coverage | Physical requests | Reused receipts | Virtual elapsed | Source prepayment peak | Observed drawdown peak | Settled decrease |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Independent lookup, cold | Cached scope unavailable | 3 | 0 | 9.75 s | 110.114 B | 110.161 B | 70.786 M |
| 127 subnets, single candidate, cold full check | 127 / 127 | 129 | 2 | 58.50 s | 880.914 B | 882.642 B | 2.007 B |
| 127 subnets, independent exact-pin consumer | 127 / 127 | 1 | 130 | 3.25 s | 110.114 B | 110.132 B | 72.586 M |
| 129 subnets, four candidates, cold full check | 128 / 129 | 139 | 0 | 68.25 s | 880.914 B | 882.883 B | 2.165 B |
| 129 subnets, warm follow-up with a source gap | 128 / 129 | 2 | 136 | 6.50 s | 110.114 B | 110.147 B | 91.672 M |

B and M denote billion and million cycles respectively. The 127-subnet cold check read 32,626 reply bytes. Its repeat reused 32,729 bytes and fetched the three-byte head again. The four-candidate cold batch read 32,974 reply bytes and returned a 28,281-byte result. Accounted cache allocation reached 257,543 bytes across the two pins, with zero evictions in this workload. The detailed measurements include canonical absence and the rejected obsolete pin. Separate cache tests cover eviction, same-pin wire reuse and refusal to serve wire-required work from receipt-only entries. The cache remains at 2,048 records, 4 MiB total, 64 KiB per entry.

A cold full scan is a foreground operation. The measured prepayment reflects the existing eight-call foreground batch, and the results support batching candidates and reusing exact-pin evidence. They do not support adding a full scan to every two-call scheduled job with a 120-second deadline. The connected card does not even request a new head.

## Reproduce

From this repository, run `scripts/rehearse-node-details.sh /path/to/Network_Nexus /path/to/evidence` with dfx, Playwright and the supported Rust tools available. It creates a loopback-only disposable replica. Set `NODE_DETAILS_REVIEWER_WASM` and `NODE_DETAILS_SOURCE_FIXTURE` to override the fixture builds. The existing certified delivery harness verifies gateway responses against the disposable replica root. The browser test exercises the real installed local frontend and Reviewer.

The archived #145679 offline preview can be exercised separately using [the existing preview instructions](../EVALUATION.md). It uses the retained Registry 67,274 case. The source fixture in the connected runtime demonstration is synthetic. These claims do not depend on the unavailable Registry 67,282 user export or treat synthetic records as mainnet observations.

## Results

- [390-pixel independent lookup](390-independent.png) shows the current card before the optional assignment check established consensus membership. The browser also rejected the malformed principal locally and ignored the superseded lookup.
- [1280-pixel connected view](1280-connected.png) shows two separately mounted certified widgets on Nexus `f406bf349375ab60dea5f18f747a27be0420c0e3`. The initial Subnet request produced Registry 104. Selecting, replacing, clearing and selecting again caused zero further Reviewer updates, with no foreign-origin requests or browser errors. [Browser and HTTP certification checks](browser.json)
- [Historical Membership preview](1280-historical-membership.png) uses the same card in a single frame with the existing #145679 evidence. The separate offline walkthrough checked 390- and 1280-pixel views, Split and Merge roster semantics, and Focus and Return. [Offline browser checks](offline-browser.json)
- The focused assignment fixture, all 108 web tests, 15 default Reviewer unit tests and the three feature-enabled cache tests passed. The additive Reviewer Candid passed the predecessor compatibility check, and the regenerated browser binding matched. [Assignment observations](assignment.json)
- [Raw Wasm digests](DISPOSABLE_WASM_SHA256SUMS) identify the disposable rehearsal only. Its data, aliases and trust root are local.

The original qualification screenshots show both copies of the card. The ordinary paired configuration now leaves the node picker in Subnet Details and renders the selected card in the independent widget. Other Subnet compositions and the retained Membership review still use the shared inline card. Cold full assignment remains an explicit foreground action. This work did not alter the installed mainnet runtime, stable cache limits, operational supervision or the pilot.


## Shared cold-work admission

The initial 96-token public ingress allowance charges one token per ordinary request and replenishes one every 30 seconds. A serial guard and native batch quotes limited peak drawdown, but a caller could immediately request another full scan after settlement. The optional full-check button did not constrain direct calls.

A cold roster without a cached list now requires a 48-token debit from that same allowance after the exact current head check and before inventory acquisition. A cached list with gaps charges three tokens per group of up to eight missing physical records, capped at 48. These debits leave at least 32 ordinary admissions. A complete same-pin cached roster needs only the ordinary request token. The resulting cold limit is one full scan from a fully provisioned allowance and at most about 2.45 full scans per hour in the long run without competing traffic. The debit is admission quota, independent of temporary source-cycle commitments and settled expenditure.

The one foreground guard, existing call and byte limits, deadline and native prepayment check remain in force. One admitted scan can still occupy the foreground guard until it settles. The shared quota does not guarantee per-caller fairness, and the canister's batch liquidity floor is distinct from the operator's protected reserves. [Joint release plan and current reserve observations](RELEASE_PLAN.md)

The paired configuration was rehearsed through actual certified IC frontends with disposable fixture data. The revised Subnet pane keeps the node picker and no second copy of the card. Switching or clearing the binding still caused zero additional Reviewer requests. This presentation rehearsal used the preceding ABI-compatible Reviewer fixture. The direct admission qualification uses a separate Reviewer build. [Paired browser screenshot](1280-paired.png) · [Certified browser record](paired-browser.json)

The corrected direct API test passed on a 34-node disposable subnet with controlled source latency. After a 127-subnet scan, two callers presented the newer Registry pin with different finite candidate sets. Both cold attempts stopped after the head read, before the subnet list or any membership read. An ordinary lookup still succeeded. Once the allowance replenished, the 129-subnet scan resolved 128 rosters and showed the unavailable records. A direct Membership request submitted during the cold scan observed the existing single-foreground-request guard. The two denied attempts settled at approximately 38.5 and 39.2 million cycles, with one source prepayment each. The admitted scans peaked at approximately 880.914 billion in temporary source prepayments and settled at 2.027 and 2.148 billion respectively. [Direct API measurements](direct-admission.json)
