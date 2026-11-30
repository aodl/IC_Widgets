# API Boundary Node Membership candidate

Open the **API Boundary review** tab in the prepared Network Nexus example. The Activity widget discovers executable membership proposals and keeps version activity and adopted proposals separate. The inspector can open the current registered pool directly, review one proposal or compare both orders for a pair. An independent map consumes the same finite pool scene without a subnet or blockmaking connection.

The Registry and Governance acquisition path, checked protocol rules, historical fixture limits and bounded live release check are described in [Source semantics](sources.md). The supplied examples use a synthetic Registry pool and synthetic proposals. No historical before/proposed pool was reconstructed from current Registry state.

## Review evidence

- [Desktop Activity](evidence/desktop-activity.png), [verified comparison](evidence/desktop-review.png), [independent map](evidence/desktop-map.png) and [publication editor](evidence/desktop-publication.png)
- [390-pixel Activity](evidence/mobile-activity.png), [inspector](evidence/mobile-review.png) and [map](evidence/mobile-map.png)
- [Concise Markdown](evidence/boundary-review.md), [actual review download with map PNG](evidence/boundary-review.zip) and [technical evidence download](evidence/boundary-evidence.md)
- [Certified browser request and timing record](evidence/browser.json), [reviewer upgrade and rollback against the production hotfix](evidence/hotfix-reviewer-rollback.log) and [refreshed read-only operational preflight](evidence/hotfix-preflight.json)

The independent browser origins were limited to the local certified host and widgets plus their configured reviewer transport. The report records the check snapshot and keeps reviewer-authored fields when the selection returns to the same proposal payload and scenario. [The final inspector build was rehearsed again](evidence/browser-final.json). Optional supporting discovery shares the existing Governance observation and retains qualification whenever it is incomplete or unavailable. The [retry rehearsal](evidence/browser-recovery.json) injected an ingress failure, verified that export disappeared, then recovered the exact written draft after Retry.

## Disposable measurements

The browser observed Activity at 8.58 seconds, the registered pool at 2.38 seconds, the first verified proposal at 1.14 seconds, the next at 0.56 seconds and draft restoration on return at 0.77 seconds. These are one disposable-gateway run with a previously retained Governance observation. They do not estimate mainnet acquisition time. The walkthrough used six Boundary inspector updates, six separate discovery updates and four proposer-purpose queries. The copied clipboard bytes matched the downloaded Markdown and the ZIP contained a valid PNG.

The separate [source work sample](evidence/source-work.json) measured 11 physical reads for the current pool, 11 for the addition, five for the removal and seven for the combined review. The test confirmed both hypothetical orders, failure on advancing or inconsistent roster evidence, incomplete assignments, unsuitable domains or endpoints, unelected versions and changed final Governance evidence. The production observation of 22 role IDs indicates a larger workload than this synthetic pool. Mainnet latency for the full consensus assignment scan remains an open measurement.

## Regression verification

The [certified catalogue rehearsal](evidence/catalogue.json) checked 129 certified responses and all 46 bundled cases. Those cases made zero calls to the reviewer and zero external requests. The existing Subnet workflows sent exactly the recorded finite sets of 41 and seven related nodes and five proposed nodes. The [bundled Boundary case](evidence/bundled-boundary.png) is explicitly synthetic.

The IC Widgets web suite passed 56 tests. The Network Nexus suite passed seven tests and its [hosted verification](https://github.com/aodl/Network_Nexus/actions/runs/46380171345) passed. The [IC Widgets runtime verification](https://github.com/aodl/IC_Widgets/actions/runs/46383428123) covers the locked Rust and Candid checks. The existing shared reviewer suite exercises its request deadline. The Boundary browser retry rehearsal independently verifies loss of export permission after a failed acquisition and preservation of the written draft on retry.

## Release review

The [package manifest](manifest.json) identifies the runtime sources, production canister IDs, preceding digests and exact compressed and uncompressed build bytes. Packages are proposed for the reviewer, Activity, Membership inspector, independent map, standalone catalogue and Network Nexus host. The existing Performance installation serves the Subnet review as before. The host code and protocol are unchanged. Its package adds a prepared example.

The reviewer change is additive and keeps the preceding Candid interface compatible. The implementation adds no stable-memory fields. The preceding reviewer package and candidate were rehearsed on a separate replica with retained evidence and a paused Registry checkpoint. The read-only production snapshot matched all seven accepted module hashes, controllers, settings and certified subnet placements. The 13-node application prepayment estimate is 300,005,000,000 cycles. The 34-node Fiduciary estimate is 784,628,461,538 cycles. These use the Wasm32 execution rate, the 300-billion-instruction install allowance and the subnet multiplier. [ICP cycle rates](https://docs.internetcomputer.org/references/cycle-costs/) · [Scheduler configuration](https://github.com/dfinity/ic/blob/1675f59a8247387ff6fa1b42bb6d907402e3a27b/rs/config/src/subnet_config.rs)

The three changed European frontends have about 71–83 idle days above freezing and fallback after the modeled installation expenditure. The reviewer has about 108 days on the same basis, or about 104 after reserving the existing 50-billion-cycle liquid floor. The deployment account holds 0.01122351 ICP. The agreed funding review remains 29 January 2027. The sampled balances show no funding action for this candidate. Recheck these figures before any authorized installation.

Production was unchanged. The release candidate awaits review.

## Source-read hotfix integration

The reviewer incorporates maintained main at `b55de52a4ce385273e7eac9bd5d8713a279009ae`. The shared cumulative physical-source-read allowance remains removed. The ingress allowance, per-request limits and dispatch safeguards remain in force. The reviewer package is the sole rebuilt package. The other five proposed packages retain their original exact runtime revisions and bytes.

The exact reviewer reproduced independently, its Candid passed against the installed hotfix, and the nonempty-state rehearsal restored the exact hotfix while retaining the Registry checkpoint, stable pages, sampled raw evidence and disabled collector. The 23-review batch crossed the former 768-read threshold on the refreshed Boundary reviewer. [Retained-state rehearsal](evidence/hotfix-reviewer-rollback.log) · [Batch regression](evidence/hotfix-batch.log)

Fresh production balances support about 34.15 additional idle days for the reviewer after provision for a full candidate installation, a full rollback installation, freezing and the liquid floor. Recheck the balance following the active review batch and before any separately authorized Boundary installation. [Operational preflight](evidence/hotfix-preflight.json)

## Reproduce the production packages

Build the runtime trees recorded in the manifest from their locked Cargo and npm dependencies. Use the production reviewer principal `s34gv-3qaaa-aaaar-qcifa-cai` and exact Network Nexus origin `https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net`. Use `DFX_NETWORK=ic`, `CARGO_INCREMENTAL=0` and no fixture or source overrides.

- Build the reviewer with `cargo build --offline --locked --release --target wasm32-unknown-unknown -p nexus-reviewer`, using the existing `scripts/release-rustc.sh` as `RUSTC_WRAPPER` and that source checkout's absolute path as `NEXUS_RELEASE_SOURCE`. Compress with `gzip -n`.
- Build each embedded frontend with `scripts/build-frontend-wasm.sh`, setting `IC_WIDGET_EMBED_VIEW` to `activity`, `inspector` or `map` and `IC_WIDGET_HOST_ORIGIN` to the production host origin.
- Build the standalone with the same script and both widget embed variables unset. Keep the tracked Activity archives under `docs/subnet-activity` when archiving the source. The standalone build checks their capture fingerprints and serves the 45 existing cases plus the new Boundary case.
- Build the Network Nexus frontend from its runtime tree with `NEXUS_HOST_CATALOGUE` set to that checkout's `docs/examples/nns-review.json`. Compress with `gzip -n`.

Use the exact named package digest in the manifest. The accompanying read-only observations record the preceding installed module hashes and verified current subnet placements.
