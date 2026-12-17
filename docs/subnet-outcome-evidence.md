# Subnet outcomes and decentralisation evidence

The current subnet, Membership, Split and Merge experiences can share a roster disclosure. The denominator is the accepted roster for the labelled outcome. Keep unavailable operator, provider, facility and geography data visible instead of compressing the denominator. This boundary keeps Nexus responsible for composition and typed links. [Shared topology qualification](https://github.com/aodl/IC_Widgets/blob/e9a45ccc74e0b98faf3db26a98ba9b113e8d817a/docs/composability/current-subnet-topology.md)

| Operation | Outcome to analyse | Evidence a review must keep separate |
| --- | --- | --- |
| Membership | The resulting roster after the accepted additions and removals | Target membership at the pin, assignment checks, and coverage of both rosters |
| Split | Each resulting committee against the accepted parent | Observed parent, projected intermediate preparation and each resulting committee |
| Merge | Routing changes and the destination's existing hosting committee | Both observed rosters, routing ranges actually checked, and overlap evidence tied to each scan |
| Creation | Proposed new committee from the executable node list | Candidate metadata at an admitted pin, assignment checks, DKG and resulting subnet identity |

## Subnet creation acceptance boundary

The pinned Governance dispatch calls Registry's create-subnet mutation. The executable supplies the proposed nodes. Registry validates they are registered and do not already belong to another subnet or hold API Boundary roles. It sets up initial DKG and then uses the generated subnet ID unless the executable supplies an override. It writes a new subnet record and updates the Registry subnet list and routing table as part of the mutation. [Governance dispatch](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/nns/governance/src/proposals/execute_nns_function.rs#L480-L501) · [Registry mutation and prerequisites](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/canister/src/mutations/do_create_subnet.rs#L52-L262)

Begin with a pinned executable and its candidate roster. Feed that roster through the existing registered-topology disclosure. The proposed outcome has one roster denominator and no observed parent. A supplied override is a requested ID until matched to execution. A generated ID needs actual execution evidence. If the earlier Registry pin is unavailable, present the instruction and its candidate roster without deriving historical assignment or provider claims from today's Registry.

Qualification should cover a complete candidate roster, missing metadata, a node already assigned to a subnet or Boundary role, a missing override, and successful publication matched to observed Registry evidence. The 21:48 UTC Governance observation yielded no awaiting-decision proposal to qualify against. Keep creation out of automatic preparation until an admitted fixture validates this path end to end.

### Historical creation cases and native evidence boundary

A bounded native Governance query on 17 December returned no proposal record for #30937, #94884 or #141306. The public dashboard still describes an executed system subnet, an executed application subnet and a rejected cloud-engine proposal, respectively. These are useful requirements examples. They do not establish the original executable bytes or a historical Registry pin for our workflow. [System example](https://dashboard.internetcomputer.org/proposal/30937) · [Application example](https://dashboard.internetcomputer.org/proposal/94884) · [Cloud-engine example](https://dashboard.internetcomputer.org/proposal/141306)

The cloud-engine example documents another reason to derive the visible outcome from the executable. It uses CreateSubnet with a cloud-engine type and four requested nodes. Show registered geography and provider composition when pinned evidence exists. Apply consensus committee thresholds only when the admitted type establishes a consensus subnet. Keep rejected, proposed and observed outcomes distinct. A synthetic qualification fixture may exercise these paths if its provenance remains explicit. [Proposal type](https://docs.internetcomputer.org/references/nns-proposal-types/#topic-subnetmanagement)
