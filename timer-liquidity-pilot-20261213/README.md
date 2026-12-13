# Reviewer timer liquidity and fifth attended pilot

The operating model preserves the installed Reviewer gzip `9ad558b70333d5afd940b1b74dfd0ec1e9a94e2cab9a92234602cac048a26c1e`. The runtime remains the frozen [production-readiness package](https://github.com/aodl/IC_Widgets/blob/2d0c14894135d9c820e76810b7c5e24b81b31bff/prepared-production-readiness-20261212/manifest.json). The [fourth pilot](https://github.com/aodl/IC_Widgets/tree/ce9e39165a14549b43ad233fe461b81442bd1f3f/readiness-production-pilot-20261213) stopped on the first outstanding scheduled batch and returned to a certified pause.

## Working capital

On the 34-node disposable replica the first two-call job drew down **330,463,072,638 cycles** and the source-call quote was **220,228,534,766 cycles**. The difference was about **110.235 billion cycles**, including timer overhead and small intervening charges. The pinned CDK calls the timer executor with a charged bounded-wait self-call. The executor awaits the scheduled job before replying. The same runner rearms at the next opportunity and also schedules a watchdog bounded by the pilot deadline. The latter can dispatch before the first executor finishes. Clearing the next timer or fencing the job at pause does not release an invocation already dispatched. [Pinned timer dispatch](https://github.com/dfinity/cdk-rs/blob/c3f3885f5f71c5ff1ab0bfd61bc929e1ad84f499/ic-cdk-timers/src/global_timer.rs) · [Pinned executor](https://github.com/dfinity/cdk-rs/blob/c3f3885f5f71c5ff1ab0bfd61bc929e1ad84f499/ic-cdk-timers/src/timer_executor.rs) · [Reviewer rearm and watchdog](https://github.com/aodl/IC_Widgets/blob/e175c0db0a4b657d52a951fa6c346461170a44d8/canisters/reviewer/src/on_demand/prepared_spike/schedule.rs#L246-L335)

The opening gate provisions **230 billion cycles** separately for two timer self-calls at 115 billion each. The existing 250-billion job reserve covers the source calls inside the 500-billion pilot ceiling. The 925-billion foreground provision, separate 100-billion foreground contingency, projected idle consumption and protected operating and rollback reserve remain in the gate. This changes working capital and leaves the pilot and daily spending allowances unchanged.

The attended monitor checks actual observed liquid against the protected and remaining-accounting floors. With the opening provision authenticated, it can tolerate a draw on that provision for up to 145 seconds while seeking direct evidence of recovery. It grants no credit for expected refunds. A shortfall against protected liquid, unexpected management reservations or loss of the observation stream invokes the pause path. Once an unsettled interval starts, subsequent observations do not extend it. A paused sample is useful for settlement and cannot establish recovery against active commitments. No attended foreground requests are submitted while either settlement check is outstanding.

## Exact-package disposable acceptance

The exact frozen Reviewer ran with the prior delayed mixed workload on a 34-node fiduciary replica. Its opening observed liquid was **3,391,678,188,933 cycles**, approximately 7 billion above the **3,384,682,284,484** production-equivalent gate. The active integration used the same attended reserve policy and real disposable liquid and scheduler observations through a local transport. The gateway separately validated the certified catalogue and both result payloads. The acquisition source fixture deliberately delays stages and injects a transient rejection. Its proposal identities and Registry pins are disposable.

| Observation | Result |
| --- | --- |
| Complete mixed scan | 14 observed, two eligible, 24.25 seconds |
| 13-node Membership | Registry 70, 117.75 seconds, full scoped comparison and 45 retained replies |
| 7-node Membership | Registry 70, 186.50 seconds, full scoped comparison and 35 retained replies |
| Cache reads | Two independent readers received identical certified bytes per result with unchanged Governance and Registry call counts |
| Further work | Smaller-page rescan, foreground yielding and successful ordinary review, unchanged-pin revalidation, new pin 71 revision, exact voting closure |
| Expiry and interruption | Scheduled work was in flight at the deadline, the certified catalogue paused, the accepted open result remained, and the liquid balance rebounded |
| Final local account | 255,518,450,887 accounted including the conservative 250-billion interruption, versus 4,686,688,997 cycles gross liquid decrease; zero management-reserved cycles |

The 220,228,576,612-cycle peak source quote and 334,501,945,724-cycle largest instrumented gross reduction from the opening balance are distinct measurements. The gross observation includes earlier settled charges. The expiry observation captured a roughly 220.31-billion outstanding drawdown and subsequent repayment. The replica processed timer dispatch and the new reservation within one round at the first job and processed the short deadline callback within one sampled round. Those two transitions therefore do not independently isolate a timer-only balance or a two-timer peak. An arithmetic replay covers both orderings, using the measured timer component and the actual source quote. It verifies that a third full timer draw would fail the gate in the same scenario. [Integrated trace](qualification/disposable.log) · [Operational tests](qualification/operational-tests.log)

The separate disposable fault run drove the actual supervisor pause at **1,591,809,587,813 liquid cycles**, below the protected floor, and the independent watchdog pause after a previously funded sample lost monitoring. Both paths checked the paused catalogue via the local transport. Six operational tests and seven base reserve tests passed. [Fault run](qualification/faults.log) · [Reproduction](qualification/REPLAY.md)

The pre-funding production observation confirmed the frozen module on its 34-node subnet, prior paused scheduler state and disabled legacy collector. The revised opening gate was **3,384,682,284,484 cycles** with observed liquid **3,160,621,091,910 cycles**, a **224,061,192,574-cycle** shortfall. The protected reserve alone was **1,628,385,296,192 cycles**. [Authenticated and certified gate](production/pre-funding-gate.json)

## Mainnet operation and settlement

The fifth pilot opened at **13:41:22.513 UTC** and certified pause at **13:46:11.675 UTC**. Both admitted proposals completed useful, certified Membership comparisons at Registry **67,274**. #145679 was ready in **86.66 seconds** from activation and #145680 in **148.89 seconds**. Two full scans observed 66 proposals each. Neither scan deferred eligible work. Both results had complete scoped topology for one affected subnet of 127 listed. The scheduler made **92 source calls** across ten jobs with no new per-method call deadlines, overall job deadlines or other source rejections. [First result](production/FIRST-RESULT.md) · [Second result](production/second-useful-result.json) · [Acquisition tape](production/catalogue.jsonl)

Independent readers received identical certified snapshots. The offline-backed saved case, browser-local review ZIP, manually copied Markdown and direct map PNG agreed. After pause, a repeated independent query pair delivered the same cached revision with source calls and accounted use unchanged. Both results remained certified when paused. Voting observations attached to them were 9.7 and 14.4 seconds old at the pause certificate. The short window did not exercise mainnet Registry revalidation, evidence expiry or voting closure. Those transitions were exercised on the delayed disposable replica. [Composed browser journey](production/journey/) · [Paused cache counters](production/cache-paused-counters.json)

After both results were available, one attended ordinary Activity request completed at Registry 67,274 in **26.89 seconds**. It performed 13 physical source calls, reused one source receipt and reported a **220,228,576,612-cycle** peak batch reservation. Preparation reported “Waiting for interactive review” while the request ran and subsequently resumed. The request's observed balance difference was **1,138,422,856 cycles**, which is a request-window measurement. [Foreground observation](production/foreground-summary.json)

The attended supervisor ended with status **143**. The exact signal sender was not established. I issued a pause after observing the loss, before the independent watchdog's permitted heartbeat gap elapsed. This was a monitoring-continuity stop. The previous resource samples still covered the operating and rollback reserve, and I left the service paused without restarting the pilot. The watchdog's automatic loss-of-stream pause was exercised in the separate disposable fault test. [Production stop](production/stop.jsonl) · [Certified pause](production/certified-pause.json)

| Resource measure | Cycles |
| --- | ---: |
| Reviewer funding, costing 0.20416359 ICP including the ledger fee | 231,061,202,957 |
| Opening liquid | 3,391,615,859,151 |
| Lowest observed attended liquid | 3,057,515,060,318 |
| Largest observed gross balance drawdown including earlier settled charges | 334,100,798,833 |
| Minimum observed margin above the protected reserve | 1,429,129,764,126 |
| Pilot accounted usage | 5,327,283,893 |
| Scheduler job-window observed debit | 3,977,283,893 |
| Gross settled decrease from the opening gate, including foreground, idle and observations | 6,700,393,233 |
| Settled liquid at 13:48:52 UTC | 3,384,915,465,918 |
| Settled margin above the protected operating and rollback reserve | 1,756,530,169,726 |
| Settled margin above the full opening gate | 233,181,434 |

Stable allocation remained **184,614,912 bytes** and management reserved cycles remained zero. The final gate matched Reviewer, Inspector and Nexus identities, controller sets, settings and placement. No installation, rebuild or settings mutation occurred, and the collector remained disabled. The established PR stack was untouched. [Activation](production/ACTIVATION.md) · [Sampled resources](production/resources.jsonl) · [Settlement](production/final-gate.json) · [Measured summary](production/production-summary.json)

Keep the service paused at this checkpoint. The useful results support retaining the ten-second waits and the separate 230-billion working-capital provision with the existing pilot envelope. A longer attended observation would require durable supervision independent of the controlling tool session and a fresh full gate. The four-minute outcome provides no measured basis for indefinite preparation or a sustainable daily cost projection.
