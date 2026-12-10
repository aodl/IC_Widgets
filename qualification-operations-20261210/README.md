# IC Widgets final qualification · 10 December 2026

[Draft PR #33](https://github.com/aodl/IC_Widgets/pull/33) · [Generated review wording](examples/README.md) · [Package identities](package-identities.json) · [Checksum ledger](SHA256SUMS) · [Fresh reserve observations](production/reserves.json)

## Source and package scope

| Revision | Full commit | Git tree |
| --- | --- | --- |
| IC Widgets main | `d7e0a920b947c27ae32916d513a852e8de85f3ca` | `f68571517acf57db4b7cbf33263bea53d87549ac` |
| Operations, ownership and Merge publication | `4c56ce760f832d321231a0f1215eb336839b1684` | `aaf10fd085450fe2e3a98e9ab3136c37a52afc2b` |
| Separate template commit and qualification head | `26ab285fcfc243be251ac8644645de176c460bb8` | `8880fa9270fadf35a2bbf770efc2323a2ba0e81c` |
| Nexus predecessor main | `733ecf52edd1cdc8196899a9dfd36fc205c799d7` | `08a85855a9f59e0de138eda972f9b3a6fdbcee4a` |

The two frozen runtime packages are [Inspector](packages/inspector.wasm.gz) and [Standalone](packages/standalone.wasm.gz). The respective [Inspector rollback](rollback/inspector.wasm.gz) and [Standalone rollback](rollback/standalone.wasm.gz) are the exact 9 December installed gzip bytes. The raw files are paired with each gzip. Package identities record their byte sizes and both SHA-256 values. The candidate compressed checksums match the previous local qualification. GitHub Actions performed its maintained build checks independently. The shipped files came from the frozen build.

Scope ends at the two frontends. Reviewer, Activity, Map, Performance, Jupiter and Nexus retain their production packages. The production collector and its inventory allocation read were left alone.

## Editor and publishing checks

Controlled Candid checks on desktop Standalone and 390-pixel Inspector exercised recorded and central saved opening while live responses were pending. They covered late success, timeout, busy and malformed responses, latest-live selection, ordinary duplicate suppression and explicit return to both the manual ID and newest connected selection. Case selection preserved the pin, heading focus, maps, draft and package identity. [Delayed-selection log](checks/operations.log)

The exact-package check used certified production-profile frontend assets from a disposable replica and an unmodified predecessor Nexus host at the declared HTTPS browser origin. It paused Merge preparation at manifest hashing, selected a different recorded case, released the hash and reopened the Merge. The abandoned preparation created no revision and gave no other case a ZIP. Both direct roster PNGs matched their ZIP entries. The previous production ZIP matched SHA-256 `7b6bfa7109d59b7edad11cce097c90df75e7f6346464b22e283f3a3762782f19` after reopening. Source and destination remain separate registered rosters. The exact embedded browser copy fallback and standalone copy field matched the packaged Markdown. The Split comparison additionally matched generated Markdown and clipboard bytes, and the individual ZIP matched the shared-library bulk ZIP. [Mixed browser checks](checks/summary.json) · [Publication parity](checks/publication-parity.json)

| Smaller audit item | Qualification |
| --- | --- |
| Progress and duplicate Inspect | The waiting and identifying messages settle on completion and failure. Case opening clears the old live progress. The pending same-ID action is disabled. |
| Misleading Membership text | Connected proposal classification uses neutral identifying and waiting messages. The existing authoritative compatibility path remains in place. |
| Literal null | Instruction-only, configuration and zero-range Merge fixture checks passed. |
| Dimension labels | Subnet operations displays Data centres, Data-centre owners, Countries and Continents. |
| Empty library | The central library distinguishes filter misses from an empty origin and profile. The guide explains how dashboard configuration differs from widget case data. |
| Package completion | The action reports its prepared revision while earlier ZIPs stay accessible. |
| Extension fill | The Edge automation anomaly remains unconfirmed in ordinary interaction. |

Registry 67,096 covered eleven observed source ranges, of which ten overlapped ten migration entries. Registry 67,128 checked one range and found no overlap in that range. The later result leaves the older findings unresolved. The candidate keeps historical context and preserves incomplete routing coverage. A global inventory, wider acquisition, portable Merge import and catalogue renaming are outside this qualification.

## Regression and deployment boundaries

- Hosted [backend, fixture and asset verification](https://github.com/aodl/IC_Widgets/actions/runs/48616911285) and [Split and Administration qualification](https://github.com/aodl/IC_Widgets/actions/runs/48616911235) passed on the exact head. The two PR-event runs passed as well. The local suite passed 98 web and 62 Rust tests.
- The 25 Rust ignore annotations are identical to the predecessor. The hosted maintained runner explicitly selected 23. Twenty-two completed their fixture paths in hosted CI, including historical Membership and Boundary, Boundary lifecycle and native Split. The opt-in ordinary Membership browser integration returned early on the hosted runner and passed separately on loopback with the exact installed Reviewer and a prepared source fixture. Together those checks exercised 23 of the 25. The two unexecuted tests cover older Reviewer stable-state upgrades outside the frontend scope. [Hosted fixture log extract](checks/hosted-fixture-results.txt) · [Opt-in case capture and reopening](checks/optional-membership.log)
- Certified delivery passed for both exact frontends. The mixed check exercised fresh-certified identities for the unchanged Map, Nexus and Reviewer modules via exact copies on loopback. It verified the Inspector, Map and Firewall framing policy, and opened and exported the retained Firewall comparison. Activity and Performance iframe loads were blocked in that browser test. The exact Reviewer accepted a genuine retained Administration observation using the candidate bindings and returned the expected typed source error when canonical local Governance was absent. Source-success scenarios use the maintained disposable fixtures. [Mixed module hashes](checks/mixed-module-hashes.txt) · [Exact Reviewer interface](checks/exact-reviewer-validation.json) · [Boundary browser regression](checks/boundary-certified-browser.json) · [Membership network regression](checks/membership-network.log)
- Both frontends rolled back on loopback using the exact installed predecessors. Module hashes and gateway HTTP v2 certification matched after rollback. [Inspector rollback receipts](checks/rollback-inspector-certification.json) · [Standalone rollback receipts](checks/rollback-standalone-certification.json)

## Production reserve gate

Read-only status and certified placement confirmed both expected module hashes, their controllers and their 13-node and 34-node non-SEV application subnets. Both observations show zero memory allocation, compute allocation and reserved cycles. The reserve calculation applies the established full Wasm32 installation prepayment twice, at the current subnet multiplier. It includes the 30-day freezing reserve, fourteen additional idle days, zero applicable frontend floor and a two-page growth allowance per frontend. The certified subnet sizes are below the advance storage-reservation threshold. The calculation keeps the previous projected idle rate wherever it is higher. [Reserve inputs and outputs](production/reserves.json) · [Cycle tariff](https://docs.internetcomputer.org/references/cycle-costs/)

| Canister | Liquid cycles | Required before installation | Headroom | Shortfall | Separate seven-day buffer |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inspector | 655,061,572,327 | 641,748,369,068 | 13,313,203,259 | 0 | 6,640,195,079 |
| Standalone | 2,347,764,090,169 | 1,687,100,966,098 | 660,663,124,071 | 0 | 18,747,915,935 |

The seven-day buffer is shown separately from the policy floor. The observed balances cover it for both targets. The gate is specific to the sampled time and must be refreshed immediately before any authorized change.

## Sequence for a separate authorization

1. Refresh both signed status and certified placement observations. Require the listed predecessor hashes, controller set, settings, subnet assumptions and adequate reserves. Verify the exact local candidate and rollback gzip checksums.
2. Upgrade Inspector first. Check its installed compressed hash, certified root and embed routes, Nexus exact-origin framing, and recorded and saved Merge paths. Confirm map and ZIP output, connected selection and the post-upgrade reserve for rollback.
3. If Inspector passes, refresh Standalone's reserve and upgrade it. Verify the installed hash, certified Standalone and Firewall routes, retained library, and browser output before closing the window.
4. A failed gate stops further changes. In an authorized rollback, upgrade only the affected frontend using its own frozen predecessor gzip, then verify the predecessor hash, certified assets and framing, and retained-case reopening. If reverting both after a later joint failure, restore Standalone before Inspector.

The draft remains at the authorization checkpoint. No production install, funding, settings or controller change, merge, public review posting or vote took place.
