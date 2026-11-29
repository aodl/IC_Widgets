# Layout release gate and European widget funding

The four approved top-ups settled on 29 November 2026. Production still serves the preceding modules. The originally authorized host package can save `layout: "sidebar"`. The preceding host rejects that format and then fails to list saved dashboards, including older dashboards. The focused rollback gate caught this before any production installation.

## Corrected host package

The corrected host serializes sidebar dashboards and exports using a supported `stack` layout with an optional `sidebar` preference. The preceding host opens those dashboards as stacks and can still list older dashboards. Returning to the corrected host restores the sidebar. If someone saves from the preceding host while it is active, that host may discard the preference, while keeping the dashboard and widgets.

- Network Nexus runtime `843341c8777c92033cec5b726f11924ab80c8bc9`. [Network Nexus PR #2](https://github.com/aodl/Network_Nexus/pull/2) · [Hosted CI](https://github.com/aodl/Network_Nexus/actions/runs/46310140831)
- IC Widgets runtime `64b6d95fef0558c6fbe6c5c37ebd36a3c14bd237`, verification `8811ec7dd93fe05bb297b363b8c3f295eefc9379`, original publication `6161d153347c6c9d12896bf7c43aa0a3a2804c2f`. The three original widget install packages remain byte-identical. [IC Widgets PR #15](https://github.com/aodl/IC_Widgets/pull/15) · [Original publication](../layout-blockmaking-candidate/)
- The new gzip is **448,442 bytes**, SHA-256 `edf712ebd3ec14e277e9425f6ff7159b0a6f6e24a96e9cb19011d68ca2c63648`. The uncompressed Wasm is **1,370,732 bytes**, SHA-256 `17b72c8c7e17c8f86aa31261908032c43d32c615de608d89907fb3c1bf7562cd`. Separate source builds matched byte for byte. Public Candid compatibility passed in both directions. [Manifest](manifest.json) · [Corrected host package](packages/nx_host.wasm.gz) · [Public interface](interfaces/nx_host.did)
- The test checked the exact storage modules against the preceding, originally accepted and corrected packages. It reproduced the listing failure and verified stack fallback, preservation of existing dashboards, and sidebar restoration. Local replica rehearsal installed the exact four originally accepted packages and rolled them back in reverse order. The corrected host also upgraded and rolled back successfully. Certificate version 2 verified six corrected host responses and the same six after rollback, with matching package bytes and framing policy. The old and new node-filter modules preserved exact node identities in both directions. [Storage reproduction](evidence/exact-storage.log) · [Replica rehearsal](evidence/rehearsal.log) · [Certified host responses](evidence/certified-host.json) · [Mixed-version widget check](evidence/node-filter-compatibility.log)

## Settled funding and cycle headroom

The verified account began with **0.20000000 ICP**. The CMC rate was **1.4333 trillion cycles per ICP**. Each transfer used the ledger's 0.00010000 ICP fee. Ledger blocks were checked for the exact ICP debit and the CMC destination account derived from each approved canister principal.

| Widget | Ledger block | ICP converted | Ledger fee | Cycles credited | Observed liquid and total cycles | Idle days after planned install allowance, freezing and fallback |
|---|---:|---:|---:|---:|---:|---:|
| Activity | 40795779 | 0.04744297 | 0.00010000 | 68,000,008,901 | 416,809,537,683 | 89.82 |
| Inspector | 40795784 | 0.05372218 | 0.00010000 | 77,000,000,594 | 419,019,963,647 | 90.46 |
| IC Node Map | 40795786 | 0.04116375 | 0.00010000 | 59,000,002,875 | 417,661,545,946 | 90.44 |
| Performance | 40795791 | 0.04604759 | 0.00010000 | 66,000,010,747 | 418,947,210,554 | 90.39 |

The ledger debit was **0.18877649 ICP**, including **0.00040000 ICP** in fees. The credits totalled **270,000,023,117 cycles**, and **0.01122351 ICP** remains. [Funding receipts](evidence/funding.json) · [Ledger verification](evidence/ledger-verification.json)

The margin estimates use the observed idle burn, a 30-day freezing reserve and full fallback prepayment. An additional 7 billion cycles is set aside for a frontend release on each European widget, including future provision for the unchanged map. The measured subnet placements and Registry node counts support full installation and fallback prepayments of 300,005,000,000 cycles for a European frontend and 784,628,461,538 cycles for the Fiduciary host. The host has an estimated 621.97 idle days after a 16-billion-cycle net install allowance, freezing reserve and full fallback provision. Reassess funding on **29 January 2027**, using actual burn and traffic after the release. [Preflight balances, module hashes and settings](evidence/preflight.json) · [Subnet placements](evidence/placement.json)

All seven module hashes, IDs, controllers, settings and placements matched the accepted production record. The reviewer retained all 24 manifests, a 151,060,480-byte stable memory, checkpoint 4,270 and target 65,958. Representative raw evidence hashes and observation 24's retained-body availability matched the prior record. The collector remained disabled with no active lease. [Reviewer state](evidence/collection_status.json) · [Registry checkpoint](evidence/registry_status.json) · [Retained raw evidence hashes](evidence/retained-raw.json)

## Release status

The two PRs remain open pending approval of the corrected host package. All production module digests remain unchanged. The live layout, native 7-day and 30-day histories and live copy and ZIP walkthrough remain post-installation checks. Both disposable replicas were stopped.
