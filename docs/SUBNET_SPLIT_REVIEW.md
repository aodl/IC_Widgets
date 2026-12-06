# Subnet Split Review development checkpoint

This branch starts at IC Widgets PR #28 revision `670d1f85154dd1e8a69902b042186c3a075f1623` for the accepted publication changes. Main was `e03bb2fbdf0e5e56842e7d1456301902c23956b5`. The lifecycle candidate in PR #27 stays independent. Network Nexus main stays at `8e3068859edc2d907310b212b50609319fe53999`.

## Executable contract

Governance function 56 dispatches to the Registry `split_subnet` method. The pinned source is `aa5de7560843f05feb2320b51b784df9d348d91f`. The actual wire payload for #145276 decodes as that function and contains a source principal, 13 destination node principals, 10 canister ID ranges and the default initial DKG location. The source membership keeps its identity. Initial DKG establishes the new subnet identity during execution. Nodes move within the IC.

- [Governance enum](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/nns/governance/proto/ic_nns_governance/pb/v1/governance.proto)
- [Governance dispatch](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/nns/governance/src/proposals/execute_nns_function.rs)
- [Registry split mutation](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/registry/canister/src/mutations/do_split_subnet.rs)
- [Routing shards and migration records](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/registry/helpers/src/routing_table.rs)

The pinned mutation checks source type, signing keys, rental cost schedule, halted state, enabled flag and an explicit DKG subnet, when supplied. It rechecks Registry records around asynchronous DKG. The destination inherits material settings including replica version, subnet type, execution and ingress limits, timing, access lists and cycles cost schedule. It creates fresh cryptographic state, clears chain-key configuration, and starts without the source halt and cooldown flags. The installed production module hashes were captured but were not mapped to a reproducible build at the inspected revision. The Registry feature flag therefore remains unverified on the deployed executable.

The active routing representation uses the `canister_ranges_` key family. A successful read of `routing_table` is not complete routing coverage. The public canister-ID lookup takes an ID at the current state, not a Registry pin, and does not enumerate a subnet's ranges. No complete, bounded shard enumeration was established for this capture. Payload range shape and overlaps can be evaluated. Range ownership and remaining source routing coverage stay unavailable. The explicit pinned migration record is a distinct check.

## Retained case

The four executable proposals were observed Open before and after the source acquisition. The raw reply bytes, payloads, digest receipts and signer-verified query acquisition timestamps were saved locally. Reproducibility of the decode and analysis is supported by those bytes. The archive does not carry the signed transport envelopes for re-verifying the original query signatures independently.

At Registry 66,961 the source had 13 members. Its mutation version is 66,582. The three prep ZIPs supplied by the reviewer had complete 110-subnet assignment coverage and matching manifests. Their payload digests, pin and target match the retained Governance replies. The archived checks describe registered assignments at that pin and do not show that later additions are synchronised. No portable prep case files were included. The three unchanged ZIPs and the captured Registry record supply distinct evidence.

The observed 13-node parent does not satisfy the membership condition. The explicit preparatory order yields 13 → 16 → 20 → 26. The two disjoint 13-node results use the same projected parent and existing topology engine. No later 26-node observation has been substituted for the projection.

## Replay and release boundary

The deterministic review uses the common Membership transition and topology calculations. The preparatory sequence is capped at three explicitly chosen proposals and requires matching Registry pins. The original captured roster and projection stay separate. No caller-supplied result is accepted by a production service.

```sh
cargo run --release --locked -p nexus-review-engine --example replay_subnet_split -- CAPTURE_DIR 66961 145276 145273 145274 145275 > split-analysis.json
node web/browser-split-replay.mjs split-analysis.json OUTPUT_DIRECTORY
```

The browser harness draws both neutral child maps through the shared renderer and uses the shared ZIP and Markdown table tools. It emits a deterministic offline package without changing the installed Inspector, Map, Activity, Reviewer API or Network Nexus host. The production review library and its earlier packages are untouched.

A subsequent slice still needs the bounded replicated acquisition contract and independent proof of deployment applicability. Integrate the Split mode into the existing standalone and Inspector paths and the existing case store, then test the two Map scene bindings with a case-scoped result identity, not a fabricated subnet principal. Network Nexus should need catalogue data only. Activity executable-discovery support and the reported live-editor return-value error still need isolated, reproducible tests. Existing production resource limits, exact package checks and a fresh preflight apply to any future installation proposal.
