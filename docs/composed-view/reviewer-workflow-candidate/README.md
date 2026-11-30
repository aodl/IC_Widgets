# Reviewer workflow release candidate

The candidate keeps the prepared Network Nexus review usable while evidence refreshes. It updates the host, Activity, Membership Inspector and Performance frontends. The shared reviewer, independent map and standalone frontend retain their production packages. No production mutation was made for this candidate.

- [Network Nexus PR #3](https://github.com/aodl/Network_Nexus/pull/3)
- [IC Widgets PR #16](https://github.com/aodl/IC_Widgets/pull/16)
- [Proposed packages, exact rollback packages and source revisions](manifest.json)

## Publication and drafts

The concise review identifies a pending, unavailable or incomplete cross-proposal search even when it has zero observed references. It describes the availability margin as conditional and retains material assignment and liveness qualifications. The Registry pin and observed check time anchor the report. Detailed receipts and arithmetic remain in the separate technical export.

The editor uses an immutable evidence snapshot. If a later cross-proposal result becomes available, the reviewer can update the checks while keeping their vote, summary and attribution. This action still requires the currently selected verified calculation. Previously downloaded files retain the evidence they contained when exported.

Nonempty drafts are retained for the inspector session by exact proposal and payload, subnet, hypothetical order and comparison stage. Looking at additional scenes without writing does not consume draft storage.

## Activity and Performance

The queue distinguishes affected subnets from the Registry roster and shows position, paired navigation and local remaining time. Local clock updates issue no reviewer calls. The current Activity response does not contain per-proposal decoded Add/Remove counts, so the queue leaves those counts to the accepted Membership comparison.

Performance retains its last observation when refreshing that same source, finite node scope and period. Coverage is shown separately from the observed failure share, which uses compatible in-period intervals and excludes boundary gaps and restarted counts. The common volume scale and exact interval timestamps remain available. A marker shows nonzero failures independently of bar height. Current-membership charts are labelled Members and open by default. The new desktop widget navigation is generic to sidebar layouts.

## Existing acquisition path

No reviewer method, source scope, admission rule or final-verification requirement changed. The production trace for #145052 recorded 23.02 s for preview and 26.67 s for execution. The reviewer usage windows accounted for 20.51 s and 24.28 s respectively. The preview made 12 physical reads and execution made 43, with four reused receipts and fresh final Governance verification. This trace explains why a distinct review can still spend tens of seconds acquiring and verifying evidence. It is a different run from the walkthrough's #145053 and does not isolate the duration of each source stage. [Production trace](../layout-blockmaking-production-20261129/evidence/smoke.json)

The assessment observed a completed first selection by about 23 s, the distinct review at about 54 s from selection with a 48 s displayed timer, and the accepted revisit at 18 s on the displayed timer. Candidate browser timings are disposable fixture observations. No new mainnet review was run for this pass.

## Visual baseline

- [Previous production desktop](../layout-blockmaking-production-20261129/evidence/live-desktop.png)
- [Previous production mobile](../layout-blockmaking-production-20261129/evidence/mobile-activity.png)
- [Previous production Performance charts](../layout-blockmaking-production-20261129/evidence/native-7-day.png)

## Reproduce the candidate

Use the source revisions in the manifest, locked dependencies, Rust 1.96.0, Node 24.15.0, npm 11.12.1 and gzip 1.10. Build the IC Widgets profiles using the production identities and no replay configuration.

```sh
npm --prefix web ci
export DFX_NETWORK=ic CARGO_INCREMENTAL=0
export CANISTER_ID_REVIEWER=s34gv-3qaaa-aaaar-qcifa-cai
export IC_WIDGET_HOST_ORIGIN=https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net
unset NEXUS_REPLAY_MANIFEST NEXUS_REPLAY_OUTPUT
for profile in activity inspector performance; do
  IC_WIDGET_EMBED_VIEW="$profile" ./scripts/build-frontend-wasm.sh
  cp target/wasm32-unknown-unknown/release/nexus_frontend.wasm.gz "nx_$profile.wasm.gz"
done
```

In the Network Nexus checkout, build the prepared example with the bundled catalogue and deterministic gzip.

```sh
NEXUS_HOST_CATALOGUE="$PWD/docs/examples/nns-review.json" \
  cargo build --offline --locked --release --target wasm32-unknown-unknown
gzip -n -c target/wasm32-unknown-unknown/release/network_nexus_frontend.wasm > nx_host.wasm.gz
```

## Verification evidence

- IC Widgets passed 53 frontend tests. Network Nexus passed seven, and its hosted verification passed. Hosted IC Widgets verification passed for the runtime revision and the initial verification revision. [IC Widgets unit output](evidence/unit.log) · [IC Widgets runtime CI](https://github.com/aodl/IC_Widgets/actions/runs/46316297314) · [Network Nexus CI](https://github.com/aodl/Network_Nexus/actions/runs/46316404377)
- The composed Chromium rehearsal checked 28 certified responses, finite map and Performance identities, stale-response handling, draft preservation across a delayed check, and zero requests caused by the clock or layout edits. Chromium read back clipboard text byte for byte against the downloaded ZIP's `review.md`. The ZIP includes a valid PNG, and the distinct technical download preserves the calculation digest and receipt evidence. [Composed browser results](evidence/composed-summary.json) · [Publication Markdown](evidence/activity-review-144954.md) · [Review ZIP](evidence/activity-review-144954.zip) · [Technical evidence](evidence/activity-review-144954-evidence.md)
- The certified standalone catalogue rehearsal checked 126 gateway responses and all 45 bundled cases. The bundled cases made zero reviewer and external requests. It separately exercised a recorded discovery with incomplete pagination, proposal navigation, a no-proposal current subnet, a failed refresh, and exact finite Performance scopes. [Catalogue results](evidence/catalogue-summary.json) · [Recorded queue](evidence/recorded-burst-navigator.png) · [Incomplete-coverage publication example](evidence/review-checks-four-replacements.zip)
- The previous and candidate disposable runs observed 2.96 s and 10.02 s to the first accepted Membership review, and 70 ms and 76 ms to the restored prior summary before current verification. The candidate distinct composed selection took 1.42 s to verified readiness. The separate catalogue Next/Previous rehearsal observed 0.21 s to another proposal's identity and 2.02 s to verified readiness. These individual fixture timings include browser and local replica waits. The restored summary timing does not include fresh verification. [Previous fixture timings](evidence/preceding-fixture-timings.json) · [Candidate timings](evidence/composed-summary.json)
- The replay gateway supplied no native blockmaking samples for its fixture subnet IDs. The finite request scope and unavailable state were verified there. The existing Chromium chart rehearsal used explicitly synthetic counters to verify the seven-day and thirty-day presentation, and unit tests covered current members and same-scope refresh. [Seven-day chart](evidence/synthetic-7-day-history.png) · [Thirty-day chart](evidence/synthetic-30-day-history.png)
- All four production packages matched byte for byte across two builds with a separate source tree. Candid comparison passed both ways and the manifest references the verified preceding rollback hashes. The deployed hashes were read anonymously and matched the published baseline. Both disposable gateways were stopped. [Reproducibility](evidence/reproducibility.log) · [Production module hashes](evidence/production-public-info.txt)

## Candidate screenshots

- [Desktop review](evidence/activity-review-desktop.png)
- [Desktop workspace and map](evidence/activity-review-full.png)
- [Publication editor](evidence/review-export-editor.png)
- [390-pixel dashboard navigation](evidence/dashboard-mobile.png)
- [390-pixel Activity](evidence/activity-review-mobile.png)
- [390-pixel current-subnet inspection](evidence/current-subnet-mobile.png)
