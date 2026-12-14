# Package A placement and installation decision

The accepted Package A checkpoint remains [PR #41](https://github.com/aodl/IC_Widgets/pull/41) at `dd883a459168d36064259c981074de09a0f5014d` with tree `bf050e67077d536320bfce4af6093626f6d7a5a0`. Reviewer, Node Details and Subnet Details carry their original qualified Wasm bytes. The separately reviewed Nexus host remains based on `f406bf349375ab60dea5f18f747a27be0420c0e3`. The production build pins the catalogue origins in its certified frame policy. [Nexus CSP change](https://github.com/aodl/Network_Nexus/pull/15)

## Placement and reserve gates

| Target | Production canister | Replicas | Liquid cycles | Buffered gate | Margin |
| --- | --- | ---: | ---: | ---: | ---: |
| Reviewer | `s34gv-3qaaa-aaaar-qcifa-cai` | 34 | 3,350,963,737,691 | 2,413,013,757,731 | 937,949,979,960 |
| Node Details | `iv2qj-ryaaa-aaaas-am22q-cai` | 13 | 435,971,288,104 | 415,946,159,920 | 20,025,128,184 |
| Subnet Details | `i4z3v-hqaaa-aaaas-am23a-cai` | 13 | 435,981,294,460 | 415,945,503,244 | 20,035,791,216 |
| Network Nexus | `5i3qr-tyaaa-aaaar-qcjaq-cai` | 34 | 2,190,318,103,553 | 1,690,804,587,924 | 499,513,515,629 |

The two new assets use the public application subnet `bkfrj-6k62g-dycql-7h53p-atvkj-zg4to-gaogh-netha-ptybj-ntsgw-rqe`, also used by Inspector. Reviewer and Nexus are on `pzp6e-ekpqk-3c5x7-2h6so-njoeq-mt45d-h3h6c-q3mxf-vpeq5-fk5o7-yae`. Signed placement and subnet state metrics, native Registry placement records at pin 67,324 and authenticated management observations agree. The manifest covers the controller sets, management settings, liquid and reserved balances, stable allocation, raw and compressed package hashes, and the exact gate inputs. The two new certified placements have empty module hashes. [Manifest](manifest.json)

The two new canisters match Inspector’s management settings and controller policy. Reviewer and Nexus settings match the prior production checkpoint. Every gate retains freezing reserve, fourteen additional idle days and the separate seven-day practical buffer. Fresh storage and heap allowance on each asset is 16 MiB above its observed idle basis, with a 50-billion-cycle floor. Each has one full installation prepayment and safe withdrawal is by stopping its empty or newly installed service. Reviewer and Nexus each retain both installation and rollback prepayments. The Nexus allowance includes the positive raw size difference of this exact package. [IC cycle tariffs](https://docs.internetcomputer.org/references/cycle-costs/)

The creation transfers used 1.70 ICP. Both canisters passed the initial planning gate, then their authenticated idle observations increased the conservative gate by about 44 billion cycles each. The demonstrated shortfalls were 1.446 and 1.436 billion cycles. The two 0.02 ICP top-ups credited 21.474 billion cycles each. Total default-account expenditure including four ledger fees was **1.7404 ICP**, leaving **0.25893890 ICP**. Additional funding at the recorded balances is zero. Ledger blocks and conversion observations are in the manifest.

## Catalogue qualification

The certified production catalogue was the base input. The new catalogue adds two descriptors and one view. Removing those three entries reproduces the incumbent catalogue, including reading-first presentation and existing saved configuration profiles. The new subnet input has no default subject. The unchanged generic trusted descriptor and binding implementation controls every frame.

The exact production Nexus package served certified version 2 assets on a disposable IC replica. The verified CSP contains all incumbent catalogue origins plus the two new ones, with the existing host ancestry restriction. Package A already exercised real independent and connected widget behaviour on the disposable gateway and certified the exact production widget packages against the intended Nexus ancestor. [Certified incumbent base](nexus-http.json) · [Exact candidate certificate verification](nexus-certified.json) · [Frozen catalogue](nexus-catalogue.json)

## Installation and rollback

1. Refresh the four authenticated and certified records. Confirm candidates and rollback hashes, controller sets, tariff assumptions, balance margins, scheduler pause and disabled collector. Drain Reviewer, then use the qualified stopped upgrade and restart with preparation paused.
2. Install the exact Node Details and Subnet Details packages to their corresponding empty canisters. Verify module identities, certification, raw route refusal, the exact Nexus frame ancestor, and an independent bounded lookup in each widget.
3. Install the exact Nexus catalogue package after both widget origins verify. Exercise the reading-first review, Workspace, saved configuration, Focus and Return, and the additive Node/Subnet composition. Check that a connected node selection has no duplicate Reviewer ingress.
4. On a material failure, confirm actual module and resource state. Restore the exact incumbent Nexus package before withdrawing either new widget. Stop the affected new widgets while preserving their controls and balances. If Reviewer changed, drain it and restore the exact incumbent package using the stopped procedure. Confirm certification, recovered workflows and remaining reserves.

The two new targets were provisioned and funded. All four production modules await explicit installation authorisation. The production preparation scheduler and legacy collector remain disabled. Inspector, Standalone, Activity, Map, Performance and Jupiter are outside the deployment scope.
