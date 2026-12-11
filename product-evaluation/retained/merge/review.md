# Proposal review · [#145487](https://dashboard.internetcomputer.org/proposal/145487)

**VOTE**: Pending

Merge subnet qj5wi into subnet pae4o

Open at the Governance observation 2026-12-08T21:18:50.324Z.

Registry 67096 · lifecycle bracket retained.

Final Governance observation 2026-12-08T21:18:51.296Z.

## Proposed hosting committee

If the routing instruction executes successfully, the destination’s existing 13-node committee would host both workloads. The destination committee and its registered topology stay the same.

Before the instruction, the source’s 13-member committee hosts its routed workload. After the instruction, that workload would share the 13-member destination committee. Range counts do not measure actual load.

**Source** · `qj5wi-pyua5-sua37-74fbc-yr3we-tgfdp-evua6-7e5ky-sv6r5-ofbti-oae`

**Destination** · `pae4o-o6dxf-xki7q-ezclx-znyd6-fnk6w-vkv5z-5lfwh-xym2i-otrrw-fqe`

If executed successfully, this instruction changes canister routing from the source to the destination. Both Registry subnet records and their node rosters remain in place.

Checked routing shards yielded 11 distinct source ranges. The routing inventory is incomplete.

10 observed source ranges overlap 10 migration entries. The audited mutation rejects while those overlaps remain.

Range counts describe address coverage. Canister count and load require separate observations.

Registry flags describe configuration. Halted CUP attainment, recovery, synchronization, subnet deletion and service health require separate operational evidence.

![Projected hosting committee](proposal-145487-projected-hosting-committee-registry-67096.png)

Full topology distributions are unavailable in this retained evidence.

| Subnet | Registered members | Cooling down | Halt at CUP height | Halted |
| --- | --- | --- | --- | --- |
| qj5wi-pyua5-sua37-74fbc-yr3we-tgfdp-evua6-7e5ky-sv6r5-ofbti-oae | 13 | False | False | False |
| pae4o-o6dxf-xki7q-ezclx-znyd6-fnk6w-vkv5z-5lfwh-xym2i-otrrw-fqe | 13 | False | False | False |

[Source subnet registered roster](proposal-145487-source-registered-roster-registry-67096.png)

[Destination subnet registered roster](proposal-145487-destination-registered-roster-registry-67096.png)

**Historically recorded related proposals**

- [#145466](https://dashboard.internetcomputer.org/proposal/145466) · Remove the ten overlapping migration entries

- [#145483](https://dashboard.internetcomputer.org/proposal/145483) · Set qj5wi cooling down

- [#145484](https://dashboard.internetcomputer.org/proposal/145484) · Set qj5wi halt at CUP height

- [#145485](https://dashboard.internetcomputer.org/proposal/145485) · Set pae4o halt at CUP height

- [#145488](https://dashboard.internetcomputer.org/proposal/145488) · Install the retrospective merge recorder

Anonymous public IC queries with SDK query-signature verification. The recorded Governance bracket, routing and location observations were taken separately at the stated times.
