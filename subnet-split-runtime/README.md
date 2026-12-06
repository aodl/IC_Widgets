# Subnet Split Review runtime candidate

- IC Widgets [source](https://github.com/aodl/IC_Widgets/tree/5bb623dcb9703dfedcf3ec43da10a90fe63d247e) and [draft PR #29](https://github.com/aodl/IC_Widgets/pull/29). The branch starts from accepted, uninstalled PR #28 at `670d1f85154dd1e8a69902b042186c3a075f1623`. PR #27 is separate.
- Network Nexus [prepared composition](https://github.com/aodl/Network_Nexus/blob/e0a13f20f5418ccd75916bdc7546df23dba6d326/docs/examples/nns-review.json) and [draft PR #12](https://github.com/aodl/Network_Nexus/pull/12). Only catalogue data and its test changed.
- [Original evidence checkpoint](https://github.com/aodl/IC_Widgets/tree/aa7bbafef22e232fd1aaf0df61c5e527e1dc04fd/subnet-split-145276). It contains raw evidence, original digests, the unchanged supplied Membership ZIPs, and the first neutral review package.

The original observed parent at Registry 66,961 had 13 nodes and did not meet the membership prerequisite. The accepted preparations produce a projected parent of 26 in the explicit order #145273, #145274, #145275. Both projected children have 13 nodes compared to the same parent. Complete canister-range ownership, deployed feature enablement and synchronisation remain unverified. A subsequent authentic expanded parent has not been retained.

The neutral review ZIP and loose outputs were generated through the actual Standalone application in loopback Chromium. At 1,280 and 390 pixels, the genuine evidence reopened without a source request. The tests exercised export revisions, exact Markdown and PNG agreement, two independently bound Map iframes in the actual Nexus host, Focus and Return with zero iframe reloads, and both Map outputs clearing when the Inspector invalidated the comparison. The test host uses exact loopback origins and the existing sandbox and bridge. It does not establish certified IC delivery for a release build. The test draft appears in walkthrough screenshots and is absent from the neutral report and package.

The exact development Reviewer Wasm was built with `cargo build --release --locked --target wasm32-unknown-unknown -p nexus-reviewer`. Its generated Candid interface matches the checked-in contract and remains compatible with the preceding interface. The gzip Wasm is provided for independent verification. It is a development artifact only. There is no complete installation package set, predecessor rehearsal, production resource assessment or release proposal at this checkpoint.

The proposed qualification order is Reviewer first, then Inspector, Standalone and Map, followed by the catalogue. Activity retains its existing contract. A later release requires exact runtime and rollback packages, fresh production resource checks and separate authorization. The [scope assessment and bounded expanded-parent procedure](https://github.com/aodl/IC_Widgets/blob/5bb623dcb9703dfedcf3ec43da10a90fe63d247e/docs/SUBNET_SPLIT_REVIEW.md) record the remaining limitations.

## Replicated-source verification

The exact development Reviewer was tested in PocketIC with an explicitly synthetic 13-node parent and three Membership instructions. The projected sequence was 13 → 16 → 20 → 26, followed by two disjoint 13-node children and a common before-state. A terminal proposal was rejected before Registry reads. The controlled fixture source previously retained only the last inserted proposal. The fixture now keeps the four replies needed to reproduce this test.

| Synthetic case | Source calls | Source reply bytes | Candid reply bytes |
| --- | ---: | ---: | ---: |
| Three preparations plus split | 83 | 42,706 | 36,509 |
| Split against the observed 13-node parent | 5 | 2,214 | 10,848 |
| Terminal split | 1 | 881 | 1,849 |

The production JavaScript binding decoded the exact synthetic Candid reply, retained and reopened it offline, and rejected changed executable bytes, a mismatched child and altered case contents. The synthetic reply is included separately. These are disposable measurements, not production estimates. The source bounds stay at 120 seconds, 384 receipts, 4 MiB of source replies, 128 nodes and 1 MiB of comparison result. A call budget or failed pinned read remains an explicit limitation.

The 88 IC Widgets web tests and 20 Nexus tests passed locally. Nexus hosted verification passed. Follow the draft IC Widgets PR for hosted Rust verification on the final tree.

The two map images exported by Standalone match the ZIP byte for byte. The focused composed screenshots also show each actual Map iframe separately, including both 390-pixel maps. Chromium can omit offscreen cross-origin frames in a full-page screenshot, so the focused screenshots are the direct visual evidence for each result.
