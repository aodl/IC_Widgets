# Evaluation and reproducible preview

The branch contains the existing-entry presentation changes, an offline evidence workbench, and no production runtime artifacts.

```sh
node docs/composability/build-demo.mjs
python3 -m http.server 18746 --bind 127.0.0.1 --directory .local/composition-design/site
```

Open `http://127.0.0.1:18746`. Inspect the prefilled incoming node. Switch to Subnet Details, inspect a registered member, and open the one-state decentralisation panel. In Membership, inspect the same incoming principal and compare the result map and topology. Open both Split outcomes, then compare Merge's historical source roster to the existing destination roster that would host both workloads. A fresh profile has no dependence on browser-local cases. The demo deliberately never contacts a Replica.

With Chromium and Playwright available, set `PLAYWRIGHT_MODULE` and `CHROMIUM_EXECUTABLE` as needed. Run `node docs/composability/check-demo.mjs` against that loopback server. The last check uses the unmodified sibling `Network_Nexus_Proposal_Overview` checkout by default, or `PREPARED_NEXUS_ROOT`. It exercises exact-origin handshake, the existing sandbox, Focus and Return. It uses a local fixture host, separate from canister asset certification. The Inspector embedded build and standalone frontend build passed with the existing asset routes and pinned origins. The committed snapshot uses IC certification for historical result evidence.

| View | 390 px | 1280 px |
| --- | --- | --- |
| Independent Node Details | [Mobile](evidence/390-node.png) | [Desktop](evidence/1280-node.png) |
| Subnet Details and node inspection | [Mobile](evidence/390-subnet.png) | [Desktop](evidence/1280-subnet.png) |
| Decentralisation of one roster | | [Desktop](evidence/1280-decentralisation.png) |
| Same component in Membership | [Mobile](evidence/390-membership.png) | [Desktop](evidence/1280-membership.png) |
| Split against the projected parent | [Mobile](evidence/390-split.png) | [Desktop](evidence/1280-split.png) |
| Merge hosting scope | [Mobile](evidence/390-merge.png) | [Desktop](evidence/1280-merge.png) |
| Nexus Focus and Return | | [Desktop](evidence/1280-nexus.png) |

## Evidence and measurements

- #145679 comes from the exact certified snapshot in the earlier production review ZIP. The browser verifies its historical trust and revision at Registry 67,274. The more recent user-retained Registry 67,282 capture, its proposed provider associations and a complete retained #145680 export were not found in the shared worktrees searched. Pilot observations document #145680 and its revision. This demo does not reconstruct either capture.
- Split #145276 and Merge #145487 are projections of the earlier browser-retained review ZIP evidence, with original pins 66,961 and 67,096. The Split metrics keep the older available summaries without reconstructing group distributions. Merge displays unavailable topology where the old capture lacks it. Its 11 observed ranges and ten overlaps remain historical findings. The later narrow observation does not resolve them. The recorded 40-node Membership review at Registry 66,013 remains available for follow-up comparisons. [Recorded forty-member review](../review-artifacts/144954/review.md)
- On the measured loopback Chromium run, first render took about 741 ms at 390 px and 573 ms at 1280 px, including loading local assets and verifying the snapshot. A warm inspection took about 94 ms and 90 ms respectively including the automated click and wait. One click opened a prefilled standalone case and three actions from navigation opened a node within each composed view. The browser made zero additional requests after loading the fixture files, zero Governance or Registry calls and no additional iframes. The independent and prepared Membership cards supplied the same registered fields for the same incoming node. Selection cleared on edit, empty and unknown inputs, and view switches. Nexus mounted one external iframe and preserved the selection through Focus and Return. These are single-run browser timings, separate from acquisition latency. [Browser results](evidence/browser.json)
- Using the real pinned replies in the older Registry 66,264 archive, the 98 retained subnet records and list totalled 42,172 reply bytes. Adding two sampled node and Boundary pairs totalled 103 record requests and 42,716 reply bytes. Duplicating the same network-membership read for each candidate would total 202 requests and 84,888 reply bytes. This sizes recorded inputs and derives request counts. It does not benchmark a current cold scan, actual cache allocation, or instruction consumption. The presentation slice adds no cycles for node inspection and allocates no additional retained or shared cache. Current 127/129 cold and warm assignment latency and refund settlement remain an explicit backend checkpoint. [Archive sizing](evidence/assignment-bytes.json)
- 106 web tests passed across the existing Membership, Boundary, Split, Merge, publication, and binding coverage plus the explicit node-record status check. This slice changes no Rust, Scheduler, Candid, Nexus, case serialization or publication wiring. No new frozen runtime package or production qualification was prepared.

The illustrative fixture projections are small visual consumer inputs. They are not replacement evidence packages. See [checksums](fixtures/SHA256SUMS) and the prior commit-addressed [certified result evidence](https://github.com/aodl/IC_Widgets/tree/66808b67cfb4bdbce84ade9c336b634ff9e70462/timer-liquidity-pilot-20261213).
