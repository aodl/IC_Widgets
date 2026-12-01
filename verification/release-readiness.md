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
