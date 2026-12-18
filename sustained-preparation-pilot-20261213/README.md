# Sustained prepared-results evaluation

The fifth pilot delivered two certified mainnet Membership results, including independent cache reads and byte-for-byte publication parity. This follow-up retains the installed package and the same production limits. It changes the local operator launch and stop supervision. [Fifth pilot and frozen artifacts](https://github.com/aodl/IC_Widgets/tree/66808b67cfb4bdbce84ade9c336b634ff9e70462/timer-liquidity-pilot-20261213)

## Durable bounded operation

The previous supervisor's recorded status 143 established how the caller observed termination. The accessible environment logs did not identify the signal sender. The previous watchdog did survive the session and the operator confirmed a certified pause. The user service manager did not offer a user bus in this environment. The new bounded launch uses the installed tmux binary with a private socket, a single detached job and a separately sessionized watchdog. It does not alter service-manager or host settings. Two-way process checks and heartbeats stop the pilot on a missing peer. File-backed heartbeat, catalogue, resource and stop evidence persist after the controlling command exits. The caller cannot confirm a pause with a certificate for a different pilot deadline when activation is known. The IC duration and accounting caps continue to apply independently if the host is lost.

Fault tests use a disposable transport, the actual operator control functions and two real OS processes. They exercise terminating the controller, terminating the supervisor and watchdog individually, stale and malformed observations, and a malformed heartbeat. A short probe measures OS session detachment and a separate soak exercises the complete supervisor and watchdog pair. These tests cannot establish survival of a host outage. During a host-wide loss, the IC caps remain the independent safeguard.

The authorised window keeps the 500-billion-cycle allowance, 250-billion per-job reservation, eight slots, 960-billion daily allowance, 230-billion timer working capital, 925-billion foreground provision, 100-billion foreground contingency and actual protected operating and rollback reserve. No package rebuild or runtime installation is part of this pilot.

[Proposed closeout sequence](CLOSEOUT.md)

The live supervisor and watchdog test pair remained operational for more than 315 seconds after its controlling shell terminated with status 143. A separate 315-second OS detachment probe also passed. Both probes then closed. Seven process fault cases confirmed simulated certified pause, including supervisor loss, watchdog loss or stall, malformed heartbeat, malformed or stale observations and a reserve breach. The previous exact-package disposable run separately exercised the pause path against a real Reviewer canister. A focused check verifies that the production pause adapter requires the active window's certified deadline when activation is known. [Soak evidence](qualification/durable-soak.json) · [Fault results](qualification/process-accepted.log) · [Window checks](qualification/window-tests.log)

## Production outcome

The detached supervisor and watchdog remained healthy beyond the fifth-pilot session exit point. This window opened at **14:23:44.077 UTC** and confirmed certified pause at **14:33:55.354 UTC**, after **10 minutes 11 seconds**. Following three successive mismatched observation brackets, the supervisor could not pair the authenticated management balance with an unchanged certified accounting state. Its strict check stopped the window. The preliminary protected-reserve checks did not report a breach. The paired readings that triggered the retries were not persisted, so the exact certified fields that moved and the request latency of each rejected attempt cannot be recovered from this record. A focused replay uses constructed transitions and verifies both the stop after three mismatches and acceptance when the third attempt matches. No activation retry followed. [Stop log](production/stop.jsonl) · [Same-window certified pause](production/certified-pause.json) · [Pairing replay](qualification/alignment-replay.log)

Both existing Membership revisions revalidated at their original Registry **67,274** pin within the first 72.01 seconds. The pilot carried both certified results forward. Independent readers received identical bytes, including the second result after pause. The mainnet browser workflow again retained and reopened a result and matched copied Markdown and direct PNG to the ZIP. The successful bounded foreground retry completed in **25.42 seconds** after an initial busy response. [First revalidation](production/FIRST-MAINTENANCE.md) · [Browser and foreground](production/journey/) · [Second result after pause](production/paused-second-read.json)

Four complete discovery scans each observed **64 proposals**. They found the same two eligible Membership cases, with zero deferral, no hydration failures, and 55 unsupported, six recognised-only and one historical-only exclusion. The post-opening scans committed about **137–144 seconds** apart. Production recorded six new voting observations for each result. Median voting age in attended samples after the first fresh read was **45.28 seconds** for #145680 and **54.85 seconds** for #145679. The scheduler made **86 source calls** over 34 jobs, with zero new method deadlines, job deadlines or other source rejections and three additional foreground yields. The stop preceded the next 15-minute evidence revalidation. Newer-pin acquisition, later revalidation rounds, voting closure and expiry therefore remain disposable-qualified. [Observation series](production/series-final.json) · [Production catalogue tape](production/catalogue.jsonl)

| Resource measure | Cycles |
| --- | ---: |
| Reviewer funding, costing 0.02232771 ICP including the ledger fee | 25,190,663,743 |
| Opening authenticated liquid | 3,409,659,425,630 |
| Lowest observed liquid | 3,067,219,268,781 |
| Peak observed gross drawdown including cumulative settled charges | 342,440,156,849 |
| Minimum sampled margin over the protected operating and rollback floor | 1,438,833,972,589 |
| Pilot accounted total | 12,731,054,430 |
| Scheduler job-window observed debit | 7,831,054,430 |
| Job-window debit after both opening revalidations and the first complete scan, over about 8 minutes 18 seconds | 5,569,387,729 |
| Gross settled decrease including foreground, idle and observations | 14,174,626,815 |
| Settled liquid at 14:36:40 UTC | 3,395,484,798,815 |
| Settled margin over the protected operating and rollback floor | 1,767,099,502,623 |
| Settled margin over the full opening gate | 10,802,514,331 |

Stable allocation held at **184,614,912 bytes**. Management reserved cycles remained zero, and the final authenticated and certified gate preserved the recorded module identities, placements, controllers and settings. The legacy collector remained disabled. No module was rebuilt or installed. [Resources](production/resources.jsonl) · [Measured summary](production/production-summary.json) · [Settled gate](production/final-gate.json)

## Operating recommendation

Keep production preparation paused at this checkpoint. The short measured workload supports retaining the existing discovery and evidence cadence, source deadlines and separate **230-billion-cycle** timer working-capital provision. The approximately **40.2 billion cycles per hour** implied by the post-opening job-window observations is a planning reference for this two-result workload and excludes the remaining operating overhead. The pilot ended before a second evidence-refresh round and cannot establish a sustainable daily cost.

Before another separately authorised window, record and time the rejected accounting brackets and qualify a reliable way to pair them under real scheduling turnover. Keep the protected-liquid check, strict accounting check and pause conditions in force. A later evaluation should span at least two scheduled 15-minute revalidation intervals and observe a naturally changed Registry pin or clearly record its absence. The current sustained window remains closed. [Proposed closeout](CLOSEOUT.md)

## Keep operating windows separate

Start each qualified window with a fresh run directory in `ATTENDED_RUN_DIR`. Save the development monitor's `--preparation-opportunity` output after a fresh native Governance scan. It must show a supported undecided proposal still accepting votes. Use the exact gate and the saved observation.

```sh
python3 operations/attend.py run --gate /path/to/fresh-gate.json --opportunity /path/to/opportunity.json
```

Populate that run directory with the fresh collector observation before launching the detached supervisor. The gate retains its 95-second freshness check, exact certified module check, full funded headroom and the final authenticated sample. The opportunity check rejects missing, unresolved, stale and expired workloads. The supervisor and watchdog keep the opening opportunity, activation intent and certificate with that window.

The first-result observation requires a certified voting observation made during the window with an effective deadline still ahead. The report records whether Reviewer prepared the result during this window or served retained evidence. Before accepting the controlled foreground request, the monitor checks `useful-result.json` from the two independent certified reads against the current proposal, revision and original Registry pin. A retained result may qualify after new voting observation and independent reads.

If the fresh gate shows a shortfall and there is an eligible workload, collect the certified CMC quote, current ICP ledger fee and fresh `codex_local` default wallet balance. Take cumulative phase spending including fees from the reconciled expenditure ledger. The read-only planner uses the 0.75 ICP phase cap and reports the minimum transfer rounded up, with one projected idle day only when the available allowance covers it. The full pilot reserve already includes the separately protected seven-day buffer. The CMC permyriad rate gives cycles per e8s at the protocol conversion price. [ICP cycle costs](https://docs.internetcomputer.org/references/cycle-costs/#xdr-exchange-rate)

```sh
python3 operations/funding_plan.py --gate /path/to/fresh-gate.json \
  --opportunity /path/to/opportunity.json --quote /path/to/verified-cmc-quote.json \
  --wallet-e8s WALLET --spent-e8s PHASE_DEBITS --fee-e8s LEDGER_FEE
```

Use only the verified Reviewer funding destination and a fresh quote at transfer time. Check the transfer block, actual credited cycles and cumulative wallet debit, then regenerate the full activation gate. The planner does not submit a transaction or establish that the CMC will settle at the quoted value.

Generate the observation series with `python3 operations/series.py /path/to/window > /path/to/window/series-final.json`. Then summarise the settled window with `operations/report.py --run-dir /path/to/window --opening-gate /path/to/fresh-gate.json --closing-gate /path/to/settled-gate.json`. The attended pilot observations and the previous 13 December gate stay at their original paths. The revised reporter reproduced the earlier measured 611.277-second duration, 14,174,626,815-cycle settled gross decrease and matching identities and settings.

The cost split uses the first complete certified discovery to identify the opening cohort. A retained candidate in that cohort still needs a voting observation from the new window. Opening work ends at the first scheduled and fully funded accounting sample after the whole cohort has a current result and its work has settled. The report leaves the split unavailable when the evidence lacks that boundary. It lists later accepted result events alongside the post-opening debit. Later work can include new preparation as well as maintenance. The observation series counts fresh voting reads visible while preparation was enabled separately from the total, which can include retained observations or a voting observation first seen after pause. It records departures with their last observed lifecycle and lists only the entries still present at the final observation. A departure alone does not confirm voting closure.

| Archived mainnet workload | Opening scheduler debit | Later scheduler debit | Observed time after opening |
| --- | ---: | ---: | ---: |
| Two initial results from an empty catalogue | 3,592,652,825 cycles | 384,631,068 cycles | 96.387 seconds |
| The same two retained results with new voting observations | 2,261,666,701 cycles | 5,569,387,729 cycles | 498.338 seconds |

These are scheduler job-window measurements. The full settled balance decreases were 6,700,393,233 and 14,174,626,815 cycles respectively, including foreground and other overhead. Both operating windows were short and used different workloads. They establish a cost boundary for the next finite run and leave sustainable daily cadence unqualified. [Initial preparation evidence](../timer-liquidity-pilot-20261213/README.md#mainnet-operation-and-settlement) · [Retained workload evidence](#production-outcome)

### Settled production planning refresh, 17 December 22:24 UTC

Fresh certified placement and authenticated management observations agreed on the installed combined-subnet Reviewer `6badc1e37877297d114b347a25685bdb68716d476084e7685a14cc85bf6a9fca` on its existing 34-node subnet. Liquid cycles were **3,106,163,365,737**, reserves were zero, and stable memory was unchanged at **184,614,912 bytes**. The certified catalogue reported Paused. [Installed source, matched rollback and resource baseline](https://github.com/aodl/IC_Widgets/tree/c81dec64d6fba465ed71f24d0279365dbad27a2e/docs/composability/subnet-exploration-release/production)

Retaining the prior growth cushion of 768,457,108 cycles per day on top of the observed idle burn projects 15,576,963,171 cycles per day. The protected reserve is 1,629,053,583,260 cycles, accounting for the exact rollback prepayment, 30 days of freezing reserve, the additional 14 days, the separate seven-day buffer and the established floor. The two-hour gate is **3,385,351,663,525 cycles**. The observed balance was **279,188,297,788 cycles short**. The 230-billion timer and 925-billion foreground provisions remain temporary liquidity. No funding or activation took place. The opening gate still requires fresh authenticated and certified inputs when eligible work is present. [ICP tariff table](https://docs.internetcomputer.org/references/cycle-costs/#cost-table)

### Calculator for the installed combined Reviewer

The read-only operator calculator consumes a fresh directory containing authenticated `reviewer.json`, signed `placement.json`, the pinned Reviewer subnet record decoded as `<subnet>.subnet.txt`, and the start and finish timestamps in `status-started.txt` and `status-finished.txt`. It uses the existing authenticated management and IC certificate sampling route. Verify the exact package or rollback from the frozen release files before funding or starting a run.

Run `python3 operations/gate.py SAMPLE COMBINED_RELEASE ROLLBACK_WASM PACKAGE_B_PRODUCTION_SETTINGS` with the observed sample directory, frozen combined release directory, its exact Package B rollback, and the verified Package B installation resource record. The calculator validates both gzip and raw bytes, the signed placement and settings agreement, the application tariff, the storage reservation threshold and stable growth. The protected reserve keeps the exact rollback prepayment, even when the window is paused. The approved provisional funding cap still applies separately if there is a real opportunity.

On 17 December the calculator verified the installed Reviewer and put its full opening requirement at **3,385,799,049,468 cycles**, with **280,934,228,182 cycles** additional liquidity needed at the sampled balance. A separate complete one-query scan at 22:46 found zero undecided proposals. No transfer or activation was justified by that observation. Twelve focused replay and accounting tests passed. [Read-only opening gate](qualification/combined-subnet/read-only-opening-gate.json) · [Undecided observation](qualification/combined-subnet/undecided-observation.json)

## One automatic evaluation

The trusted schedule runs `operations/handoff.py kick` after native discovery, independently of the editorial worker. A positive opportunity starts a detached runner. The runner checks the directed Governance observation against the saved executable, repeats it before any funding and again immediately before handing off to the existing supervisor. It uses the reviewed artifact, authenticated management settings and certified placement when calculating both the opening and settled gates. Its private state directory and lock are shared by scheduled and manual invocations of this handoff. Use that same path to operate this window. The established watchdog and on-chain expiry remain independent of the runner.

The handoff uses the reviewed funding planner to compare the documented phase debit, actual wallet balance, ledger fee and certified CMC quote. It journals the identity and amount before transfer. An ambiguous transfer is never resubmitted. A verified transfer is recorded against the phase allowance and reused if the workload changes before activation. The report and queue review are written after a matching certified pause, settlement and fresh protected-reserve assessment. The handoff stops after one dispatched evaluation. It does not renew it. Further releases and funding operations must check the same window lock and reconcile any outstanding funding intent first.

The controlled qualification covers idle, eligible, insufficient funds, stale executable, duplicate invocation, interruption after transfer and interruption through pause. The archive rehearsal used a local Git remote and verified that both spending and the result assessment are recorded once. Production activation, independent certified delivery and actual cycle usage still require a genuine eligible workload. The six-hour schedule remains unchanged. The observed quickly executed function 47 cohort is outside the installed preparation dispatch, so it does not establish that supported opportunities are being missed. Use the existing history scan to identify supported proposals whose pre-execution interval was missed before considering a cadence change.

Pause the automatic evaluation by removing the handoff call from the existing Governance launcher. This does not stop a running window. Stop a running window through the already qualified pause path and wait for the certified matching deadline and settled closeout. A fenced ambiguous transfer or activation calls for reconciliation, never deleting the records or rerunning the action.
