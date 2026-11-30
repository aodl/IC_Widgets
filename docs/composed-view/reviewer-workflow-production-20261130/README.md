# Focused reviewer workflow production release

The four exact, authorized frontend packages were installed on 30 November 2026. The host remains on the 34-node Fiduciary subnet. The four specialist widget frontends remain on the 13-node European application subnet. Controllers and management settings were verified before and after.

- [Live Network Nexus](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/)
- [Exact candidate and rollback packages](../reviewer-workflow-candidate/manifest.json)
- [Network Nexus PR #3](https://github.com/aodl/Network_Nexus/pull/3)
- [IC Widgets PR #16](https://github.com/aodl/IC_Widgets/pull/16)

The Network Nexus merge is `7ba02561c6cbdf96672dfd80a0c76daa627976b9` and contains the exact accepted tree `81829e048e5ddd709d8c643c4fa611158c7b46e8`. The IC Widgets merge is `618b019466a6abda7e2edd5c7952c73582e675ef` and contains the exact accepted publication tree `134f0460eadde2eef05de6e7a3885ff172927346`, including runtime `7e7edfb00212fe8f09b2c2a6b2f172cf01adf4ca` and verification revision `fbbc39aad69f3de3f9a807c2f895f594bf315e13`.

## Release gate

- The four published gzip sizes and digests matched both the authorization and the packaged bytes. The corresponding uncompressed sizes and digests matched the manifest. The exact preceding packages matched their documented digests and the preflight installed hashes.
- All four exact frontend packages upgraded in order and rolled back in reverse order on a disposable replica. The exact host packages served version-2-certified assets before and after rollback. Both embed identical public persistence and composition code. A sidebar workspace with actual configured widgets and connections and a separate two-column workspace reopened unchanged. The trusted catalogue, typed value and reviewer interface sources are byte-identical across the preceding and candidate runtimes. The new package interfaces passed bidirectional Candid comparison.
- The matched disposable selection of #144954 took 9.83 s on the preceding runtime and 7.03 s on the candidate. The candidate's second selection took 3.56 s. A second preceding measurement did not reach the selection control within the harness timeout. Every successful timed run used the two Membership updates with the same recorded input. The initial 2.96 s and 10.02 s observations did not reproduce a slowdown in the matched selection. These timings include local browser and fixture waits. [Timing samples](evidence/timing-candidate.jsonl)
- All seven canister hashes, controllers, placements, settings and cycle balances matched the deployment assumptions. Certified subnet state observations supported the established prepayment assumptions. Every changed frontend passed the 14-day margin gate. [Preflight](evidence/before.json) · [Certified subnet metrics](evidence/subnet-metrics.json) · [ICP cycle costs](https://docs.internetcomputer.org/references/cycle-costs/)

## Production installation

The balance delta is the observed installation-window debit. It includes any concurrent idle or request charges during that window. The reserve estimate uses the reported daily idle burn, a 30-day freezing threshold and one full fallback prepayment. It excludes future workload and tariff changes.

| Frontend | Completed UTC | Installed gzip SHA-256 | Window debit in cycles |
| --- | --- | --- | ---: |
| Subnet Activity | 07:31:52 | `ee3fbfe58d5d18e4432badf911a258999b4541f0bd363883540751217e0019b8` | 5,021,212,645 |
| Membership Inspector | 07:32:00 | `f05a20bf753c8af290ad3ecb93c76b8920f750463207d708c77a207fbf933065` | 5,591,957,454 |
| Node Performance | 07:32:07 | `df7cfc9b3483f3d7020d6974ea940d8c0ff8386d683ec36cd00fd13047fd8a4c` | 5,592,184,675 |
| Network Nexus host | 07:32:17 | `2ed7035bb45a71a18c0ff1d607b90e984c466380baa0ca4151b19d647bd38fe1` | 12,503,286,042 |

All 19 changed-frontend responses were version-2-certified and matched assets in their exact packages. Raw origins returned HTTP 403. No production rollback was needed. [Installation receipts and gateway proofs](evidence/install)

The reviewer, IC Node Map and standalone frontend kept their preceding module hashes. The reviewer retained all 24 observation manifests, the exact sampled raw evidence hashes and the established availability state of observation 24. Its Registry checkpoint remained 4,270 toward 65,958 and stable memory remained 151,060,480 bytes. The collector remained disabled and idle. The standalone catalogue and map served certified responses. [Retained evidence](evidence/retained) · [Standalone proof](evidence/standalone-gateway.json)

The deployment account remained at **0.01122351 ICP**. The European-widget funding review remains **29 January 2027**. [Post-installation balances](evidence/after.json) · [Installation summary](evidence/summary.json)

| Canister | Final liquid and total cycles | Additional idle days above freezing and fallback |
| --- | ---: | ---: |
| Network Nexus host | 2,325,007,713,155 | 617.72 |
| Subnet Activity | 406,359,767,199 | 86.05 |
| Membership Inspector | 407,422,527,264 | 84.72 |
| IC Node Map | 417,256,330,154 | 97.62 |
| Node Performance | 407,349,748,037 | 84.64 |
| Shared reviewer | 2,559,357,220,666 | 110.93 |
| Standalone frontend | 2,576,412,456,664 | 663.65 |

## Live workflow

- Activity loaded automatically and displayed 23 observed proposals affecting 23 subnets. The 390-pixel walkthrough distinguished the 98-subnet Registry roster. The relative label advanced from one to two minutes at the same absolute observation time with zero reviewer updates while the clock advanced. Desktop and mobile widget jumps worked, and the preexisting saved dashboard survived opening and saving the prepared example. [Desktop queue](evidence/queue.png) · [390-pixel queue](evidence/mobile-activity.png) · [Roster and clock](evidence/mobile-roster.json)
- #145052 reached a verified Membership comparison using the two-update path, with a 15-node before/proposed union and the matching independent map and finite Performance scope. The queue and accepted-review captures are about 52 seconds apart. This is an approximate observation window based on the captures. [Desktop review](evidence/live-desktop.png) · [Independent map](evidence/live-map.png) · [Browser method log](evidence/smoke.log)
- The editor focused the first field. The exported report qualified the pending cross-proposal search, the conditional two-fault margin and the scope of incoming-assignment evidence. The rendered preview retained insertion and deletion markup. The copied Markdown matched the ZIP's `review.md` byte for byte. The archive contained a valid map PNG. The separate technical export retained the input digest and final Governance receipt. [Editor](evidence/live-editor.png) · [Preview](evidence/live-review-preview.png) · [Markdown](evidence/live-review.md) · [ZIP](evidence/live-review.zip) · [Technical evidence](evidence/technical-evidence.md)
- Native charts rendered both periods. One removed node showed 0.00% across six compatible seven-day intervals and 0.01% across 29 compatible thirty-day intervals. The other showed 0.08% and 0.23%. Red markers identified nonzero failures independently of stack height. The separate native audit reproduced the visible totals and compatible counts from the same exact 15-node scope. Boundary gaps were excluded. Incoming history was unavailable within the accepted Registry scope. The same-scope refresh kept its prior dated observation on-screen. [Seven days](evidence/native-7-day.png) · [Thirty days](evidence/native-30-day.png) · [Refresh](evidence/native-refresh.png) · [Native counter audit](evidence/native-verification.json)

The browser runner ended during the Next selection before saving a completed review for it. A bounded recovery attempt reached a reviewer source deadline while reopening #145052. Next completion, revisit draft restoration, the live Update review checks action and the current-subnet Members view therefore remain covered by the accepted fixture evidence rather than this production walkthrough. The native audit covered two outgoing nodes with small or zero observed failure shares and did not exercise a live counter restart. There is no new mainnet source-acquisition speed claim. The temporary browsers and replicas were stopped. [Recovery trace](evidence/recovery-smoke.json) · [Accepted fixture evidence](../reviewer-workflow-candidate/README.md)
