# Reviewer preparation eligibility candidate

[Draft IC Widgets PR #36](https://github.com/aodl/IC_Widgets/pull/36) is based on PR #35 and retains the PR #34 and #35 ancestry. Reviewer is the only runtime package. [The second production pilot](https://github.com/aodl/IC_Widgets/tree/30b8c2ef4819ea47e0ca29435e78c20af2346ff6/reviewer-correction-production-20261211) reached Governance successfully, but all eight slots were occupied by proposals that could not yield substantive reviews. Two separately checked open Membership proposals were absent, and the pilot settled with zero prepared results. This candidate was tested on a disposable replica. Production preparation remains paused and the legacy collector remains disabled.

## Admission and source waits

The bounded public scan reports whether its source pages completed. Separate coverage counts report proposals observed, supported work deferred by the slot limit, excluded actions, historical gaps, omitted payloads and exact-hydration failures. The shortlist uses the existing action classification and Governance lifecycle. It admits the oldest observed supported proposals still undecided and accepting votes, then uses spare capacity for at most two exact reads of unresolved rows per scan. Exact opening and final observations still fence the Registry capture. Accepted evidence retains its slot through the applicable voting lifecycle. Failed unresolved work backs off, and repeatedly failing work can yield capacity when eligible work is waiting. Discovery retains no unbounded archive.

The operator report distinguishes per-method call deadline rejects, other source rejects, the overall job deadline, foreground yielding and incomplete source pagination. Four recorded production entry failures were at observation 1 of the per-proposal refresh, a scheduled `get_proposal_info` call. The candidate gives that scheduled method five seconds instead of three. The test injects an approximately four-second source delay at that method. It reproduces the predecessor deadline and completes the same method on the candidate. The replica supplies actual cross-subnet prepayment quotations. The delay is controlled test input and does not estimate a production latency percentile. No production Registry latency distribution was available. The previous pilot’s first scan took 8.39 seconds from activation to the recorded scan timestamp. That was a scan-level measurement covering multiple calls and scheduler work, so it cannot identify how long an individual page request took. Scheduled Registry and list calls keep the three-second wait, existing list requests remain capped at ten with their oversize response handling, and the two-call batch and 120-second job bound are retained. A bounded-wait rejection describes the caller’s outcome. [Internet Computer inter-canister call semantics](https://internetcomputer.org/guides/canister-calls/inter-canister-calls/)

## Exact-package rehearsal

PocketIC v14 ran the exact predecessor and candidate on a 34-node fiduciary subnet with separate bounded Governance and Registry fixtures. The mixed scan contained 15 rows over three-row pages. Ten newer rows were ineligible for preparation, comprising three unsupported actions, three recognised-only code actions and four executed Membership proposals without retained baselines. The predecessor filled its eight slots and excluded three older eligible proposals. The candidate prepared all three, including an omitted-action row recovered by exact hydration, while preserving the already accepted result. The test exercised one temporary source reject and one case with missing executable bytes. Newer non-reviewable rows saw at most one individual read each. Complete scans retained accurate coverage even when the preparation policy excluded rows.

The exact candidate yielded four results including the prior result after 43.1 virtual seconds in this fixture. From cutover to that observation it made 110 source calls, reached a **220,228,576,612-cycle temporary batch prepayment**, accounted **3,731,013,121 cycles** and drew down **2,710,377,430 liquid cycles**. The 250-billion job reservation and 500-billion pilot accounting ceiling are separate from those measured debits. These measurements demonstrate useful work within the ceiling for this workload. Production discovery-to-result latency and full-window cost remain to be measured.

Two independent readers reused the identical accepted bytes without extra acquisition. The unchanged frontend client verified the catalogue and each new result through an HTTP gateway using the replica trust root. The rehearsal also exercised foreground contention and subsequent admission, confirmed voting closure, stopped Reviewer-only upgrade and exact reverse rollback. Earlier accepted bytes remained available through upgrade and rollback. Both exact Wasms satisfy the unchanged public interface. Inspector, Nexus, Standalone and the other widgets have no new package in this candidate.

Intentional undrained replacement preserved the conservative reservation and accepted result and then admitted new work, with callback and allocator traps logged by the replica. The predecessor qualification also recorded callback traps on deliberate undrained replacement. The supported stopped-and-drained test logged no callback traps. Use the qualified drain procedure in both directions.

- [Mixed workload, certification and rollback log](verification/mixed-fiduciary.log)
- [Focused Rust unit results](verification/unit.log) and [105 frontend tests](verification/web.log)
- [Failed continuation and recovery](verification/pagination.log), [lifecycle classification](verification/lifecycle.log), [low balance and recovery](verification/low-balance.log), [stopped-and-drained upgrade](verification/drained-upgrade.log), and [scheduler operating-envelope regressions](verification/scheduler.log)
- [Hosted evidence backend](https://github.com/aodl/IC_Widgets/actions/runs/48902124948) and [hosted Split browser](https://github.com/aodl/IC_Widgets/actions/runs/48902124953) on qualification revision `06546cf55d6c21068277e046e5b5e7787b004537`
- [Extracted Candid compatibility](verification/interface.txt)
- [Package manifest](manifest.json) and [checksums](SHA256SUMS)

## Read-only production reserve assessment

Management and certified observations finished on **2026-12-11 at 23:56:59 UTC**. Reviewer was on the expected 34-node subnet with the exact predecessor, 3,149,202,506,423 liquid cycles, zero reserved cycles, and 184,614,912 stable bytes. The certified catalogue showed preparation paused and the read-only legacy status showed the collector disabled. The candidate increases raw Wasm size by 106,355 bytes. The assessment retains the 8 MiB stable-growth allowance, freezing reserve, fourteen additional idle days, seven practical-buffer days, the operating floor and both full installation prepayments.

| Gate | Cycles |
| --- | ---: |
| Full installation and rollback gate | 2,413,013,757,731 |
| Available margin before installation | 736,188,748,692 |
| Installation shortfall at this observation | 0 |
| Post-install protected rollback and operating reserve | 1,628,385,296,192 |
| Foreground-safe post-install pilot gate | 3,154,682,284,484 |

The prospective pilot gate includes 500 billion accounted cycles, 925 billion of temporary foreground prepayment provision, a separate 100-billion foreground contingency, and 1,296,988,292 projected cycles of two-hour idle use. On this balance the modeled future funding need spans 5,479,778,061 cycles with zero installation debit to 790,108,239,600 cycles with the full conservative install prepayment debited. Neither number is a settled post-install shortfall. Measure that balance before making a funding decision. No production funds moved for this qualification.

[Management and certified placement](production/management-and-placement.json), [paused catalogue](production/certified-prepared.json), [legacy collector status](production/legacy-collector.json), and [reserve calculation](production/eligibility-reserve.json). Tariff and installation instruction-limit references are in [ICP cycle costs](https://docs.internetcomputer.org/references/cycle-costs/) and [ICP resource limits](https://docs.internetcomputer.org/references/resource-limits/).

## Separate production decision

Refresh the expected predecessor identity, authenticated settings, certified placement, tariffs, balances and complete buffered gate. If approved and the gate passes, pause and drain Reviewer, stop it, upgrade with the frozen candidate, restart with both services disabled and check certified reads, retained evidence and settled balances. On a material failure, establish actual installed state, then drain and stop Reviewer before using the exact predecessor package. Recheck certification, retained evidence and reserves. Measure the full foreground-safe gate on the settled candidate before any separate attended pilot. No other component is in scope.
