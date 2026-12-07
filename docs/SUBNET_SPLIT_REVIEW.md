# Subnet Split Review

The split reviewer is installed for Inspector, Standalone and the prepared Network Nexus composition. [Production release record](https://github.com/aodl/IC_Widgets/tree/e66a0600de348da3c34dfe4b85a939ff30857bcb/combined-split-release/production-installation)

The [PR #30 frontend correction](https://github.com/aodl/IC_Widgets/pull/30) is installed on Inspector and Standalone. Network Nexus routes both native result scenes to its existing Map frames. Saved native cases restore both maps at their original Registry pin, and new PNG exports keep cartography below each header. The capture control retains its selection during a bounded wait, and the saved editor offers a return to live capture. Generated publication text groups related findings while retaining the evidence limits. [Production verification](https://github.com/aodl/IC_Widgets/tree/6d830e920294910b9b1ac11dc749cc16497185d8/split-review-qualification/production-release)

Production verification restored the native #145276 case at Registry 66,969. It retains an observed 13-node parent and the explicit preparation sequence that projects 26 nodes before a 13 + 13 split. The corrected exporter prepared revision `55c52feb5107`, while the earlier revision `a446a8ccc1dc` remained retrievable byte-for-byte. Routing ownership, deployed feature enablement and operational synchronisation remain unverified.

It records one proposal, the before-state, both child results and one reviewer draft. It uses the existing Reviewer admission, call, source-byte and result limits, the deterministic Membership topology engine, the map renderer and the browser review database. Split imports and prepared revisions have versioned identities, and no existing case rows or packages need migration.

The [accepted offline checkpoint](https://github.com/aodl/IC_Widgets/tree/aa7bbafef22e232fd1aaf0df61c5e527e1dc04fd/subnet-split-145276) contains the original raw evidence, exact digests and unchanged supplied Membership review ZIPs. Open that checkpoint's `technical-evidence.json` using Saved split reviews and Open portable split case to view #145276 without an IC source call. The runtime recognizes the exact evidence-file digest. It renders a new prepared package when requested and preserves the checkpoint ZIP.

The observed pae4o roster at Registry 66,961 had 13 nodes and did not meet the split membership prerequisite. The projection applies #145273, #145274 and #145275 in the stated order. Its sizes are 13 → 16 → 20 → 26, then 13 + 13. Both results use the same projected 26 nodes and original pinned topology evidence. The original complete assignment check covered 110 listed consensus subnets. Synchronisation between stages remains unverified.

## Executable contract

Governance function 56 dispatches to the Registry `split_subnet` method. The pinned source is `aa5de7560843f05feb2320b51b784df9d348d91f`. The actual wire payload for #145276 decodes as that function and contains a source principal, 13 destination node principals, 10 canister ID ranges and the default initial DKG location. The source membership keeps its identity. Initial DKG establishes the new subnet identity during execution. Nodes move within the IC.

- [Governance enum](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/nns/governance/proto/ic_nns_governance/pb/v1/governance.proto)
- [Governance dispatch](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/nns/governance/src/proposals/execute_nns_function.rs)
- [Registry split mutation](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/registry/canister/src/mutations/do_split_subnet.rs)
- [Routing shards and migration records](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/registry/helpers/src/routing_table.rs)

The pinned mutation checks source type, signing keys, rental cost schedule, halted state, enabled flag and an explicit DKG subnet, when supplied. It rechecks Registry records around asynchronous DKG. The destination inherits material settings including replica version, subnet type, execution and ingress limits, timing, access lists and cycles cost schedule. It creates fresh cryptographic state, clears chain-key configuration, and starts without the source halt and cooldown flags. The installed production module hashes were captured but were not mapped to a reproducible build at the inspected revision. The Registry feature flag therefore remains unverified on the deployed executable.

## Runtime source scope

`observe_subnet_split` accepts one function 56 proposal and zero to three explicitly ordered preparation IDs. It brackets the Registry pin with Governance identity, lifecycle and payload digest checks. The live path uses the existing replicated clients, validates the pinned raw parent and migration records, checks incoming assignments only for explicitly supplied preparation, and resolves registered topology with the existing pinned record cache. Terminal proposals cannot establish a new historical baseline. A capture that outlives the browser request has to be attempted again. An already saved case can reopen without historical source acquisition.

Compatibility uses the existing 120 second deadline, 384 receipts, 4 MiB source budget, 128 nodes and 1 MiB result budget. No stable Reviewer data changes are required. The accepted recorded case does not expand those limits. The browser retains the current observation and exact executable bytes, and the prepared ZIP binds both PNGs, the neutral or user-edited Markdown, the case and technical evidence. New portable imports are checked by the bounded Reviewer validator, which decodes the preserved Registry reply, binds the exact parent key and mutation version to the retained receipt, replays the preparation instructions and recomputes the full comparison and prerequisite findings. It performs no Governance or Registry reads. This checks the internal content, including both parent calculations, and cannot authenticate the supplied source observations. After the exact portable body digest is accepted locally, reopening uses that separate browser-held digest and works offline. The fixed #145276 replay uses the published technical-evidence file digest to recognize only that archive. The recorded analysis identity remains separate from the portable file digest. Older experimental portable envelopes without the raw Registry reply can still be read as raw evidence. Content validation for a new import requires the raw reply.

The Registry [routing helper](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/registry/helpers/src/routing_table.rs) enumerates the canister-range key family through the internal Registry client. The [public Registry canister](https://github.com/dfinity/ic/blob/aa5de7560843f05feb2320b51b784df9d348d91f/rs/registry/canister/canister/canister.rs) can return a known value at a version and return bounded pages of changes. It does not expose the internal family lookup as a replicated read. The current subnet lookup is useful for a current point lookup and cannot establish version-pinned range ownership, gaps, or the remaining source ranges. A known complete shard inventory and pinned values could establish coverage at roughly one read per shard plus any chunks, but the relevant key count and resulting end-to-end cost cannot be established from the public interface without a complete starting index or replay. No shard scanning was added. Range shape, order and disjointness are still checked. Ownership and the deployed feature flag remain qualified. Migration evidence is read independently.

## Optional observation during the operation

An operator with the existing read-only source tooling can deliberately attempt one new observation if the expanded parent is visible before split execution.

1. Read the split and the three preparation proposals individually from Governance using the same signed read procedure as the checkpoint. Record replies, payload hashes and observation times. Require the split to remain Open or Adopted without any execution timestamp. Require prep completion only if that was actually observed.
2. Read the current Registry head and request the exact source subnet record at that explicit version. Record the response bytes, requested version, record mutation version, digest and time. Fetch the required node metadata and migration evidence at that same pin using the accepted finite source set. Reuse exact-version bytes already held. Keep timing and unavailable checks explicit.
3. Recheck the split's lifecycle and executable digest after the source reads. Retain the attempt as a before-state only if the parent has 26 actual members and the enclosing observations establish the pre-execution basis. Diff the actual roster against the earlier projection. Store both observations separately. If a contemporaneous capture is unavailable, keep the projected review and report the gap.

This procedure needs no polling, new collector or upgrade. It does not prove synchronisation, allocation readiness or routing validity.

## Reproduce the original checkpoint

```sh
cargo run --release --locked -p nexus-review-engine --example replay_subnet_split -- CAPTURE_DIR 66961 145276 145273 145274 145275 > split-analysis.json
node web/browser-split-replay.mjs split-analysis.json OUTPUT_DIRECTORY
```

## Deployment and compatibility

- The Nexus release changes the catalogue and prepared view only. A split Inspector and two instances of the existing Map runtime use a case-scoped result scene without a fabricated destination principal. Existing ports and sandbox grants are preserved.
- The verified installation order starts with Reviewer. Inspector, Standalone and Map follow before exposing the trusted catalogue. Activity uses the existing read contract and need not be upgraded just for the new prepared view. No host JavaScript changes are necessary.
- The installed ancestry includes Boundary lifecycle PR #27, publication PR #28 and Split Review PR #29. The Membership editor input correction is a separately identifiable commit.
- Split cases enter the existing saved-review selection and bounded bulk preparation. Each bulk item carries the same two-map package as the editor. The per-case chooser supports deletion of split cases, their drafts and their packages. The forum copy can use separate X post or photo URLs, or the same post for both maps. The ZIP retains relative PNG references. The publication record binds both map digests to the entered forum reply and X links.
- The prepared view keeps stacked cards with Focus and Return. The existing two-column layout leaves the third card on a second row. The sidebar would constrain the review editor to its narrow navigation column. Standalone renders the two interactive result maps internally and the composed Inspector uses the two external Map widgets.
