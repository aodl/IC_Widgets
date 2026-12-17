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

## Acquisition and resource trade-offs

The pinned implementation returns at most 1,000 versions per page, with a separate size limit that can reduce coverage. Even with a trusted version 28,097 seed, reaching 67,319 needs at least 40 sequential pages. Starting at inception needs at least 68. The response discloses mutations in other key families, and the request has no upper bound on the returned Registry version. An admitted replay would have to stop applying changes exactly at its target pin and handle deletes, unknown versions, and hash-checked chunks for applicable NodeRecords. [Registry page source](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/canister/canister/canister.rs#L289-L355)

The five sampled certified query responses total 5,956,071 bytes. Reviewer currently caps a foreground acquisition at 4 MiB of source bytes. Those samples use the public certified query, for which no Reviewer cycles were charged. They do not measure the replicated `get_changes_since` reply size, execution cost or settlement. The certified export obtains its certificate inside the public query. The existing replicated source adapter would use the separate replicated history method and provenance path. A certified proof imported from a public query would require its own verified evidence admission. [Registry certificate construction](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/canister/canister/canister.rs#L1389-L1394) · [IC certificate API](https://docs.internetcomputer.org/references/ic-interface-spec/abstract-behavior/#system-api-certified-data)

For scale, 40 hypothetical inter-canister replies of the sampled sizes would carry about 35.8 to 56.5 MB. At the published 34-node transmission rate, their response bytes and message overhead alone would account for roughly 93.5 to 147.8 billion cycles. This is a size and tariff sensitivity example. Full pagination, the replicated wire format, temporary prepayment, decoding and storage have not been measured for that route. In comparison, the existing qualified eight-read Administration capture peaks at about 330 billion cycles temporarily and settles around 0.13 to 0.15 billion cycles in the disposable fixture. [34-node tariffs](https://docs.internetcomputer.org/references/cycle-costs/#cost-table) · [Existing capture measurements](../node-operator-evidence.md#focused-qualification)

## Decision

Keep positive references and operator absence in Package B. Keep complete negative findings unresolved under the current evidence contract. A one-off development replay from inception can establish a reference inventory if a real follow-up case justifies downloading and verifying the intervening history. Its result should carry the exact pin and verifiable provenance, and stay separate from original saved review bytes.

For ordinary on-chain reviews, the most direct boundary would be a native versioned proof of complete NodeRecord coverage or a versioned reverse lookup with an absence proof. The current Registry commits its changes as a history tree. Its published query surface exposes no such proof for the current key-family projection. This option needs upstream support. A vetted checkpoint plus strictly bounded native suffix replay is an alternative only once a recent authenticated complete checkpoint exists and the maximum suffix fits measured operational budgets. Benchmark guarded cold and warm paths on a disposable replica before exposing a completion action.

The probe is development-only. It uses the existing JS agent and SDK certificate implementation, has five fixed cursors, and makes no update calls. Run from the repository root with the existing web dependencies and the pinned artifact from a checkout of `dfinity/ic`. Add `--checkpoint-only` to inspect the artifact without any network calls.

```sh
node --check web/measure-registry-node-inventory.mjs
node web/measure-registry-node-inventory.mjs ../ic/rs/registry/local_store/artifacts/mainnet_delta_00-6d-c1.pb
```
