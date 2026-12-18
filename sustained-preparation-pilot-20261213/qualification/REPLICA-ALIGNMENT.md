# Replica qualification of accounting alignment

The rehearsal installs the exact Package A Reviewer gzip `e89b1ac7659e4e17962de894da5dfe8476bd3256b953040a9976cb19011db06a` on a 34-node disposable subnet. It uses the retained mixed-proposal Governance and Registry fixture with source delays and the original finite budget. The test runner verifies both binaries before installing them in the disposable replica. [Package A release identity](https://github.com/aodl/IC_Widgets/tree/d3b2b5bad81a210eb7f2f2febd3d03ab0f0ff04f/docs/composability/package-b-release/rollback) · [Original delayed and liquidity rehearsal](../../timer-liquidity-pilot-20261213/qualification/REPLAY.md)

Read-only production observations on 17 December 2026 confirmed `Paused` from the IC-certified catalogue at 14:24:43 UTC and the same installed module hash from certified canister state at 14:25:15 UTC. These establish the production boundary for the disposable experiment. They do not supply a fresh management balance or activation gate.

The qualification keeps the production monitor's pairing, hard reserve and working-capital decisions. The local bridge reads a real disposable management status between catalogue reads and permits replica execution between those reads. It adapts the result to the monitor's observation fields with the replica clock. The production gateway latency and detached process survival are separate concerns. The network adapter checks the result certificates through a disposable gateway, and the [process qualification](ACCOUNTING-TURNOVER.md) exercises the independent watchdog and pause path under deliberate observation faults.

## Acquisition and delivery

Discovery found 14 proposals and admitted the two eligible Membership cases in 24.25 replica seconds. The thirteen-node result became available at 111.75 seconds and the seven-node result at 176.75 seconds, both at Registry pin 70. Both retained their source replies. Separate certified reads returned identical result bytes and left the Governance and Registry acquisition counters unchanged. The early candidate assessments covered one of 126 listed subnet memberships. Complete incoming-assignment verification is outside this scoped workload.

At the first settled accounting sample after both results, the scheduler recorded 4,298,852,509 accounted cycles. The fixture balance decrease at that stage was 3,611,325,104 cycles. The measured source-batch prepayment peaked at 220,228,576,612 cycles, a separate temporary commitment. These are fixture observations with controlled source delays. They cannot predict actual production latency or long-run expenditure.

## Alignment and maintenance

Four management brackets straddled actual job settlement. The monitor discarded all four unmatched pairs and continued after the bounded retry. The scheduler yielded to the foreground review, which finished in 12.75 replica seconds with three calls and a peak temporary source prepayment of 110,114,084,306 cycles. A further discovery scan with smaller pages still covered the same proposal mix. After the fixture head advanced to Registry 71, the first maintenance scan retained both certified result identities at Registry 70.

An earlier PocketIC run disconnected after the first post-advance scan. The dedicated server completed both maintenance scans, confirmed voting closure for one result while retaining its sibling, and fenced outstanding work at expiry. Both maintenance scans preserved Registry pin 70. The exact cause of the earlier connection loss remains unknown. [Interrupted run](replica-evidence/pipeline.log) · [Completed run](replica-evidence/completed-pipeline.log) · [Accounting transitions from the completed run](replica-evidence/completed-alignment-rejections.jsonl)

Two separate focused tests passed with the same frozen Reviewer on a disposable application subnet. Successive confirmed closures recycled three four-entry cohorts and preserved four earlier results. Allocated stable memory stayed at 16,842,752 bytes through the replacements. The deadline test left a discovery outstanding, observed the inactive catalogue at expiry and confirmed no further jobs or source calls. [Focused lifecycle test output](replica-evidence/lifecycle.log)

## Signed pause and settlement

The integrated test passed. The archived certificate verifies that Reviewer paused at the same on-chain deadline. Rechecking the archive after the replica stopped accepted the original proof and rejected both altered catalogue bytes and a mismatched deadline. I edited the launcher during the test, which disrupted its trailing log write after the Rust test passed. The outer transcript and separately saved proof preserve the result. The launcher now parses its final test-and-exit group before running it. [Saved signed pause](replica-evidence/verified-pause.json)

| Rehearsal observation | Cycles |
| --- | ---: |
| Opening liquid | 3,391,678,188,933 |
| Lowest observed liquid | 3,054,258,636,750 |
| Settled liquid | 3,383,807,924,731 |
| Settled gross balance decrease | 7,870,264,202 |
| Window accounting at expiry | 257,706,042,925 |
| Management reservations after settlement | 0 |

The window accounting includes a conservative 250-billion-cycle reservation fenced at expiry. The liquid balance recovered after temporary prepayments settled. The rehearsal advances the replica clock across idle intervals. These observations establish deadline and accounting behavior under the fixture, with no estimate of continuous mainnet expenditure. The next live window still requires a fresh production gate, the exact then-installed Reviewer and separate activation authorisation.

## Reproduce

Use an IC Widgets scratch checkout at `dd883a459168d36064259c981074de09a0f5014d` with its installed web dependencies, and the archived delayed fixture and compiled PocketIC binary from the readiness qualification. The runner derives the earlier workload using its original generator, adds the local observation adapter to a temporary test include, and restores the scratch checkout afterwards. It owns a dedicated loopback PocketIC server and ends that server at cleanup. The server's 900-second wall-clock cap is independent of the Reviewer pilot limits. The build, run, server and rejected-pair logs go to the printed disposable directory.

```sh
export POCKET_IC_BIN=/path/to/existing/pocket-ic
export CARGO_TARGET_DIR=/path/to/existing/qualification-target
bash sustained-preparation-pilot-20261213/qualification/run-replica-rehearsal.sh \
  /path/to/scratch-checkout /path/to/package-a-reviewer-gzip-directory \
  /path/to/slow-source-fixture-verified.wasm
```

The final catalogue and certificate are written to `replica-pause-proof.json` before verification. From the scratch checkout's `web` directory, run the verifier with the saved proof after the replica stops.

```sh
node /path/to/qualification/verify-replica-pause.mjs /path/to/replica-pause-proof.json
```
