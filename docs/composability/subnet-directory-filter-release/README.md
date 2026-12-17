# Subnet directory filter

Filter the already retrieved registered subnet directory by a case-insensitive principal fragment. Clearing the filter restores the directory in its original order. A missing match leaves the applied subnet and Registry pin unchanged. Opening a different subnet remains a deliberate action. The filter uses the list already in the widget and sends no extra Reviewer request.

The scoped patch originated in the 17 December scheduled development run. The source under qualification is `841194dee3142c52f7b3e8577fdc55ab252b2285` with tree `32b1ccd76248e97adce4a1d2e20a31b285b6ae32`. Five directory tests passed. Desktop and 390-pixel browser fixtures exercised case-insensitive matching, the no-match state, clearing, the retained pin and exactly one snapshot request on Load subnet. [Scheduled qualification](../../development-dispatch/README.md) · [Desktop fixture](filter-1440.png) · [Mobile fixture](filter-390.png) · [Hosted checks](https://github.com/aodl/IC_Widgets/commit/841194dee3142c52f7b3e8577fdc55ab252b2285/checks)

| Package | Compressed bytes | Raw bytes | SHA-256 of compressed Wasm |
| --- | ---: | ---: | --- |
| [Subnet Details candidate](subnet.wasm.gz) | 885,786 | 2,410,621 | `1e7af7964623ef34f99a05c8dbe62cc6013af343e2937b783cda650490f7802b` |
| [Exact installed rollback](../subnet-exploration-release/candidate/subnet.wasm.gz) | 884,549 | 2,406,525 | `da4fb593bff71025485ace637b243caab0b9d5c77c1b24c07c1e727e1ca7fd65` |

The raw candidate SHA-256 is `58f13354ec3af0620bf9718f65d9bef28e9b6cdc352ee2e589f8f546c941a096`. The disposable gate installed the exact predecessor, upgraded the candidate and restored the predecessor. It verified root and embed with the exact Nexus frame ancestor, certified fingerprinted assets, and raw-route refusal. Restored route observations matched the predecessor. [Candidate HTTP proof](candidate-certification.json) · [Restored HTTP proof](restored-certification.json)

Scope is Subnet Details only at `i4z3v-hqaaa-aaaas-am23a-cai`. The settled planning sample on its pinned 13-node application subnet showed a **4,502,064,581-cycle shortfall** against the full **720,107,566,794-cycle** installation and rollback gate. Funding and installation follow hosted qualification and a fresh gate for these exact bytes. [Read-only planning gate](planning-gate.json)
