# Reviewer layout, blockmaking history and publication candidate

The candidate changes four deployed frontends only. Network Nexus adds a generic **Sidebar and stack** layout. The prepared NNS review example uses Activity as its first card and places the inspector, map and Performance at equal widths on the right. The cards stack with widget navigation on narrow screens. Previously saved dashboards retain their layouts. **Open prepared example** creates a separate copy.

IC Widgets adds compact Activity rows, finite comparison-role metadata, native counter-delta charts and a concise report. The existing node-filter v1 contract accepts the optional role extension. The host forwards opaque typed values. The independent map, shared reviewer and standalone production canisters stay on their currently installed packages. The newly built standalone frontend is exercised only in disposable catalogue verification.

The browser defaults to a 7-day window and also offers 30 days. A chart labels its source subnet and keeps aggregate observed intervals intact. Missing rows are ambiguous because the native API can omit unchanged counters. The implementation leaves unresolved continuity as a gap. A demonstrable restart after omitted rows is qualified as partial. Incoming nodes with a subnet in accepted Registry assignment evidence use that source in an independent series. No broader assignment lookup is initiated. One action requests at most four source subnets. No native samples were claimed for historical fixture proposals.

The review preview, clipboard and `review.md` use the same Markdown. The ZIP contains the publication and its map. Technical evidence is an optional separate download, including the unchanged fault-budget arithmetic, final verification, exact calculation digest and original source receipts. A Markdown renderer that strips inline HTML may omit the requested insertion/deletion styling.

## Release preparation

- Network Nexus source `f179a0c7307fc7514085c9bf8d337152796eec9b`. [Network Nexus PR](https://github.com/aodl/Network_Nexus/pull/2)
- IC Widgets runtime source `64b6d95fef0558c6fbe6c5c37ebd36a3c14bd237`. [IC Widgets PR](https://github.com/aodl/IC_Widgets/pull/15)
- Accepted production source and ledgers remain in their existing repositories. [Production baseline](../batch-throughput-production-20261129/)
- Install candidates use production builds and the existing reviewer and host principals. See the manifest for both gzip and uncompressed hashes, candid interfaces and preceding packages.
- Proposed release order after separate approval is Activity, Membership Inspector, Performance, then Network Nexus. Both old and new node-filter consumers can run during the transition. Roll back changed canisters in reverse order with the exact prior packages and respect install-code rate limits.
- Recheck production cycle and fallback headroom before installation. [Funding review](funding.md)

[Native counter specification](https://docs.internetcomputer.org/references/ic-interface-spec/management-canister/#ic-method-node_metrics_history)

## Chromium chart evidence

[Synthetic 7-day history](evidence/synthetic-7-day-history.png) · [Synthetic 30-day history](evidence/synthetic-30-day-history.png)

## Certified gateway results

- Chromium exercised the sidebar geometry, the retained frames, and the narrow view at 390 pixels. The three working panes have the same width at desktop. Dashboard edits made zero data requests. [Desktop](evidence/activity-review-desktop.png) · [Map](evidence/activity-review-map.png) · [Mobile](evidence/dashboard-mobile.png) · [Warm arrival](evidence/activity-warm-arrival.png)
- The composed browser verified 28 certified responses and made no unauthorized external requests. It read back the clipboard and verified exact byte agreement with the downloaded `review.md`. The separate technical download retained the calculation hash and source receipts. [Browser checks](evidence/compose-summary.json) · [Export controls](evidence/review-export-editor.png) · [Rendered publication](evidence/rendered-publication.png)
- All 45 bundled catalogue routes passed, with 126 certified responses, zero live reviewer calls from bundled cases and zero unauthorized external requests. The normal reviewer path in the local gateway preserved exact Performance filters of 41 for #144954, seven for #144940 and five for #144940 Proposed. [Catalogue and exact scope checks](evidence/catalogue-summary.json)
- The composed #144954 publication Markdown was 24,919 bytes, down 68.8% from 79,823 bytes in the preceding composed fixture export. Its technical companion was 79,144 bytes. The samples use a recorded scenario and disposable evidence, with slightly different reviewer text and observation timing. [Preceding ZIP](../../release-candidates/reviewer-batch-throughput/evidence/fixture-review.zip) · [Concise Markdown](evidence/activity-review-144954.md) · [Review ZIP](evidence/activity-review-144954.zip) · [Technical Markdown](evidence/activity-review-144954-evidence.md) · [Combined review ZIP](evidence/combined-review.zip)
- The two-update backend, review readiness, Registry evidence, final Governance checks and fault-budget implementation are unchanged. The browser regression covers combined comparisons, failed final verification, and partial and corrupt evidence. [Frontend unit tests](evidence/web-tests.log)

[Exact candidate manifest](manifest.json) · [Reproduce the builds](evidence/BUILD.md) · [Network Nexus CI](https://github.com/aodl/Network_Nexus/actions/runs/46278383905) · [IC Widgets CI at verification revision 8811ec7](https://github.com/aodl/IC_Widgets/actions/runs/46280013326)
