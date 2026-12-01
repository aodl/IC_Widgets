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

## Disposable verification and release scope

The certified rehearsal verified the ordinary standalone document, the Firewall document and both of its referenced content-addressed assets. Chromium replayed the recorded case without source calls. The actual sandboxed Nexus iframe then captured a fixture copy, generated its evidence ZIP and reopened the result after reload. File digests were verified after the browser download. The fixture reused the authentic wire instruction and rule content at a synthetic Registry pin. These observations are separate from the recorded Registry 66344 replay.

- [Certified routes and browser results](evidence/firewall-browser.json)
- [Independent widget](evidence/firewall-standalone.png)
- [Composed view](evidence/firewall-composed.png)
- [390-pixel view](evidence/firewall-390.png)
- [Recorded portable case](evidence/firewall-case-145100.json)
- [Disposable downloaded ZIP](evidence/firewall-review-145100.zip)
- [Disposable source usage](evidence/fixture-capture-usage.json)

The candidate targets the existing reviewer and standalone canisters after the separate Membership reliability gate. Upgrade order would be reviewer, then standalone. To roll back, restore the exact standalone predecessor before the reviewer. Browser-local retained evidence remains tied to the same origin. No stable migration is required and the additive service passed the reviewer Candid compatibility check. The Activity, Inspector, Map, Performance and Network Nexus host packages are outside the Firewall installation scope. A production composition would still need explicit trusted catalogue approval for the existing standalone origin and the new route.

Fresh reviewer status was 2,325,440,318,952 liquid cycles at 13,181,371,907 idle cycles per day. The preceding Fiduciary provision of 784,628,461,538 cycles for each full install and fallback would leave about 23.58 additional idle days after a 30-day freezing reserve and the existing 50-billion liquid floor. This is an estimate based on the sampled balance and preceding provision. Refresh the budget and verify exact predecessor packages before any separately authorized release.

The [exact-package disposable rehearsal](evidence/exact-upgrade-rollback.log) installed the production predecessor, upgraded to this candidate and restored the predecessor. A retained adverse Membership baseline seeded in the same reviewer returned byte-identical query JSON throughout. The standalone upgrade and rollback matched each exact module digest. The reviewer hit the local install-code rate limit, then succeeded after waiting and retrying. Budget for that wait in any later coordinated rollback.

The final [clipboard rehearsal](evidence/firewall-browser.json) read the copied Markdown back from Chromium and verified byte agreement with the displayed text and the downloaded ZIP. The [final standalone package rehearsal](evidence/final-standalone-rollback.log) validated the revised standalone digest and exact restore. The reviewer module had identical bytes in both builds.
