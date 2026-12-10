# IC Widgets · Operator field semantics correction · 10 December 2026

[Draft PR #33](https://github.com/aodl/IC_Widgets/pull/33) · [Corrected 03b generated review](03b-operator-field-semantics.md) · [Package identities](package-identities.json) · [Checksum ledger](SHA256SUMS) · [Reserve calculation and inputs](production/reserves.json)

## Corrected source and package scope

- Source `8a72aabaebec4bf01bf23174f3f833c3b14868fe` and tree `baf4e9dc4879bd6733cca19487be7d589170397c`.
- The independently reviewable operations and Merge publication checkpoint remains `4c56ce760f832d321231a0f1215eb336839b1684`. The template checkpoint remains `26ab285fcfc243be251ac8644645de176c460bb8` with tree `8880fa9270fadf35a2bbf770efc2323a2ba0e81c`. Their original evidence and frozen packages remain available. [Original qualification](https://github.com/aodl/IC_Widgets/tree/10fa8299521d0d308160fd278e2e42cdfe722d5b/qualification-operations-20261210)
- Only [Inspector](packages/inspector.wasm.gz) and [Standalone](packages/standalone.wasm.gz) were rebuilt. The ledger contains the gzip and raw hashes and the manifest records their sizes. Rollback uses the exact [Inspector](rollback/inspector.wasm.gz) and [Standalone](rollback/standalone.wasm.gz) predecessor bytes from the 9 December installation. Reviewer, Activity, Map, Performance, Jupiter and Network Nexus are outside package scope.

## Semantic correction

The update mutation can assign the supplied legacy allowance. That assignment alone does not establish registration capacity. The audited admission path checks type-specific maximum rewardable-node counts when node rewards are enabled, subject to exceptions. The public review keeps the legacy allowance, rewardable counts and maximum rewardable counts distinct. The revised 03b example uses a synthetic field update on a labelled development fixture, leaves Vote Pending and states the limits of the finding in the reviewer summary. [Pinned update mutation](https://github.com/dfinity/ic/blob/f4249c419d711ec454e02f28b6935bbe8b68d89d/rs/registry/canister/src/mutations/do_update_node_operator_config.rs#L35-L80) · [Pinned admission path](https://github.com/dfinity/ic/blob/f4249c419d711ec454e02f28b6935bbe8b68d89d/rs/registry/canister/src/mutations/node_management/do_add_node.rs#L147-L191)

The collapsed comparison scope appears in the editor and in prepared Markdown. It retains the audited mutation scope, selected-record dependency coverage and the predecessor operator and observed reward destination when relevant. The removal finding identifies the pinned operator-to-provider relationship directly. The Merge summary uses the singular for one distinct source range. The Registry 67,128 one-range observation leaves the ten overlap findings at Registry 67,096 unresolved.

## Focused qualification

- The local suite passed 99 web tests, including the legacy allowance wording and retained Administration scope in the prepared archive. Administration source browsers passed at desktop and 390 pixels in both frontends. The delayed operations browsers passed on desktop Standalone and 390-pixel Inspector. [Web tests](checks/web-tests.log) · [Administration](checks/admin.log) · [Delayed ownership](checks/operations.log)
- Hosted [backend, fixtures and assets](https://github.com/aodl/IC_Widgets/actions/runs/48622346563) and [Split and Administration browser](https://github.com/aodl/IC_Widgets/actions/runs/48622346752) passed on the corrected PR head. Maintained backend verification passed 62 ordinary Rust tests and reran the existing opt-in fixtures. The two older Reviewer stable-state upgrade fixtures remain outside this frontend scope. [Hosted fixture results](checks/hosted-fixture-results.txt) The earlier Membership, Boundary, Firewall, Split, historical case, publication and bulk parity results remain in the original evidence. [Original browser and CI evidence](https://github.com/aodl/IC_Widgets/tree/10fa8299521d0d308160fd278e2e42cdfe722d5b/qualification-operations-20261210/checks)

- Exact corrected packages served certified assets on a disposable replica. The browser used the predecessor Nexus host at the production HTTPS origin, with external calls blocked. Desktop Nexus and 390-pixel Standalone both discarded the late output of an abandoned package preparation, matched the two separately downloaded registered-roster PNGs to their ZIP entries, and recovered the earlier Merge ZIP byte-for-byte. The Administration check reopened a saved case, expanded the scope, matched the copied Markdown to the new ZIP, preserved the exact portable case body and recovered the older ZIP byte-for-byte. [Exact browser summary](checks/exact-browser-summary.json) · [Administration archive parity](checks/administration-parity.json)

- The local replica upgraded Inspector then Standalone using the frozen gzip files. The reverse rollback restored Standalone then Inspector. Each installed candidate and restored predecessor matched its compressed SHA-256. HTTP v2 certification passed on both candidate and rollback modules. [Inspector candidate](checks/inspector-candidate-certification.json) · [Standalone candidate](checks/standalone-candidate-certification.json) · [Inspector rollback](checks/inspector-rollback-certification.json) · [Standalone rollback](checks/standalone-rollback-certification.json)

## Read-only production reserve gate

Status was sampled 10 December 2026 from 19:01:03 to 19:01:06 UTC. The signed status and certified placement agree with the expected installed predecessor hashes. The release policy reserves both full install prepayments, 30 days of freezing reserve, 14 additional idle days and any applicable floors. On each frontend the raw growth was 9,341 bytes and the calculation retained the conservative 131,072-byte growth allowance. The balances also cover the separate seven-day practical buffer.

| Canister | Liquid cycles | Required cycles | Headroom | Shortfall | Separate buffer |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inspector | 655,040,909,356 | 641,748,369,068 | 13,292,540,288 | 0 | 6,640,195,079 |
| Standalone | 2,347,706,172,033 | 1,687,100,966,098 | 660,605,205,935 | 0 | 18,747,915,935 |

## Installation and reverse rollback after separate authorization

1. Verify the candidate and rollback checksums. Refresh status, certified placement and both reserve gates immediately before any change.
2. Upgrade Inspector first. Check the installed hash, certified root and embed assets, Nexus exact-origin framing, and recorded and saved operations, including map and ZIP output. Confirm the remaining rollback reserve.
3. Refresh Standalone's gate, then upgrade it. Check the installed hash, certified root and Firewall routes, retained reviews and package output. A failed gate stops the sequence.
4. If both upgrades need reversing, restore the exact Standalone predecessor first, then Inspector. If the sequence stopped after Inspector, restore only Inspector. After each rollback, check the predecessor hash, certification, framing and retained-case reopening.

The draft is at the installation authorization checkpoint. No production installation, funding, settings or controller changes, merge, review posting or vote took place.
