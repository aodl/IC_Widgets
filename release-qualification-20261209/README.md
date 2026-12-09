# Post-audit release qualification, 9 December 2026

[IC Widgets review PR](https://github.com/aodl/IC_Widgets/pull/32) · [Network Nexus review PR](https://github.com/aodl/Network_Nexus/pull/13)

The gzip files are the retained candidate and exact rollback packages. The
[package manifest](package-identities.json) binds runtime revisions and trees,
raw and gzip SHA-256 digests, byte counts, and available Candid interfaces.
[SHA256SUMS](SHA256SUMS) verifies the packages, interfaces, and original source
bundles. The checksums in [EVIDENCE-SHA256SUMS](EVIDENCE-SHA256SUMS) cover
the acceptance files on this branch.

| Scope | Runtime source | Tree |
| --- | --- | --- |
| Reviewer and Activity | [5652c96](https://github.com/aodl/IC_Widgets/commit/5652c9646cbdb122bf7494011f821bf2e3008993) | `b674332a1903ff7f9927efb100f03034c0bd844a` |
| Inspector and Standalone | [3d08016](https://github.com/aodl/IC_Widgets/commit/3d0801694bd2136927b8418f0f91809f157cbbf6) | `1c29ac669701723b3a9096a7fb50f7a8502159d8` |
| Nexus | [e6d5682](https://github.com/aodl/Network_Nexus/commit/e6d568233e0a6cc3fe0f073e80f264fbd1a7b194) | `8e123f75070ac5faf46ed3f3dc46810fa548c71b` |

The original IC Widgets qualification revision is [a64ca31](https://github.com/aodl/IC_Widgets/commit/a64ca3152828898c5f379de12d30de56de350b7b),
tree `b01b31738424b21c89ef3968041bcf96cc16c4c4`. The Nexus runtime revision
is also its qualification revision. The two later IC Widgets commits on the PR
change only the hosted Split browser harness. The package and evidence branch
adds this directory separately from both PRs.

- [Disposable installation and reverse rollback](rehearsal/run.log) records
  all ten installed gzip hashes. Retained probe bytes, Registry and discovery
  status, and the empty completed-review index matched across the three phases.
- [Mixed predecessor Standalone and candidate Reviewer](mixed-predecessor/mixed-predecessor.log)
  retained the 9/119-call workload and reopened saved Membership captures
  offline. [Exact Membership browser evidence](membership/) retains the
  original report and offline batch package.
- [Exact certified Merge and Nexus catalogue smoke](acceptance/smoke.json)
  covers the candidate packaged assets, Nexus and Standalone, 390 and 1280 px,
  both 13-node contextual maps, and earlier ZIP recovery. The fixture smoke used
  zero source calls.
- [Boundary lifecycle and saved Nexus bindings](boundary/matches.json)
  covers retained #145096 in Standalone and composed Nexus. The browser used
  certified candidate assets and a local transport override for the candidate
  Reviewer. Its single lifecycle call per path replayed a separately received,
  node-signature-verified Governance reply. Each run retained the Registry
  66,565 comparison and draft and downloaded the original ZIP byte-for-byte.
  The test supplied the retained ZIP as the previous browser-storage row. It
  left the old dashboard bindings intact when exported under the new catalogue.
- [Administration authoring and retention](acceptance/browser-capacity.log),
  [source runtime playback](acceptance/runtime-smoke.json), and
  [Candid compatibility](acceptance/candid-compatibility.log) document the
  complementary browser and disposable-replica checks.

[Original Merge capture and provenance](https://github.com/aodl/IC_Widgets/tree/a64ca3152828898c5f379de12d30de56de350b7b/crates/ic-sources/tests/fixtures/subnet-operations-67096)
remains pinned to Registry 67,096. The [separately timed current observation](merge-current/capture.json)
used Registry 67,111. See [the scope and lifecycle record](merge-evidence.md).

Subnet operations can reopen cases in the same browser and origin. Portable
cross-origin imports and subsequent lifecycle refresh in that editor remain
outside this release. Configuration reviews compare each instruction with the
captured baseline. Reviewer-selected sequence projection, recorder enrichment,
full Registry routing enumeration, general InstallCode auditing, tracker
enrolment and additional monitoring remain follow-ups.

The proposed installation sequence is Reviewer, Activity, Inspector, Standalone,
then Nexus. The rehearsal reverses that order for rollback. Reviewed packages
are local candidates awaiting a separate installation decision.

[Central Open and import smoke](acceptance/central-dispatch.json) covers
Membership, Split, Administration and same-origin Merge reopening. The
Boundary lifecycle smoke also entered through the central importer.
Administration import uses Reviewer validation. Firewall's existing editor
remains available through its own view.
[Administration publication agreement](acceptance/administration-publication.json)
records matching individual and bulk bytes, retained revisions, and checks of
the scope, attribution, footer, vote and captured data-centre labels.

[Installation, smoke verification and rollback plan](installation-plan.md) ·
[Production reserve calculations](production/reserves.json)
