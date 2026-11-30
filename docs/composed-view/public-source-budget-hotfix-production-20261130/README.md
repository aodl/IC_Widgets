# Public source-read hotfix production record

At 10:12:05 UTC on 30 November 2026 the shared reviewer was upgraded in place to `3387a412dc662ec395e4fe2a9c1f5eb330cf8d09b4d739a4a6d035cc4bc0bb0e`. The upgrade removed the cumulative public physical-source-read allowance. Ingress admission, per-request limits, dispatch reservations, the liquid floor and the other existing safeguards remain in force.

The published package was downloaded and verified by its exact compressed and uncompressed digests before installation. The package came from runtime revision `7b2a407167b2151bdfff6f6b3120699b5b1d53f6`. Its Candid is byte-identical to the preceding package. [Exact package and reproducibility](../../release-candidates/public-source-budget-hotfix/README.md) · [Hosted runtime verification](https://github.com/aodl/IC_Widgets/actions/runs/46396230571)

## Production state and operations

All other six module hashes, settings and controllers matched the accepted release. All seven placements matched their accepted subnets. The reviewer retained 151,060,480 stable-memory bytes, all 24 retained observation manifests, the sampled Governance replies and the established unavailable raw body for observation 24. Its Registry checkpoint remained 4,270 with fixed target 65,958. The collector remained disabled without an active lease. [Preflight](evidence/before.json) · [Postflight](evidence/after.json) · [Retained raw evidence](evidence/retained-raw.json) · [Collector](evidence/collection-status.json) · [Registry](evidence/registry-status.json)

The installation-window balance fell from 2,505,640,019,044 to 2,462,804,805,896 cycles, an observed debit of 42,835,213,148 cycles. The debit includes any charges during the measured interval. The postflight balance had about 94.5 additional idle days above estimated freezing, a full Fiduciary fallback prepayment and the 50-billion-cycle dispatch floor. Sustained request use can consume this margin. Check the reviewer balance after the outstanding review batch or within 24 hours, whichever comes first. [Installation-window accounting](evidence/install.json) · [ICP cycle rates](https://docs.internetcomputer.org/references/cycle-costs/)

## Bounded browser verification

The live dashboard loaded Activity successfully. The observed queue contained zero eligible Subnet Membership proposals, so a fresh live proposal export could not be exercised. A current-membership inspection resolved the live subnet at Registry 66,321 and populated the independent map. [Current membership](evidence/current-membership.json) · [Rendered dashboard](evidence/current-membership.png). The existing production standalone exported a valid ZIP from its labelled bundled Membership fixture with zero reviewer or external requests. The disposable exact-package batch independently verified 23 distinct prospective Membership calculations and their fresh final checks. [Live Activity](evidence/activity.json) · [Fixture export check](evidence/fixture-export.json) · [Bundled fixture ZIP](evidence/fixture-review.zip) · [Batch measurements](../../release-candidates/public-source-budget-hotfix/evidence/batch.log)

The deployment account retained 0.01122351 ICP. This release required no funding or configuration changes.
