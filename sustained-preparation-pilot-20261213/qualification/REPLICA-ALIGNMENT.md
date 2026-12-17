# Replica qualification of accounting alignment

The rehearsal installs the exact Package A Reviewer gzip `e89b1ac7659e4e17962de894da5dfe8476bd3256b953040a9976cb19011db06a` on a 34-node disposable subnet. It uses the retained mixed-proposal Governance and Registry fixture with source delays and the original finite budget. The test runner verifies both binaries before installing them in the disposable replica. [Package A release identity](https://github.com/aodl/IC_Widgets/tree/d3b2b5bad81a210eb7f2f2febd3d03ab0f0ff04f/docs/composability/package-b-release/rollback) · [Original delayed and liquidity rehearsal](../../timer-liquidity-pilot-20261213/qualification/REPLAY.md)

Read-only production observations on 17 December 2026 confirmed `Paused` from the IC-certified catalogue at 14:24:43 UTC and the same installed module hash from certified canister state at 14:25:15 UTC. These establish the production boundary for the disposable experiment. They do not supply a fresh management balance or activation gate.

The qualification keeps the production monitor's pairing, hard reserve and working-capital decisions. The local bridge reads a real disposable management status between catalogue reads and permits replica execution between those reads. It adapts the result to the monitor's observation fields with the replica clock. The production gateway latency and detached process survival are separate concerns. The network adapter checks the result certificates through a disposable gateway, and the [process qualification](ACCOUNTING-TURNOVER.md) exercises the independent watchdog and pause path under deliberate observation faults.

## Acquisition and delivery

Discovery found 14 proposals and admitted the two eligible Membership cases in 24.25 replica seconds. The thirteen-node result became available at 111.75 seconds and the seven-node result at 176.75 seconds, both at Registry pin 70. Both retained their source replies. Separate certified reads returned identical result bytes and left the Governance and Registry acquisition counters unchanged. The early candidate assessments covered one of 126 listed subnet memberships. Complete incoming-assignment verification is outside this scoped workload.

At the first settled accounting sample after both results, the scheduler recorded 4,298,852,509 accounted cycles. The fixture balance decrease at that stage was 3,611,325,104 cycles. The measured source-batch prepayment peaked at 220,228,576,612 cycles, a separate temporary commitment. These are fixture observations with controlled source delays. They cannot predict actual production latency or long-run expenditure.

## Alignment and maintenance

Four management brackets straddled actual job settlement. The monitor discarded all four unmatched pairs and continued after the bounded retry. The scheduler yielded to the foreground review, which finished in 12.75 replica seconds with three calls and a peak temporary source prepayment of 110,114,084,306 cycles. A further discovery scan with smaller pages still covered the same proposal mix. After the fixture head advanced to Registry 71, the first maintenance scan retained both certified result identities at Registry 70.

The PocketIC transport closed the connection to `/update/tick` at about 180 wall-clock seconds, after the first post-advance maintenance scan. The run did not reach the second post-advance scan or the same-window expiry proof. The preceding two attempts exposed test-harness issues, specifically an old 30-second settlement assertion and a query call to an update-only method in the delayed source fixture. Both were corrected in the published harness. These failures leave an uninterrupted integrated end-of-window run outstanding. [Pipeline milestones and terminal error](replica-evidence/pipeline.log) · [Rejected accounting pairs](replica-evidence/alignment-rejections.jsonl)

Two separate focused tests passed with the same frozen Reviewer on a disposable application subnet. Successive confirmed closures recycled three four-entry cohorts and preserved four earlier results. Allocated stable memory stayed at 16,842,752 bytes through the replacements. The deadline test left a discovery outstanding, observed the inactive catalogue at expiry and confirmed no further jobs or source calls. These tests isolate the runtime lifecycle protections. The live paired supervisor and signed same-window pause still need a complete integrated run. [Focused lifecycle test output](replica-evidence/lifecycle.log)

## Reproduce

Use an IC Widgets scratch checkout at `dd883a459168d36064259c981074de09a0f5014d` with its installed web dependencies, and the archived delayed fixture and compiled PocketIC binary from the readiness qualification. The runner derives the earlier workload using its original generator, adds the local observation adapter to a temporary test include, and restores the scratch checkout afterwards. It writes the build, run and rejected-pair logs to the printed disposable directory.

```sh
export POCKET_IC_BIN=/path/to/existing/pocket-ic
export CARGO_TARGET_DIR=/path/to/existing/qualification-target
bash sustained-preparation-pilot-20261213/qualification/run-replica-rehearsal.sh \
  /path/to/scratch-checkout /path/to/package-a-reviewer-gzip-directory \
  /path/to/slow-source-fixture-verified.wasm
```
