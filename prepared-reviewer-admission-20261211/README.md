# Reviewer admission correction · candidate decision

[Reviewer-only draft PR #35](https://github.com/aodl/IC_Widgets/pull/35) · [Initial attended pilot](https://github.com/aodl/IC_Widgets/blob/5176ba4ff76167b241c0aff730ed7aab4c91c76a/prepared-overview-production-20261211/pilot/README.md) · [Installed product-evaluation manifest](https://github.com/aodl/IC_Widgets/blob/dbc0133da5dae5992ec140734a030adf0dec3289/product-evaluation/manifest.json)

## Admission policy

The installed Reviewer recorded an actual **220,228,534,766-cycle** quote for the initial two-call Governance batch on the 34-node application subnet. The predecessor had a 100-billion reservation and stopped before dispatch. At least one call in the pair had a quote above 100 billion, so serialising the existing batch alone could still fail admission.

Reserve **250 billion cycles per job**. This covers the observed batch, the 500-million local-work allowance and **29,271,465,234 cycles** for prior debit before another batch of that size. Every scheduled batch uses the replica's current quote for its exact arguments. The reason for stopping distinguishes an oversized batch from the cumulative job limit. Either hard limit pauses preparation and requires deliberate operator action.

The pilot and UTC-day ledgers hold the same full reservation on admission. A completed job replaces it with observed debit plus the established settlement allowance. A fenced job retains the full reservation. Temporary prepayments cover expensive callback capacity and returned unused cycles. Admission requires 250 billion of remaining pilot allowance and available room in the 960-billion daily allowance. The pilot can still run for at most two hours with 500 billion accounted cycles and eight active entries. If one job is fenced after earlier settled work, the remaining allowance can be too small to admit another job. On-demand admission and all source, time, lifecycle and cache bounds are preserved.

## Qualification

PocketIC 14 ran the frozen predecessor and candidate on its **34-node fiduciary application subnet**, with canonical Governance and Registry fixture canisters on a separate NNS subnet. This used actual replica call-cost quotations and inter-canister calls with disposable source data. The predecessor reproduced the exact 220,228,534,766-cycle production quote and dispatched zero calls. The candidate admitted both scans, including the two terminal pages, at a peak of 220,228,576,612 cycles. The first usable Membership result arrived after two virtual seconds, 72 source calls and 1,426,093,412 accounted cycles. Of that amount, 1,126,093,412 cycles were observed debit. Three independent readers added zero acquisition calls. The existing client verified the certificate, catalogue commitment, source receipts and result identity through the gateway. The exact stopped rollback preserved the same snapshot bytes, the paused ledgers and the disabled collector. [34-node measurements](evidence/fiduciary-admission.json) · [Qualification transcript](evidence/fiduciary-admission.log)

The foreground review on that replica completed with a 110,114,084,306-cycle peak batch quote and 50,479,409 cycles of settled debit. The sample quote is specific to the exercised foreground request. The production availability gate separately provides enough liquidity for the worst supported cross-subnet batch. The earlier parallel test runs hit local replica HTTP timeouts under memory pressure. The completed 34-node evidence was gathered with one replica at a time.

All 23 Reviewer unit tests passed. Deadline fencing, pilot allowance exhaustion, UTC rollover, upgrade of an accepted catalogue and low-liquid-balance wait and recovery passed in the disposable regressions. The extended workload and final qualification results will be added to this packet. [Unit results](evidence/unit-tests.log) · [Hosted runtime revision](https://github.com/aodl/IC_Widgets/actions/runs/48837711100)

## Exact packages

Runtime source `21748333c51e27a2e704a2e2d9dea40493cccc8b` and tree `f7443593fc6e217900b71ba0f5e843e8bfd9f0e6`.

| Package | Bytes | SHA-256 |
| --- | ---: | --- |
| [Candidate gzip](candidate/reviewer.wasm.gz) | 1,420,629 | `b653d8e9dd43737128547c9931c4c7a0b5cf49d35ecc848a1d8f369dd11be0a9` |
| [Candidate raw](candidate/reviewer.wasm) | 7,822,869 | `a16e16605071ea8de739849fc7b60bcfdecc5adf12bc318ec564f085ef81d538` |
| [Installed predecessor and rollback gzip](predecessor/reviewer.wasm.gz) | 1,420,549 | `abee98d1edbc69c3e0d4ae6956a96d38346c9dc7318464a8561a6e0af04a7054` |
| [Installed predecessor and rollback raw](predecessor/reviewer.wasm) | 7,822,619 | `9f916eb68f2297dc9f7841abd228d927889014a76b063a2465a9088418b8ad9e` |

[Source and package manifest](manifest.json) · [SHA-256 ledger](SHA256SUMS) · [Identical extracted Candid interface for both packages](reviewer.did)

## Production resources and sequence

The production observation completed at 18:16 UTC. Reviewer was running the exact predecessor on its 34-node subnet with **2,355,254,745,388 liquid cycles**, zero reserved cycles and **184,614,912 bytes** of stable allocation. The certified catalogue remained paused and the legacy collector remained disabled. [Production gates](evidence/fresh-production-gate.json) · [Certified catalogue](evidence/production-catalogue.json) · [Collector state](evidence/production-collector.json)

| Gate | Cycles |
| --- | ---: |
| Full candidate installation prepayment | 784,628,461,539 |
| Full exact-predecessor rollback prepayment | 784,628,461,539 |
| Buffered installation minimum | 2,412,651,330,107 |
| Installation shortfall at the sampled balance | 57,396,584,719 |
| Protected operating and rollback reserve after installation | 1,628,022,868,568 |
| Full foreground-safe post-install pilot gate | 3,154,319,264,658 |

The buffered gates retain freezing reserves, 14 additional idle days, seven practical buffer days, the 50-billion operating floor and conservative growth allowances. Round the installation-only planning amount to **65 billion additional cycles** at this sample, subject to a fresh gate. Recalculate the subsequent pilot deposit from the actual settled post-install liquid balance.

The pilot gate adds 500 billion accounted cycles, 1,296,396,090 projected two-hour idle cycles, a 100-billion foreground contingency and a separate 925-billion temporary foreground prepayment provision. The latter rounds up the cross-subnet bound for eight calls on the 34-node tariff. The estimate uses half the exact two-call production quote as a conservative bound on the fixed fee and adds the charge for a full 2 MiB request on each call. The observed foreground debit and this prepayment provision measure different things. Using the current liquid balance without a deposit, the full pilot gap ranges from **799,064,519,270** cycles with zero installation debit to **1,583,692,980,809** cycles after a full candidate prepayment debit. These figures describe the financing interval across both stages. The actual additional pilot funding depends on settlement and any installation deposit. [Reserve ledger](evidence/reserve-calculation.json) · [Calculation](calculate-reserves.py) · [ICP tariffs](https://docs.internetcomputer.org/references/cycle-costs/)

Before separately authorised installation, refresh certified identity, placement, collector and scheduler state, and authenticated balances and management settings. Meet the complete installation gate before stopping Reviewer. Pause and drain, stop Reviewer, upgrade with the exact candidate gzip and restart. Verify the certified module, authenticated settings, stable state, paused catalogue, disabled legacy collector, prior retained evidence and existing Inspector and Standalone reads. Confirm settled liquid resources and rollback reserves before requesting separate pilot activation.

If a check fails, establish the actual installed state and stop the sequence. Drain and stop Reviewer before restoring the exact installed predecessor gzip. Restart and verify certification, retained evidence, settings and reserves. No other components take part in the upgrade or rollback.

Before separately authorised activation, remeasure settled Reviewer and apply the complete foreground-safe gate. Retain the 500-billion allowance, 100-billion foreground contingency and projected idle. Watch prepayment, settlement, useful certified results and foreground admission separately. Pause for a hard budget limit, repeated acquisition failure, exhausted resources, invalid certification or evidence identity, unsafe contention, or the window deadline. No production installation, activation, transfer or closeout was performed for this candidate.
