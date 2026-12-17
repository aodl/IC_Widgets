# Proposal 145747 · Evidence and live walkthrough

Reviewed on 17 December 2026 as one representative API Boundary version rollout from the monitor's initial baseline. No pre-execution Registry snapshot was retained for this proposal.

## What the ordinary production interface showed

Started at [production Network Nexus](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/). The paused overview showed older proposals 145680 and 145679 and indicated that a fresh Governance observation was needed. It did not surface 145747. Used Workspace, Subnet operations review, then entered 145747 and selected Inspect once.

The result showed Executed and NNS function 47. The instruction-only view displayed the proposer title and marked the affected scope unresolved. The visible result did not establish the target principal, requested registered version or voting eligibility. The view offered Markdown and ZIP as for other instruction-only results. This walkthrough records the displayed state. [Live desktop capture](nexus-instruction.png)

## Separately obtained native observations

- One direct Governance query captured the executed status, accepting-votes reward status and observed deadline. Decoding the retained Candid payload established one target principal and the requested version. The exact payload bytes and digest accompany the status observation. [Governance evidence](governance-evidence.json)
- A later direct Registry query established head 67,449. Two reads at that pin returned the target's API Boundary record and the requested version's election record. The corresponding record versions were 67,411 and 67,310. These point reads establish the registered configuration in that later observation. The SDK used node-signed query responses. This is separate from an original-pin case or a certified prepared result. [Registry evidence](registry-evidence.json)
- The pinned upstream mutation validates that each target already has an API Boundary record and that the release is elected, then changes the version field. There is no roster or geographic change to map. The technical review covers this operational change. Release code, the previous configuration, the running version and health were outside what the available evidence established. [Registry mutation](https://github.com/dfinity/ic/blob/48530014fe896aef904ed6ccb44110080d9276ee/rs/registry/canister/src/mutations/do_update_api_boundary_nodes_version.rs#L39-L72)

## Smallest reusable improvement

Interpret function 47 in the existing specialist and display the affected node IDs, count and requested registered version from the executable. Where evidence exists, distinguish the original and later Registry observations, including release election and configured node version. Keep running software and health independently qualified. Display observed voting eligibility separately from execution.

Use 145747 as the first acceptance example for the repeated single-node rollouts. Include a replay with multiple targeted nodes and one with unavailable Registry evidence. The ordinary review should explain the requested change without requiring a manual payload decode or expanding the source scope.
