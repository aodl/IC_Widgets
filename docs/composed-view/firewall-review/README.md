# Firewall Review candidate

IC Widgets owns the Firewall Review UI and source interpretation. The existing standalone frontend can serve `/firewall` as its own certified widget document, with the exact Network Nexus origin as its frame ancestor. The ordinary standalone document stays protected with `frame-ancestors 'none'`. The host can enable the widget through a trusted catalogue entry for that exact path. Its optional input is one proposal ID using `urn:ic-widgets:proposal-ids` major 1. No new canister or Network Nexus runtime feature is required.

The additive reviewer method reads one individual Governance action, pins the Registry head, reads exactly one scope record, and obtains another individual Governance observation. It rejects a live before-state when the proposal becomes ineligible or changes during capture. Failed acquisition retains available source bytes with the limitation. A missing or chunked Registry rule record is unavailable; a present record containing an empty ruleset can be analyzed. Terminal proposals cannot initiate a new historical comparison. The one ingress and at most four source reads use the existing guards, liquid floor, reservations, deadlines and response-byte limits. No acquisition or evidence is added to canister stable state. The browser uses the existing bounded review library and its portable checksum conventions. An imported case has unverified source authenticity.

The widget recognizes executable functions 25, 26 and 27. It uses upstream ordered insertion, descending removal and replacement rules as inspected, including repeated positions. It hashes the original and complete resulting ordered rule lists after encoding each rule with the pinned protobuf field semantics. Its scope analysis identifies containment, overlap and potentially new listed permissions. Later scope, rule generation, ordered compilation and deployed version can change actual behavior. There is no machine-level reachability inference. The optional same-scope check examines up to three observed candidates and labels partial coverage or different baselines.

## Recovered #145100

Signed queries through the IC SDK recovered the full individual Governance response, the historical Registry response explicitly requested at 66344, and the subsequent individual Governance response. The response bodies and local receipt timestamps are bundled with the widget. Governance reported Open on both observations. Query signatures were verified during retrieval. The portable archive retains response bodies and argument/reply digests rather than the query signature envelope. The replacement ZIP was used for the incident scope and expected outcome, not as a raw source.

The retained rule record was written at 59067. Add position 6 produced seven rules from six. The independently computed result SHA-256 was `D72C727E524AF4FAAD574C377A46C1E1C82F9930ABFDCF02358134D5DB1B253F`.

| Prefix | Scoped result at TCP 9090 |
| --- | --- |
| 2600:c00:2:100::/64 | Newly listed allowance |
| 2001:4c08:2003:b09::/64 | Existing covering allowance at position 0 |
| 2602:fb2b::/36 | Existing covering allowance at position 0 |

The cited service and ownership statements are proposer attribution. The result hash verifies mechanical reproduction under the inspected implementation. It cannot establish the deployed firewall, operational need or owner identity.

[Upstream mutation and hash](https://github.com/dfinity/ic/blob/e6b6bfd26f49173d007dea16d0b9b2f91c4009be/rs/registry/canister/src/mutations/firewall.rs) · [Protobuf schema](https://github.com/dfinity/ic/blob/e6b6bfd26f49173d007dea16d0b9b2f91c4009be/rs/protobuf/def/registry/firewall/v1/firewall.proto) · [Registry key mapping](https://github.com/dfinity/ic/blob/e6b6bfd26f49173d007dea16d0b9b2f91c4009be/rs/registry/keys/src/lib.rs) · [Orchestrator](https://github.com/dfinity/ic/blob/e6b6bfd26f49173d007dea16d0b9b2f91c4009be/rs/orchestrator/src/firewall.rs)
