# Sustained preparation rehearsal on frozen Package B

The existing 34-node disposable rehearsal passed with Reviewer gzip `25ba16e5e5d23ae3c2abaa4b9e0dc7420b213ffb2f5ffaba2309905b9a550979` from the frozen Package B release. The test reused the compiled [Package A rehearsal driver](REPLICA-ALIGNMENT.md), the same delayed canonical-source fixture and the same reserve and pairing code. The launcher verified the Reviewer and fixture digests. The only changed input was the Reviewer Wasm. Production remains on Package A with preparation paused. [Exact Package B package](https://github.com/aodl/IC_Widgets/tree/d3b2b5bad81a210eb7f2f2febd3d03ab0f0ff04f/docs/composability/package-b-release/candidate)

## Results

- The disposable run found 14 proposals and admitted two supported Membership cases in 24.25 replica seconds. The 13-node result published at 111.75 seconds and the seven-node result at 176.75 seconds, both at Registry 70. Independent certified reads returned identical result bytes and left the source counters unchanged. Assignment coverage stayed scoped to one of 126 listed subnets.
- Four management brackets straddled actual job settlements. The monitor rejected those pairs and recovered within its existing retry bound. A foreground review finished in 12.75 replica seconds with three calls. Two maintenance scans at Registry 71 kept the accepted revisions pinned to Registry 70. Confirmed voting closure retired one result and kept its sibling.
- At the deadline, Reviewer fenced the outstanding job and reported a signed pause for the expected window. The proof verified after the replica shut down. Changing the expected deadline or the catalogue bytes caused verification to fail. [Pipeline transcript](replica-evidence/package-b-pipeline.log) · [Rejected management brackets](replica-evidence/package-b-alignment-rejections.jsonl) · [Saved pause proof](replica-evidence/package-b-verified-pause.json) · [Proof checks](replica-evidence/package-b-proof-verification.log)

| Resource observation | Cycles |
| --- | ---: |
| Opening liquid | 3,391,678,188,933 |
| Lowest observed liquid | 3,054,258,138,275 |
| Source-batch temporary peak | 220,228,576,612 |
| Settled liquid | 3,383,807,204,004 |
| Settled gross balance decrease | 7,870,984,929 |
| Accounted at expiry | 257,706,305,091 |
| Management reservations after settlement | 0 |

The expiry accounting includes a fenced 250-billion-cycle reservation. The settled balance reflects the release of temporary prepayments. This workload advances the replica clock and exercises two Membership proposals. It establishes the paired monitor and deadline behavior for Package B under those conditions. Mainnet source timing, load at eight entries and delivery across other proposal families still require separate evidence.

## Reproduce

Use the same scratch revision, Cargo cache and delayed fixture as the [Package A rehearsal](REPLICA-ALIGNMENT.md). Pass the directory containing the frozen Package B Reviewer and select the `package-b` mode. Both modes verify their own pinned hashes.

```sh
bash sustained-preparation-pilot-20261213/qualification/run-replica-rehearsal.sh \
  /path/to/package-a-scratch /path/to/package-b-candidate \
  /path/to/slow-source-fixture-verified.wasm package-b
```

Use the [next evaluation plan](../NEXT-EVALUATION.md) for the separate production gate. This rehearsal made no production modifications or funding transfers.
