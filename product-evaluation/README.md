# Proposal reading and review evaluation

Review the [IC Widgets draft](https://github.com/aodl/IC_Widgets/pull/34) with the [Network Nexus draft](https://github.com/aodl/Network_Nexus/pull/14). Use the [facilitated session and scoring guide](https://github.com/aodl/IC_Widgets/blob/5b22711dc86e3b5fe430768c4a0110f372c20487/docs/prepared-proposal-overview/SESSION.md) for product evaluation. The captures are automated browser walkthroughs.

## Try the reading layouts

Download and extract [the retained-case preview](retained-layout-preview.zip) into an empty folder. From that folder, run `python3 -m http.server 8000 --bind 127.0.0.1` and open [the local preview](http://127.0.0.1:8000/). Switch between **Brief** and **Decision lanes**. Narrow the browser to 390 pixels. Open each case to see its maps and follow the link to the complete Markdown. This static exercise uses retained observations and needs no backend. Run the [disposable composed preview](https://github.com/aodl/IC_Widgets/blob/5b22711dc86e3b5fe430768c4a0110f372c20487/docs/prepared-proposal-overview/README.md#facilitated-usability-session) to exercise the real result, evidence, retention and publication controls.

| Layout | 390 px | 1,280 px | Automated comparison |
| --- | --- | --- | --- |
| Brief | [Mobile](captures/brief-390.png) | [Desktop](captures/brief-1280.png) | First proposal at 259 px mobile and 210 px desktop. All three cases can be browsed without a lane change. |
| Decision lanes | [Mobile](captures/lanes-390.png) | [Desktop](captures/lanes-1280.png) | First proposal at 335 px mobile and 253 px desktop. The mobile user must change lanes to find Merge and Split. |

The brief keeps a mixed set of cases legible with fewer navigation decisions. Decision lanes could help a larger archive with enough cases per state to justify filtering. This small queue does not establish that need. The [layout run](logs/prototype.log) checked all three retained cases, their maps and the return focus in both layouts and widths.

## Composed candidate

The prepared result now comes first. Nexus opens the opted-in built-in view in reading mode and keeps composition and navigation behind **Workspace**. The same dashboard editor, portable configuration and saved workspaces remain available there. The widget shows decision, voting, preparation and scan coverage separately. Its first visible preview reads one already-prepared revision and verifies the certificate and result identity. Opening that preview within eight seconds reuses the same verified reply. Other excerpts appear after the reader opens their results. Viewing a result starts no source acquisition.

At 390 px, the first prepared title begins at 345 px and its open action at 490 px. At 1,280 px they begin at 349 and 472 px. [Previous mobile opening](captures/previous-mobile.png) · [Current mobile](captures/mobile-overview.png) · [Current desktop](captures/desktop-overview.png)

1. Open Membership and read the committee change and checked Registry scope. The result map and change overlay use the same accepted membership. [Mobile result](captures/mobile-result.png) · [Desktop result](captures/desktop-result.png)
2. Expand the topology comparison. Each dimension has its own readable comparison with unknowns, lower bounds, full-roster shares and separate thresholds. Pair coverage accompanies the geographic comparisons. [Mobile distribution](captures/mobile-distribution.png) · [Desktop distribution](captures/desktop-distribution.png)
3. Open evidence, retain it, return and reopen it. Prepare and download the ZIP. The preview, copied text and ZIP use the same Markdown, with Pending independent of reviewer judgment. [Mobile evidence](captures/mobile-evidence.png) · [Desktop evidence](captures/desktop-evidence.png) · [Mobile publication](captures/mobile-publication.png) · [Desktop publication](captures/desktop-publication.png) · Complete prepared fixture Markdown for [Membership](retained/prepared-fixture-membership.md), [Merge](retained/prepared-fixture-merge.md) and [Split](retained/prepared-fixture-split.md)
4. Toggle Workspace to reach the existing expert view or dashboard controls. The Membership screen gives a deliberate bounded investigation path through **Activity review** and the **Membership inspector**.

The [desktop](logs/chromium-desktop.log), [mobile](logs/acceptance-latest.log) and [facilitator preflight](logs/facilitated-preflight.log) exercise the integrated journey. Firefox passed the ordinary journey and offline ZIP recovery. A later multi-subnet step timed out in the [long sequential Firefox harness](logs/firefox-current.log). The [isolated multi-subnet rerun](logs/firefox-multi-confirmed.log) passed twice, including changes between the two result maps. The raw failure is retained with the evidence. The composed images use labelled synthetic fixtures. The Membership fixture intentionally clusters most nodes in one location for deterministic verification. A mobile replay took 2.07 seconds from navigation to the verified overview and 373 ms from keyboard activation to the cached result in Focus. The desktop run took 8.32 seconds and 979 ms while other local qualification jobs were running. These single samples reflect the fixture and local load. The earlier controlled latency comparison remains available in the frozen evaluation archive.

## Historical cases

| Case | Original basis | Complete output |
| --- | --- | --- |
| Membership #144954 | Registry 66,013. One replacement, 40 members before and after, with the target subnet checked and 95 other listed subnets unchecked. Original Registry data and the historical role supplement retain the qualifications documented with the fixture. | [Mobile](retained/membership/mobile.png) · [Desktop](retained/membership/desktop.png) · [Country comparison](retained/membership/country-distribution.png) · [Markdown](retained/membership/review.md) · [ZIP with the registered change map](retained/membership/review.zip) |
| Merge #145487 | Registry 67,096. Eleven observed source ranges and ten overlaps. Incomplete routing inventory. The recorded 13-member destination roster would serve both workloads. The source and destination maps identify registered rosters. The full topology fields are unavailable in this historical case. The narrower Registry 67,128 observation checked one range and did not clear the ten earlier findings. | [Mobile](retained/merge/mobile.png) · [Desktop](retained/merge/desktop.png) · [Markdown](retained/merge/review.md) · [ZIP with source, destination and hosting maps](retained/merge/review.zip) |
| Split #145276 | Registry 66,961. The observed parent had 13 nodes. Three explicit preparation proposals project it through 16 and 20 to 26, then partition the same 26-node parent into two separate 13-node results. Feature enablement, range ownership and synchronization qualifications remain in the review. | [Mobile](retained/split/mobile.png) · [Desktop](retained/split/desktop.png) · [Markdown](retained/split/review.md) · [ZIP with both result maps](retained/split/review.zip) |

The [recorded Membership replay](logs/retained-membership-showcase.log) used 39 registered locations and 41 located identities across both states. The case was shown in the expert view from retained source bytes. The frozen preparer returned a voting-window qualification for that replay, so the certified preparation journey used a separate labelled Membership fixture. The [earlier Membership package](retained/membership/earlier-review.zip) is included unchanged.

The [recorded Split run](logs/retained-split-final.log) verified independent map frames, copy and download parity, and exact pinned reopening without source requests at both widths. The [recorded Merge run](logs/retained-merge-final.log) held live responses across recorded and saved openings and verified the predecessor ZIP and direct map bytes at both widths.

## Source and packages

The [manifest](manifest.json) binds package sources, trees, compressed and raw module hashes and sizes. [Exact packages](inspector-nexus-product-evaluation-wasm.tar.gz) · [Package ledger](SHA256SUMS) · [Download checksum](package-archive.sha256)

The same checksummed packages passed the [Firefox certified-delivery, framing, host-assisted download and rollback rehearsal](logs/exact-current-firefox.log) and the [Chromium rehearsal with seven certified Jupiter Tracker instances](logs/exact-current-chromium-fleet.log). The earlier custom dashboard retained all 1,028 stored bytes, including its Firewall binding. The simulator recovered the exact predecessor identities and restored the paused Reviewer result. These checks made no mainnet queries.

Only Inspector and Nexus were rebuilt for this evaluation. Reviewer is the identical frozen prepared-results package. The previous qualified set remains at its [immutable archive revision](https://github.com/aodl/IC_Widgets/tree/844729a6ae1c78ddab0a13f3744b29fc1a1f2fcb). The initial pilot limit is still eight entries and the service remains paused by default. [Operating policy](https://github.com/aodl/IC_Widgets/blob/5b22711dc86e3b5fe430768c4a0110f372c20487/docs/prepared-proposal-overview/OPERATING_POLICY.md)

Web checks recorded [105 passes](logs/web-final.log), Nexus recorded [23 passes](https://github.com/aodl/Network_Nexus/actions/runs/48764020597), and the [hosted native and recorded Split and Administration browser jobs](https://github.com/aodl/IC_Widgets/actions/runs/48766884468) passed. The [hosted full suite](https://github.com/aodl/IC_Widgets/actions/runs/48766884470) tracks the same checked source. Human usability testing and a separately refreshed production gate remain outstanding. This evaluation did not install, fund or activate production.
