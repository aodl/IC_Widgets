# Direct Subnet Details release decision

A visitor can select a subnet inside Subnet Details and open its registered roster, node map and connected Node Details without editing the dashboard. The change uses the installed Reviewer interface and the existing Nexus catalogue and port. The independently reviewable decentralisation work stays in [PR #50](https://github.com/aodl/IC_Widgets/pull/50). [User journey and browser evidence](../direct-subnet-exploration.md)

Only Subnet Details at `i4z3v-hqaaa-aaaas-am23a-cai` is in scope. The package was built from review revision `228238e8479c1dced355da5193cba5d9a66a887f`, tree `719cbddad53bb19418c32989cd37f535d2c9181b`. The runtime change is `54dba6f7b9683e41b5fb23acaf63874b2395cf20`. The production build uses the installed Reviewer principal, the `subnet` embed profile and the exact production Nexus ancestor. [Package manifest](manifest.json) · [Checksums](SHA256SUMS)

| Package | Gzip SHA-256 | Gzip bytes | Raw bytes |
| --- | --- | ---: | ---: |
| [Candidate](candidate/subnet.wasm.gz) | `8d547c9af816c0449d94b45e33af80284f4db51b5799de3977d916c1020a22d4` | 881,928 | 2,399,357 |
| [Installed predecessor and rollback](rollback/subnet.wasm.gz) | `7d16c56cb983c8204c81bc3939cfdf2a8ab8ac45c3c719989c63ad530fc9a955` | 881,601 | 2,398,973 |

## What was verified

The disposable workflow exercised independent and connected Subnet Details at desktop and mobile sizes using its loopback origins and fixture-backed Reviewer. A qualifying connected lookup issued one Reviewer update. Inspecting, switching and clearing the supplied node reused the result, and repeated equivalent input did not expand the scope. [Browser observations](../direct-subnet-exploration/browser.json)

A separate disposable IC gateway installed the exact production predecessor, upgraded to the exact candidate and restored the predecessor. Each phase checked the installed gzip identity, version 2 certified HTML and fingerprinted assets, the exact Nexus frame ancestor on the root and embed routes, and refusal of raw delivery. The recorded verification before upgrade and after restoration matched byte for byte. The exact production build retains its production Reviewer and Nexus origins, so the locally composed user journey was exercised with the development build. [Candidate delivery](verification/disposable-candidate-certification.json) · [Restored delivery](verification/disposable-restored-certification.json)

## Production reserve

On 17 December 2026 around 15:10 UTC, authenticated management and signed observations agreed on the installed identity, placement on the 13-node application subnet `bkfrj-6k62g-dycql-7h53p-atvkj-zg4to-gaogh-netha-ptybj-ntsgw-rqe` and the Package A controllers. Management settings matched Package A. Management reserved cycles and allocated stable memory were zero. Certified subnet state was 45,580,198,852 bytes, below the 750 GiB storage reservation threshold. The incumbent also passed certified root and embed delivery. [Production observations](production/) · [Tariffs](https://docs.internetcomputer.org/references/cycle-costs/)

| Reserve item | Cycles |
| --- | ---: |
| Liquid balance | 427,837,393,364 |
| Full candidate prepayment | 300,005,000,000 |
| Full rollback prepayment | 300,005,000,000 |
| Freezing reserve | 41,222,823,000 |
| Fourteen additional idle days | 19,237,317,400 |
| Seven-day practical buffer | 9,618,658,700 |
| Operating floor | 50,000,000,000 |
| **Complete installation gate** | **720,088,799,100** |
| **Shortfall at observation** | **292,251,405,736** |

Projected idle was 1,374,094,100 cycles per day using the observed idle burn plus the established 16 MiB growth allowance and the 384-byte positive raw size difference. The two full instruction prepayments are temporary liquidity provisions. They are distinct from actual execution charges. If the release is authorised, one further week of idle headroom beyond this gate would require approximately 302 billion cycles of additional funding at the observed balance. Refresh the amount at the time of the decision. No funding or installation was performed.

## Installation and recovery

Proceed only after separate authorisation, fresh signed and authenticated checks, and a passing reserve gate. Upgrade only Subnet Details and verify its installed identity, certified routes, raw refusal, direct selection and the unchanged Nexus binding. Use an ordinary bounded subnet example. On a material failure, establish actual installed state, restore the exact predecessor if it changed, and verify certified delivery, connected selections and settled resources. This package has no Reviewer upgrade, scheduler activation, Nexus changes, new canister or management settings changes.
