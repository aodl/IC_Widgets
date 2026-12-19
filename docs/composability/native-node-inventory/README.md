# Native Registry evidence for operator dependencies

The existing Function 23 review can establish that an operator is absent or that a particular registered node still references it. To establish that a present operator can be deleted, the review needs every active `node_record_` key at the admitted Registry pin. The Registry mutation checks this key family directly. Unassigned nodes and nodes associated with Cloud Engines count whenever their records reference the operator. Subnet rosters and a provider's operator listing cover different scopes. [Removal mutation](https://github.com/dfinity/ic/blob/ab4e805f3c9c43d2ac93f9a0fe142ab42db1d2b6/rs/registry/canister/src/mutations/do_remove_node_operators.rs) · [Registry interface](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/canister/canister/registry.did)

## What the native probe established

The pinned DFINITY source includes an 8,777,867-byte protobuf history from Registry inception through version 28,097. Decoding its NodeRecord changes yielded 469 active keys, 63 distinct nonempty operator principals and one record without an operator value. The artifact has an exact digest and upstream source revision. Its provenance is the authenticated software distribution, as described by the reader. It carries no self-contained IC proof of completeness at the terminal version. A later certified history page authenticates the changes it reveals and cannot establish the earlier inventory. [Archive declaration](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/local_store/artifacts/src/lib.rs) · [Upstream compact-history reader](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/local_store/src/lib.rs#L280-L307)

On 17 December 2026, five successful anonymous native Registry queries returned consecutive historical changes under the IC root. The probe checked the Registry canister's `certified_data` against each response witness, checked the signed certificate time, and enforced consecutive version labels within each page. The responses certified head 67,449. The pages below are deliberately sampled. Gaps between them leave the full inventory unresolved. [Sample observations and digests](samples.json) · [Registry certification and range checks](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/nns_data_provider/src/certification.rs)

| Request cursor | Certified versions disclosed | Reply bytes | Query | Local verification and inspection |
| ---: | --- | ---: | ---: | ---: |
| 0 | 1 through 270 | 1,386,608 | 1,120 ms | 119 ms |
| 28,097 | 28,098 through 28,871 | 1,413,092 | 384 ms | 119 ms |
| 45,000 | 45,001 through 46,000 | 894,075 | 360 ms | 125 ms |
| 60,000 | 60,001 through 60,463 | 1,343,254 | 549 ms | 103 ms |
| 67,318 | 67,319 through 67,449 | 919,042 | 934 ms | 82 ms |

The final page contained one mutation at Registry 67,319, outside the NodeRecord family. Its later versions were excluded from the historical mutation counts. That establishes what changed at the target version. It establishes nothing about the complete set of active NodeRecords carried forward from earlier versions. The 2,942-node external collection and these native pages cannot be combined into a complete inventory. The original operator-removal cases stay unresolved where they lack positive references or operator absence.

## Complete replay at Registry 67,319

A separate one-off development run followed consecutive certified mutations from version 1 to 67,319. It started from an empty Registry projection. Every page's witness was checked against the Registry canister's certified data under the IC root, and every version through the admitted pin was present. The final page disclosed additional versions, which were left outside the projection. [Page ledger and result](registry-67319-replay.jsonl)

The replay applied NodeRecord writes and deletes across the whole key family, including nodes with no subnet or Boundary assignment. It found **2,942 active NodeRecords**. Every active record had an operator field and none needed a missing chunk. The targeted operator records all existed. None of the active NodeRecords referenced those four operators. The target principals and executable digests came from the existing retained proposal fixtures. [Removal mutation](https://github.com/dfinity/ic/blob/ab4e805f3c9c43d2ac93f9a0fe142ab42db1d2b6/rs/registry/canister/src/mutations/do_remove_node_operators.rs)

| Proposal | Selected operator records at 67,319 | Projected effect at this pin |
| --- | --- | --- |
| 145700 | mw64v… and gsps3… | Both eligible for deletion |
| 145701 | dvfhx… | Eligible for deletion |
| 145702 | c5ssg… | Eligible for deletion |

These are results of the executable against the reconstructed historical Registry state. The replay establishes neither the individual post-execution deletions nor the basis of an earlier external collection, even though its node count agrees. Original case bytes are preserved.

The run needed **86 sequential public queries**, **78,320,061 reply bytes** and **86.5 seconds** from the development host. The public-query response volume alone was 18.7 times the Reviewer's full 4 MiB foreground source allowance. Reviewer paid no inter-canister cycles for this run. A replicated equivalent would need its own wire-size, prepayment and settled-cost measurements. The ledger records digests and page boundaries from the live verification. To check the certificate chain again, rerun the verifier against the native Registry. This ledger alone does not carry the Registry witnesses.

## Acquisition and resource trade-offs

The pinned implementation returns at most 1,000 versions per page, with a separate size limit that can reduce coverage. Even with a trusted version 28,097 seed, reaching 67,319 needs at least 40 sequential pages. Starting at inception needs at least 68. The response discloses mutations in other key families, and the request has no upper bound on the returned Registry version. An admitted replay would have to stop applying changes exactly at its target pin and handle deletes, unknown versions, and hash-checked chunks for applicable NodeRecords. [Registry page source](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/canister/canister/canister.rs#L289-L355)

The five sampled certified query responses total 5,956,071 bytes. Reviewer currently caps a foreground acquisition at 4 MiB of source bytes. Those samples use the public certified query, for which no Reviewer cycles were charged. They do not measure the replicated `get_changes_since` reply size, execution cost or settlement. The certified export obtains its certificate inside the public query. The existing replicated source adapter would use the separate replicated history method and provenance path. A certified proof imported from a public query would require its own verified evidence admission. [Registry certificate construction](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/canister/canister/canister.rs#L1389-L1394) · [IC certificate API](https://docs.internetcomputer.org/references/ic-interface-spec/abstract-behavior/#system-api-certified-data)

For scale, 40 hypothetical inter-canister replies of the sampled sizes would carry about 35.8 to 56.5 MB. At the published 34-node transmission rate, their response bytes and message overhead alone would account for roughly 93.5 to 147.8 billion cycles. This is a size and tariff sensitivity example. Full pagination, the replicated wire format, temporary prepayment, decoding and storage have not been measured for that route. In comparison, the existing qualified eight-read Administration capture peaks at about 330 billion cycles temporarily and settles around 0.13 to 0.15 billion cycles in the disposable fixture. [34-node tariffs](https://docs.internetcomputer.org/references/cycle-costs/#cost-table) · [Existing capture measurements](../node-operator-evidence.md#focused-qualification)

## Decision

An offline calculation using all 86 recorded page sizes tested what a recent checkpoint could save at this pin. The calculation includes the full final response and reserves 4,490 bytes for the separately measured Administration capture.

| Hypothetical checkpoint | Versions to pin | Recorded pages | Total source bytes | Margin against 4 MiB |
| --- | ---: | ---: | ---: | ---: |
| 66,961 | 358 | 3 | 4,137,464 | 56,840 bytes left |
| 66,335 | 984 | 4 | 5,526,812 | 1,332,508 bytes over |

Registry 66,961 is the oldest recorded page boundary that fits. No authenticated checkpoint was obtained at either boundary. The 56,840-byte margin is before any checkpoint proof or transport overhead. The observation measures one public-query suffix at one pin. Registry churn, page sizes and replicated transport still need separate qualification before defining any production budget.

Keep positive references and operator absence in Package B. Keep complete negative findings unresolved under the current evidence contract. The complete one-off result above is a reference for the three historical proposals. Its measured cost leaves ordinary on-chain acquisition outside the existing request envelope. Keep the replay separate from original saved reviews and the Package B runtime.

For ordinary on-chain reviews, the most direct boundary would be a native versioned proof of complete NodeRecord coverage or a versioned reverse lookup with an absence proof. The current Registry commits its changes as a history tree. Its published query surface exposes no such proof for the current key-family projection. This option needs upstream support. A vetted checkpoint plus strictly bounded native suffix replay is an alternative only once a recent authenticated complete checkpoint exists and the maximum suffix fits measured operational budgets. Benchmark guarded cold and warm paths on a disposable replica before exposing a completion action.

The probe is development-only. It uses the existing JS agent and SDK certificate implementation, has five fixed cursors, and makes no update calls. Run from the repository root with the existing web dependencies and the pinned artifact from a checkout of `dfinity/ic`. Add `--checkpoint-only` to inspect the artifact without any network calls.

```sh
node --check web/measure-registry-node-inventory.mjs
node web/measure-registry-node-inventory.mjs ../ic/rs/registry/local_store/artifacts/mainnet_delta_00-6d-c1.pb
# Explicit historical replay. Stops on a source failure, 160 pages, 192 MiB or the wall-clock budget.
node web/measure-registry-node-inventory.mjs --replay-operator-cases
# Measure suffix sizes from the saved ledger without contacting the Registry.
node web/measure-registry-node-inventory.mjs --analyze-suffix docs/composability/native-node-inventory/registry-67319-replay.jsonl
```
