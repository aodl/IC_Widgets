# Subnet exploration release candidate after Package B

This subsequent release combines direct subnet entry, the registered subnet picker and registered decentralisation for the selected roster. It targets Reviewer and Subnet Details. The existing Node Details and Network Nexus canisters continue to use their present roles and widget contract. The combined source also has shared review presentation changes. Those views stay on their installed frontends in this release. [Subnet picker browser evidence](../browse-registered-subnets/README.md) · [Topology integration evidence](../topology-package-b-rehearsal.md)

The exact runtime revision is `2793735af3f3d22de31415cced5d0d19ea82ddf2` with tree `4acd00e482ee8cedc13373091c8e030b6e0a470d`. Its hosted Rust and Split browser checks passed. [Source checks](https://github.com/aodl/IC_Widgets/commit/2793735af3f3d22de31415cced5d0d19ea82ddf2/checks) · [Full raw and gzip identities](manifest.json) · [Checksums](SHA256SUMS)

| Package | Gzip SHA-256 | Gzip bytes | Raw bytes |
| --- | --- | ---: | ---: |
| [Reviewer candidate](candidate/reviewer.wasm.gz) | `6badc1e37877297d114b347a25685bdb68716d476084e7685a14cc85bf6a9fca` | 1,470,915 | 8,137,711 |
| [Subnet Details candidate](candidate/subnet.wasm.gz) | `da4fb593bff71025485ace637b243caab0b9d5c77c1b24c07c1e727e1ca7fd65` | 884,549 | 2,406,525 |

## Exact package qualification

Reviewer was built with the production prepared-results feature. Its extracted Candid passed compatibility against frozen Package B. PocketIC exercised a stopped upgrade from the exact Package B Reviewer and reversed it. The earlier prepared Membership result kept its digest and exact bytes across both transitions. On a 50-member fixture, the new topology used the same pin and 60 Registry receipt identities. Warm requests used eight physical calls on each version. The first lookup after upgrade used 60 while the heap-local Registry cache rebuilt. The explicit subnet directory read on the candidate returned the known subnet and had only the pinned head and list receipts. [Reviewer test](verification/reviewer-rehearsal.log)

The exact Subnet Details bytes passed upgrade and reverse upgrade against both the Package A asset and the separately frozen direct-entry asset. Each phase verified version 2 certificates, the exact production Nexus frame ancestor and raw-route refusal on a disposable gateway. The certified route observations for each rollback matched its starting phase byte for byte. The interaction evidence for the picker used fixture-capable local builds. It covers independent mobile use and Nexus composition, with one explicit browse request and zero requests to switch among sufficient supplied node evidence. [Installed hashes during the rehearsal](verification/subnet-installation.log) · [Certified candidate route observation](verification/subnet-certification.json)

## Production decision

Package B remains separately qualified and awaits authorisation. Verify its installed Reviewer before proceeding with this later package. Subnet Details can start from either observed predecessor below. The matching rollback file must be selected using the actual installed module hash.

| Target | Accepted predecessor and exact rollback gzip |
| --- | --- |
| Reviewer | [Package B Reviewer](../../composability/package-b-release/candidate/reviewer.wasm.gz) · `25ba16e5e5d23ae3c2abaa4b9e0dc7420b213ffb2f5ffaba2309905b9a550979` |
| Subnet Details on Package A | [Package A asset](https://github.com/aodl/IC_Widgets/blob/2aefdf2363e85d63ac52d294b7588eb94bbeb75e/docs/composability/direct-subnet-release/rollback/subnet.wasm.gz) · `7d16c56cb983c8204c81bc3939cfdf2a8ab8ac45c3c719989c63ad530fc9a955` |
| Subnet Details on direct entry | [Direct-entry asset](https://github.com/aodl/IC_Widgets/blob/2aefdf2363e85d63ac52d294b7588eb94bbeb75e/docs/composability/direct-subnet-release/candidate/subnet.wasm.gz) · `8d547c9af816c0449d94b45e33af80284f4db51b5799de3977d916c1020a22d4` |

### Resource planning for the frozen packages

The 17 December Subnet Details sample had 427,837,393,364 liquid cycles, zero reserved, a 30-day freezing threshold and daily idle burn of 945,459,289 cycles. Apply the existing 16 MiB growth allowance plus the positive raw size difference. Use the 13-node storage tariff of 317,500 cycles per GiB-second, rounded up for the added daily burn. The gate retains the freezing reserve, fourteen additional idle days, the seven-day practical buffer, the 50-billion-cycle operating floor and two full 300,005,000,000-cycle installation prepayments. [Recorded Subnet Details observation and reserve policy](https://github.com/aodl/IC_Widgets/tree/2aefdf2363e85d63ac52d294b7588eb94bbeb75e/docs/composability/direct-subnet-release#production-reserve) · [Cycle tariffs](https://docs.internetcomputer.org/references/cycle-costs/#cost-table)

| Subnet Details predecessor | Positive raw growth | Projected idle per day | Buffered gate | Shortfall at the saved balance |
| --- | ---: | ---: | ---: | ---: |
| Package A, observed | 7,552 B | 1,374,277,228 | 720,098,138,628 | 292,260,745,264 |
| Direct entry, hypothetical | 7,168 B | 1,374,267,418 | 720,097,638,318 | 292,260,244,954 |

The direct-entry row holds balance and idle consumption fixed to show the package-size difference. If installed first, its charges and growth would require a new observation. Both frontend options preserve the same two prepayments for this later release.

For Reviewer, the final module adds 25,140 raw bytes over Package B. As a planning sensitivity, keep Package B's projected daily idle and stable growth allowance from its gate, then add four times the new raw growth at the established 34-node tariff. This adds 6,719,214 cycles to daily idle, for a projected 15,570,578,717. Using 51 days of projected idle, the 50-billion operating floor and two full 784,628,461,539-cycle prepayments gives an illustrative gate of **2,413,356,437,645 cycles**. The available post-Package-B margin remains unknown pending its settled liquid balance, actual allocation, settings and certified placement. [Package B measurement and allowances](https://github.com/aodl/IC_Widgets/blob/d3b2b5bad81a210eb7f2f2febd3d03ab0f0ff04f/docs/composability/package-b-release/production/assessment.json)

### Installation and recovery

Before any later authorisation, refresh both certified identities, authenticated balances, controllers, settings and complete reserves for the exact starting packages. Upgrade Reviewer first using the stopped procedure and leave preparation paused. Verify the previously accepted result and the new directory endpoint, then upgrade Subnet Details and verify the composed and independent journeys. On material failure, establish actual module state, restore Subnet Details first if it changed and then perform the stopped Reviewer rollback if required. Activation and funding have their own decisions.
