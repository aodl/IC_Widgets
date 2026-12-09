# Proposal review · [#145487](https://dashboard.internetcomputer.org/proposal/145487)

**VOTE** · Pending

**Reviewer summary** · If executed successfully, this instruction would reroute the canister ID ranges of qj5wi to pae4o. It leaves both 13-node rosters and the two subnet records in place. At Registry 67,096, ten observed source ranges overlapped migration entries, which would cause the audited mutation to reject. [#145466](https://dashboard.internetcomputer.org/proposal/145466) requests removal of those ten entries with the same migration trace.

The five checked routing shards establish 11 ranges currently routed to qj5wi. Additional shards were outside this capture, so 11 is a lower bound. The pin also showed cooling down and halt-at-CUP-height flags unset in both subnets. [#145483](https://dashboard.internetcomputer.org/proposal/145483) requests cooling down qj5wi. [#145484](https://dashboard.internetcomputer.org/proposal/145484) and [#145485](https://dashboard.internetcomputer.org/proposal/145485) request halt-at-CUP-height for qj5wi and pae4o, respectively. Those instructions and the pinned flags do not establish a halted CUP, drained streams or synchronized state.

The initial and final Governance replies around 21:18 UTC on 8 December 2026 showed the same Open function-59 instruction. The capture uses anonymous node-signed public queries. Routing shards were supplemented around 21:27 UTC at the same pin. Destination recovery, propagation, source deletion and service health remain outside this review. [Operation context](https://forum.dfinity.org/t/subnet-splitting-and-subnet-merging/76708) · [Related recorder installation #145488](https://dashboard.internetcomputer.org/proposal/145488)
