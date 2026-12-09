# Merge evidence and lifecycle scope

The original capture pinned Registry 67,096 on 8 December, using the Governance
rows below. All six initial and final observations were Open with both
execution and failure timestamps zero. All times are UTC. Within every row's
bracket the capture observed the Registry head at 21:18:50.741, the legacy
routing table at 21:18:50.903, the migration record at 21:18:50.948, the subnet
list at 21:18:51.059, the qj5wi record at 21:18:51.085 and the pae4o record at
21:18:51.105. This is a bracket of separate source observations.

| Proposal | First to final, 21:18 UTC | Instruction and comparison basis |
| --- | --- | --- |
| #145466 | 50.305 to 51.446 | Function 29, complete ten migrations with trace pae4o → qj5wi. Pinned migration entries are the applicable baseline. |
| #145483 | 50.335 to 52.134 | Function 7, qj5wi cooling down false → requested true at 67,096. |
| #145484 | 50.309 to 51.486 | Function 7, qj5wi halt at CUP height false → requested true at 67,096. Configuration is compared against the independently captured source record. |
| #145485 | 50.311 to 51.277 | Function 7, pae4o halt at CUP height false → requested true at 67,096. Configuration is compared against the independently captured destination record. |
| #145487 | 50.324 to 51.296 | Function 59, route qj5wi ranges to pae4o. The roster and migration record are in the bracket. The relevant routing shards are a same-version supplement. |
| #145488 | 50.314 to 52.154 | Native InstallCode instruction. The target and hashes are decoded from Governance. Hosting readiness, permissions, controller context and source-to-Wasm verification have no baseline in this capture. |

The function-7 payloads omit the other displayed options, including direct
`is_halted` changes. All three use the observed version as a standalone
before-state. An ordered result following an earlier proposal has no captured
baseline here.

The #145466 payload SHA-256 is
`43318cc19b366c3aeb942180cc0f55962a4903f500e77d8437ded0b2822951d3`.
The ten requested start/end ranges and ordered migration trace match all ten
migration entries intersecting the observed qj5wi routing inventory. The
[original decoded summary](https://github.com/aodl/IC_Widgets/blob/a64ca3152828898c5f379de12d30de56de350b7b/crates/ic-sources/tests/fixtures/subnet-operations-67096/summary.json)
lists the full range endpoints. Under the audited Registry mutation, an
intersecting migration entry blocks the routing change. Completing the matching
entries would clear these observed overlaps if the cleanup executes
successfully against that state. Other prerequisites and additional shards
remain outside this inference.
[Cleanup mutation](https://github.com/dfinity/ic/blob/208b86177fb0b5c28eb8b4ea6b9a67c0962319fa/rs/registry/canister/src/mutations/complete_canister_migration.rs) · [Merge mutation](https://github.com/dfinity/ic/blob/208b86177fb0b5c28eb8b4ea6b9a67c0962319fa/rs/registry/canister/src/mutations/merge_subnets.rs)

One page of changes after 67,046 returned five routing shard keys. The five
pinned values were observed from 21:27:12.763 to 21:27:13.163, with later
Governance replies from 21:27:13.565 to 21:27:13.587. They establish lower
bounds of 11 ranges for qj5wi and 11 for pae4o. The legacy routing table's last
mutation was 51,979. Full routing key enumeration and fleet completeness are
unknown. The same-pin node, operator and data-centre observations for the
contextual maps form a further supplement ending at 21:36:21.373. The maps
depict both registered 13-node rosters.

The fresh 9 December sample at 07:08:14–16 UTC used 18 read-only public
queries. All six related proposals were again Open at the two endpoints. The
67,111 migration value remained at mutation 67,047 with the same value SHA-256
`a300edad35b8bd21efe424af3243fabcae96cf8f91385fa11ccf8cf4a01f6bea`.
This confirms persistence of the ten recorded entries at the later pin. It
leaves the original pin, brackets, raw instructions, routing receipts and map
supplement intact.

The SDK verified node query signatures against the pinned IC root during
acquisition. Request and reply hashes, exact payload comparison, range
matching and Registry version checks give separate evidence of internal
consistency. Receipts identify each queried canister, method and observation
time. The public queries have neither atomic cross-canister timing nor
replicated inter-canister provenance. The retained argument and reply bytes
are distinct from the signed transport envelopes. The disposable candidate
runtime replay is a separate execution check.

Function 59 changes routing while leaving both subnet records and rosters in
place in the audited mutation. The wider operation's halted CUP, synchronised
state, stream readiness, destination recovery, source deletion and service
readiness require independent evidence.
