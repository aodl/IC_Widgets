# Boundary release readiness

## Exact release scope

| Component | Reason for changing the package |
| --- | --- |
| Reviewer | Adds the bounded capture and resume methods and the idle query. Stores roster checkpoints in append-only stable memory 24 without changing the existing Boundary or Membership interface. |
| Inspector | Coordinates capture and resume, displays configuration and geographical evidence, exports the revised publication, and publishes a historical map scene on saved-case opening. |
| Standalone | Ships the same Boundary review, report and browser-library changes in the independent frontend. |
| Activity | Changes the Boundary discovery progress wording to describe Boundary role proposals. The existing selection contracts still apply. |
| Map | Uses Boundary role wording in shared map site counts. The map scene format and rendering contract still apply. |

The full candidate order tested is Reviewer, Map, Activity, Inspector, Standalone. Rollback reverses that order, restoring the prior frontends before the prior Reviewer. No Nexus host or Performance package is in scope. Activity and Map have presentation-only changes. A limited release retaining the preceding Map would keep its older site-count labels. That would be a separate release-scope decision.

## Read-only mainnet preflight

The 1 December 2026 sample at approximately 17:04 UTC matched all five predecessor module hashes, both established controller principals, running settings and certified placements. Reviewer and Standalone were on the 34-node Fiduciary subnet, and Activity, Inspector and Map on the 13-node European application subnet. The raw observations are separate from production state changes. All reserve estimates use two full prepayments, the existing 30-day freezing reserve and 14 additional idle days. Reviewer also reserves the existing 50-billion-cycle liquid floor.

| Target | Liquid cycles | Required under policy | Surplus or shortfall |
| --- | ---: | ---: | ---: |
| Reviewer | 2,240,572,823,193 | 2,198,876,291,492 | +41,696,531,701 |
| Activity | 689,986,591,390 | 640,336,134,772 | +49,650,456,618 |
| Inspector | 689,185,554,997 | 641,315,814,572 | +47,869,740,425 |
| Map | 410,776,348,853 | 640,436,259,588 | **-229,659,910,735** |
| Standalone | 2,519,012,023,471 | 1,685,967,394,228 | +833,044,629,243 |

The five-package production release is blocked on Map headroom. Reviewer also has finite headroom, with 17.17 additional estimated idle days at sampling. Recheck immediately before a separately authorized rollout. The release plan does not alter controller or management settings. The preceding compressed bytes are retrieved and SHA-256 checked before rehearsal. [Machine-readable preflight](production-preflight.json) · [Exact candidate and predecessor hashes](../package-manifest.json)

The live reviewer still reports all 24 previously archived observation records with matching digests. Its Registry ingest cursor remains 4,270 with fixed target 65,958. The collector is disabled, with no active lease. Historic browser packages are separate from reviewer stable state.

## Hosted verification

The [pull request run](https://github.com/aodl/IC_Widgets/actions/runs/46698749047) passed formatting, both Clippy targets, the M0 suite, and frontend binding and bundle checks. The checked merge tree, `7903aa4339037404626d56a04512be21ca47bb46`, equals the exact candidate's Git tree. No source changes or rebuilt packages distinguish it from the candidate reviewed here. A duplicate [push-triggered run](https://github.com/aodl/IC_Widgets/actions/runs/46698737381) stopped before tests because a tool download returned HTTP 618. The full PR run completed on the same tree.

## Disposable retained-state upgrade

The repository's exact deployed-module upgrade test passed with the published predecessor and candidate Reviewer packages. It preserved all nine seeded retained observations, sampled Governance bytes, the 4,270 Registry cursor and its 65,958 target, controller settings, and a disabled and unleased collector over 24 hours of disposable time. The fixture observations are independent of the 24 production observations checked read-only.

## Exact-package installation and rollback rehearsal

A disposable replica installed each preceding compressed module, installed the five exact candidates in the planned order, then restored each exact predecessor in reverse. It verified management-observed module digests and unchanged controllers after every change. The preceding review Candid endpoint completed a fixture review at each mixed-version step. The frontend HTTP assets and content-addressed bundles were fetched from each installed Wasm. The Standalone Firewall route remained available.

An incomplete checkpoint created with the candidate Reviewer survived the predecessor Reviewer, which has no continuation endpoint. Re-upgrading resumed the original fixture pin and passed final verification. The experiment restored the predecessor again and checked the collector, Registry checkpoint and durable evidence invariants. [Exact installation and rollback log](rollback-rehearsal.log) · [Retained-state test log](retained-reviewer-state.log)

All six revised packages were generated offline from the original captured inputs. Their comparison identifiers and package hashes are recorded alongside the original package hashes. [Offline regeneration verification](offline-regeneration.json)

Chromium opened the exact previously installed Standalone, the candidate, and the rollback assets against the same disposable browser library. The six original ZIPs downloaded byte-for-byte before and after upgrade. Re-preparing #145096 saved a separate revision and retained the earlier version. Both survived rollback and were downloadable with their expected hashes. The browser also imported #145096 into the exact candidate Inspector, then passed the historical scene to the exact preceding Map through the existing Network Nexus host. Source API traffic was blocked throughout. [Exact-asset browser verification](exact-browser.json)
