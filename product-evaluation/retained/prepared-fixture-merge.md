# Proposal review · [#92](https://dashboard.internetcomputer.org/proposal/92)

**VOTE**: Pending

**TLDR**: Resolve the routing overlap before proceeding.

Synthetic routing merge

Open at the Governance observation 2026-12-11 10:44:12.157 UTC.

Registry 12 · lifecycle bracket retained.

Final Governance observation 2026-12-11 10:44:12.157 UTC.

## Proposed hosting committee

If the routing instruction executes successfully, the destination’s existing 13-node committee would host both workloads. The destination committee and its registered topology stay the same.

Before the instruction, the source’s 13-member committee hosts its routed workload. After the instruction, that workload would share the 13-member destination committee. Range counts do not measure actual load.

**Source** · `mguj2-yqaai-lbmfq-wcylb-mfqwc-ylbmf-qwcyl-bmfqw-cylbm-fqwcy-lae`

**Destination** · `maowa-7yaam-lbmfq-wcylb-mfqwc-ylbmf-qwcyl-bmfqw-cylbm-fqwcy-lae`

If executed successfully, this instruction changes canister routing from the source to the destination. Both Registry subnet records and their node rosters remain in place.

Checked routing shards yielded 1 distinct source range. The routing inventory is incomplete.

1 observed source range overlaps 1 migration entry. The audited mutation rejects while those overlaps remain.

Range counts describe address coverage. Canister count and load require separate observations.

Registry flags describe configuration. Halted CUP attainment, recovery, synchronization, subnet deletion and service health require separate operational evidence.

![Projected hosting committee](proposal-92-projected-hosting-committee-registry-12.png)

| Registered topology | Source before | Destination before and result |
| --- | --- | --- |
| Operators · distinct groups | 1 | 1 |
| Operators · largest known group | 13 (100.0%) | 13 (100.0%) |
| Operators · coverage | 13 recorded · 0 unresolved | 13 recorded · 0 unresolved |
| Operators · groups over one third | 1 · threshold 5 | 1 · threshold 5 |
| Operators · groups at fault-budget threshold | 1 · threshold 5 | 1 · threshold 5 |
| Providers · distinct groups | 1 | 1 |
| Providers · largest known group | 13 (100.0%) | 13 (100.0%) |
| Providers · coverage | 13 recorded · 0 unresolved | 13 recorded · 0 unresolved |
| Providers · groups over one third | 1 · threshold 5 | 1 · threshold 5 |
| Providers · groups at fault-budget threshold | 1 · threshold 5 | 1 · threshold 5 |
| Data centres · distinct groups | 1 | 1 |
| Data centres · largest known group | 13 (100.0%) | 13 (100.0%) |
| Data centres · coverage | 13 recorded · 0 unresolved | 13 recorded · 0 unresolved |
| Data centres · groups over one third | 1 · threshold 5 | 1 · threshold 5 |
| Data centres · groups at fault-budget threshold | 1 · threshold 5 | 1 · threshold 5 |
| Data-centre owners · distinct groups | 1 | 1 |
| Data-centre owners · largest known group | 13 (100.0%) | 13 (100.0%) |
| Data-centre owners · coverage | 13 recorded · 0 unresolved | 13 recorded · 0 unresolved |
| Data-centre owners · groups over one third | 1 · threshold 5 | 1 · threshold 5 |
| Data-centre owners · groups at fault-budget threshold | 1 · threshold 5 | 1 · threshold 5 |
| Countries · distinct groups | 1 | 1 |
| Countries · largest known group | 13 (100.0%) | 13 (100.0%) |
| Countries · coverage | 13 recorded · 0 unresolved | 13 recorded · 0 unresolved |
| Countries · groups over one third | 1 · threshold 5 | 1 · threshold 5 |
| Countries · groups at fault-budget threshold | 1 · threshold 5 | 1 · threshold 5 |
| Continents · distinct groups | 1 | 1 |
| Continents · largest known group | 13 (100.0%) | 13 (100.0%) |
| Continents · coverage | 13 recorded · 0 unresolved | 13 recorded · 0 unresolved |
| Continents · groups over one third | 1 · threshold 5 | 1 · threshold 5 |
| Continents · groups at fault-budget threshold | 1 · threshold 5 | 1 · threshold 5 |
| Registered location pairs | 78 of 78 | 78 of 78 |
| Shortest registered distance | 0 km | 0 km |
| Mean registered distance | 0 km | 0 km |
| Longest registered distance | 0 km | 0 km |

Shares use each full committee. The ≥ sign marks a lower bound when some registrations are unresolved. The two concentration measures count groups needed to reach their stated node thresholds. Geographic distances describe registered locations.

<details>
<summary>Operators by registered group</summary>

| Committee | Group | Members |
| --- | --- | --- |
| Source before | z2suv-6aaae-lrofy-xc4lr-ofyxc-4lrof-yxc4l-rofyx-c4lro-fyxc4-lqe | 13 (100.0%) |
| Destination before and result | z2suv-6aaae-lrofy-xc4lr-ofyxc-4lrof-yxc4l-rofyx-c4lro-fyxc4-lqe | 13 (100.0%) |

</details>

<details>
<summary>Providers by registered group</summary>

| Committee | Group | Members |
| --- | --- | --- |
| Source before | k626g-zqaae-mbqga-ydamb-qgayd-ambqg-aydam-bqgay-dambq-gayda-mae | 13 (100.0%) |
| Destination before and result | k626g-zqaae-mbqga-ydamb-qgayd-ambqg-aydam-bqgay-dambq-gayda-mae | 13 (100.0%) |

</details>

<details>
<summary>Data centres by registered group</summary>

| Committee | Group | Members |
| --- | --- | --- |
| Source before | example | 13 (100.0%) |
| Destination before and result | example | 13 (100.0%) |

</details>

<details>
<summary>Data-centre owners by registered group</summary>

| Committee | Group | Members |
| --- | --- | --- |
| Source before | Fixture owner | 13 (100.0%) |
| Destination before and result | Fixture owner | 13 (100.0%) |

</details>

<details>
<summary>Countries by registered group</summary>

| Committee | Group | Members |
| --- | --- | --- |
| Source before | GB | 13 (100.0%) |
| Destination before and result | GB | 13 (100.0%) |

</details>

<details>
<summary>Continents by registered group</summary>

| Committee | Group | Members |
| --- | --- | --- |
| Source before | EU | 13 (100.0%) |
| Destination before and result | EU | 13 (100.0%) |

</details>

| Subnet | Registered members | Cooling down | Halt at CUP height | Halted |
| --- | --- | --- | --- | --- |
| mguj2-yqaai-lbmfq-wcylb-mfqwc-ylbmf-qwcyl-bmfqw-cylbm-fqwcy-lae | 13 | False | False | False |
| maowa-7yaam-lbmfq-wcylb-mfqwc-ylbmf-qwcyl-bmfqw-cylbm-fqwcy-lae | 13 | False | False | False |

[Source subnet registered roster](proposal-92-source-registered-roster-registry-12.png)

[Destination subnet registered roster](proposal-92-destination-registered-roster-registry-12.png)

Routing coverage is limited to shards found in one recent Registry changes page.

Reviewer used replicated inter-canister source reads.
