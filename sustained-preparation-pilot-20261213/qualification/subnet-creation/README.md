# Sustained rehearsal on the installed subnet creation Reviewer

This run used the exact installed Reviewer gzip `085e2840f89413248a95b982c71ce06b3319e86048d89248ee433beedf5ce7ff`. It reused the pinned delayed mixed-proposal sources and test driver from the previous 34-node PocketIC rehearsal. No Wasm rebuild or mainnet acquisition was necessary. [Production identity and frozen manifest](https://github.com/aodl/IC_Widgets/tree/25e3c9cb434476697e530c94bd62c139a57c0ed2/docs/composability/subnet-creation-outcome/release/production) · [Previous rehearsal](../combined-subnet/README.md)

| Measurement | Disposable observation |
| --- | --- |
| Initial discovery | 14 proposals, two supported and admitted, 24.25 seconds of replica time |
| Certified publication | Seven-node result after 176.75 seconds and 13-node result after 111.75 seconds of result preparation, both at Registry 70 |
| Acquisition and reuse | 35 and 45 retained receipts respectively. Repeated independent reads left source counters unchanged. |
| Maintenance | Two subsequent source scans observed Registry 71 and kept both accepted result pins at 70. |
| Foreground | Three source calls completed in 12.75 seconds of replica time. The scheduler yielded to interactive review. |
| Peak source prepayment | 220,228,576,612 cycles. The deepest aggregate decline from the opening liquid sample was 337,419,033,139 cycles and includes timer calls and already settled expenditure. |
| Supervisor | Four unmatched observations were rejected and retried. The independent supervisor path permitted preparation through those transitions. |
| Settlement | 7,870,008,500-cycle liquid decrease over the full disposable scenario, including foreground. Final accounted usage of 257,705,940,176 cycles included a fenced 250-billion-cycle reservation on simulated expiry. Management reserved cycles settled to zero. |
| Stop | Signed same-window pause verified offline at the simulated on-chain deadline. |

These figures use replica time and controlled delays. The test advanced the clock for maintenance and expiry. The liquid decrease therefore describes this scenario and cannot establish the cost of an elapsed two-hour mainnet run. The test exercised Membership. Subnet creation is live for foreground inspection and is outside the installed scheduled dispatcher. [Runtime transcript](run.log) · [Alignment observations](alignment-rejections.jsonl) · [Certificate](replica-pause-proof.json) · [Offline verification](verified.log)

The real production schedule observed no undecided proposal at 00:17 UTC. The settled 00:21 UTC gate held 3,037,391,613,990 liquid cycles against 3,385,295,682,321 required for the full protected pilot envelope, a gap of 347,904,068,331 cycles. Preparation stayed paused. No top-up was made for this evaluation. Recalculate the exact liquid, gate, conversion rate and allowance when a supported workload appears. [Production opportunity](opportunity.json) · [Read-only gate](read-only-opening-gate.json)

## Activation gate for this release

The main pilot calculator now accepts the frozen creation pair's manifest and exact Reviewer rollback, using the incumbent settlement record to carry forward the approved placement and growth envelope. It uses the greater of measured raw Wasm growth priced at the applicable subnet tariff and the release's recorded allowance. The existing combined release input still works.

```sh
python3 operations/gate.py SAMPLE FROZEN_PAIR EXACT_ROLLBACK REVIEWED_SETTINGS \
  --predecessor-resources COMBINED_RELEASE_RESOURCES
```

On the authenticated and certified 00:29 UTC sample, the calculator returned the same reserve figures as the installation gate and produced the input format used by the attended supervisor. Stable allocation was 184,614,912 bytes, management reserved cycles were zero and the read-only gate was 347,986,830,079 cycles short. The protected reserve remained covered. Thirteen focused gate, accounting and window tests passed. [Attended standby gate](attended-standby-gate.json)

## Attended opportunity and evidence checks

The detached operator now requires the resource gate and a native Governance opportunity from the preceding 15 minutes. It checks both before launch and checks the opportunity again after the last management observation. A dry run used the real 00:41 UTC no-candidate report and a controlled passing resource gate. It stopped at the opportunity check with no activation intent, watchdog process or production call.

A previously retained catalogue row can count once Reviewer has observed that the proposal is accepting votes during this window. The result assessment records whether its evidence was prepared during the window. Controlled foreground work requires two matching independent reads of the current proposal, revision and pin. The focused tests exercised an authentic historical catalogue and distinguished its stale and newly observed rows. A controlled positive launch verified one dispatch with the existing duration and allowance and persisted the opening opportunity. All 18 focused tests and eight detached process faults passed. The process faults use a controlled transport. [Fault results](opportunity-process-faults.jsonl)

The read-only top-up planner reuses the same opportunity gate and checks the verified CMC rate, ledger fee and remaining phase allowance against the wallet balance. Using the recorded 00:29 reserve sample, a controlled eligible proposal and the earlier certified rate as a fixture, it calculated a 0.31676834 ICP minimum and a 0.33094239 ICP debit with one additional projected idle day, both including the fee. A phase allowance one e8s below the minimum produced no transfer amount. This fixture is not a current quote. No wallet or production mutation was made. There are 22 passing focused tests with the funding cases included.

## Scheduled opportunity preflight

The development monitor can now hand a fresh candidate cohort to a read-only reserve sample during the same scheduled run. Idle, stale, expired and incomplete observations skip the sampler. Repeated observations of the same completed cohort produce no more samples. A failed sample retains the opening observation and the failure, with one retry on a later scan. The sample records the shortfall without quoting, spending or activating.

A controlled opportunity exercised the complete native resource sampling path on 18 December. The exact installed Reviewer had 3,036,907,077,785 liquid cycles and a full pilot requirement of 3,385,295,682,321 cycles. The sampled shortfall was 348,388,604,536 cycles. The workload input was constructed for this exercise. It did not come from Governance. Repeating it with the sampler unavailable exited quietly. All 29 focused tests passed. [Controlled input](conditional-preflight-opportunity.json) · [Authenticated reserve assessment](conditional-preflight-gate.json)
