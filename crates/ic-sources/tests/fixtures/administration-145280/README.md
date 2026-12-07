# Proposal 145280 development evidence

These are exact response bytes from anonymous public queries on 2026-12-07 UTC. They are development fixtures and carry no claim of a certified replicated observation or an atomic cross-canister baseline.

- Governance `rrkah-fqaaa-aaaaa-aaaaq-cai`, `get_proposal_info(145280)`. Initial receipt 2026-12-07T21:10:18Z. Final receipt 2026-12-07T21:12:10Z. Both replies report open with no execution timestamp. Collected using the pinned Governance Candid and `dfx --identity anonymous canister call --network ic --query --output raw`.
- Governance `list_node_providers()`. Initial receipt 2026-12-07T21:11:41Z. Final receipt 2026-12-07T21:12:10Z. The responses match byte for byte. The new provider principal is absent and the named predecessor is present with the explicit account in the proposal.
- Registry `rwlgt-iiaaa-aaaaa-aaaaa-cai`, `get_latest_version` and two `get_value` protobuf requests at Registry 67059. The JS agent verified query signatures. See the recorded request keys, mutation versions and times in `registry-observation.json`.
- Relationship coverage is limited to the two operator keys supplied in the announcement. This capture does not enumerate registered nodes or check assignments, global provider dependencies, the open proposal queue, or the claimed proof transfer.
