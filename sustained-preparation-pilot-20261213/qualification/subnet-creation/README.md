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
