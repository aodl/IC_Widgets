# Inspector and Standalone production release · 10 December 2026

[PR #33](https://github.com/aodl/IC_Widgets/pull/33) merged as `777ec4159e0d33611b663f58d3e0f471407d22ed`. Runtime source remains `8a72aabaebec4bf01bf23174f3f833c3b14868fe`, tree `baf4e9dc4879bd6733cca19487be7d589170397c`. The merge preserves this tree and the three reviewable source checkpoints. [Original qualification](https://github.com/aodl/IC_Widgets/tree/10fa8299521d0d308160fd278e2e42cdfe722d5b/qualification-operations-20261210) · [Corrected qualification and exact packages](https://github.com/aodl/IC_Widgets/tree/9e3e4d874a1825d9225d8466403b9fffbc20516c/qualification-operations-semantic-correction-20261210)

| Canister | Principal | Management window UTC | Installed gzip SHA-256 |
| --- | --- | --- | --- |
| Inspector | `mepoc-vyaaa-aaaas-am2cq-cai` | 19:54:20–19:54:21 | `69a3bc90e8081d6145c50e2742694c7648e07df4cd79353dd4406f84058cdb99` |
| Standalone | `s45ab-wiaaa-aaaar-qcifq-cai` | 19:56:00–19:56:07 | `850eb05360333440f82c3d04a0a5eacb8bb6e4b6e3d0f58cd72bdac3153c28ea` |

Inspector was upgraded first. Its installed hash, certification, browser checks and rollback reserve passed before the fresh Standalone gate. Both gates covered two full prepayments before installation, the freezing reserve, 14 additional idle days, growth and the separate seven-day practical buffer. Each installed canister was observed with its candidate hash in three successive signed status readings. No package was rebuilt or recompressed.

| Canister | Immediate pre-install liquid | Settled post-install liquid | Installation-window debit | Final liquid | Rollback reserve required | Final rollback headroom | Headroom after seven-day buffer |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Inspector | 654,996,924,121 | 649,195,604,827 | 5,801,319,294 | 649,185,334,207 | 341,746,921,276 | 307,438,412,931 | 300,797,652,728 |
| Standalone | 2,347,570,569,837 | 2,328,600,538,995 | 18,970,030,842 | 2,328,586,971,994 | 902,481,889,099 | 1,426,105,082,895 | 1,407,355,673,965 |

The installation-window debit is the balance difference from the signed status immediately before installation to the third settled status and includes ordinary idle burn. Reserved cycles were zero throughout. The final signed and certified gate completed at 19:58:31 UTC. [Final gate](resources/final/gate.json) · [Cycle tariff](https://docs.internetcomputer.org/references/cycle-costs/) · [Install instruction limit](https://docs.internetcomputer.org/references/resource-limits/)

Both frontends served HTTP v2 certified routes and immutable assets. Nexus framed Inspector and Standalone Firewall at the exact host origin. The recorded and centrally saved Merge kept Registry 67,096, heading focus, draft and package association. Return to live restored the manual ID with no submitted inspection. Both registered-roster PNGs matched their ZIP entries and the prior Merge ZIP reopened byte-for-byte. Standalone reopened retained Administration and Firewall evidence. Administration exposed the corrected allowance wording and comparison scope, and generated Markdown matched the new ZIP while preserving the old ZIP and portable evidence. [Certificates](certification) · [Browser evidence](smoke)

The composed smoke used the ordinary Activity cache call, saved and reopened Nexus bindings in an isolated browser, and verified that Administration clears the connected Map and Performance scope. Boundary, Split and Firewall frames opened. This smoke did not request Performance samples or a new live inspection. The delayed live results were covered during qualification. Registry 67,128 still leaves the ten overlap findings at Registry 67,096 unresolved.

Final certified reads confirmed unchanged Reviewer, Activity, Map, Performance, Network Nexus and Jupiter module hashes and controller sets. Signed status confirmed both frontend controller sets and settings. The sequence needed no rollback. Initial smoke retries corrected local harness assumptions about Inspector’s root frame policy, the live heading, clipboard timing and Activity transport. The repeated checks passed without changes to the installed code. There were no funding, settings or controller changes, collector activation, allocation-changing Reviewer inventory reads, public review posts or votes.
