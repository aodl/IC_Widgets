# Public source-read hotfix

This reviewer-only candidate removes the shared cumulative allowance of 768 physical source calls. Physical call, cache receipt, byte and cycle accounting retain their existing behavior. The per-dispatch reservation and 50-billion-cycle floor, single-flight guard, eight-call batches, 120-second deadline, 384-receipt and byte limits, exact Registry pinning, caller contexts and final Governance verification remain in force. The Candid interface is byte-identical and retains PublicBudget for installed clients.

Build the pinned runtime in the [exact manifest](manifest.json) using locked dependencies, `CARGO_INCREMENTAL=0`, and the repository's `scripts/release-rustc.sh` wrapper with `NEXUS_RELEASE_SOURCE` set to the checkout path. Use `cargo build --offline --locked --release --target wasm32-unknown-unknown -p nexus-reviewer` without fixture features and compress with `gzip -n`.

The previous exact compressed reviewer is in the [batch-throughput candidate](../reviewer-batch-throughput/reviewer.wasm.gz). This upgrade changes heap-only admission and has no stable-state format changes. The release gate verifies a representative exact-package disposable batch, nonempty-state rollback and fresh production preflight before the authorized installation.

## Verified release gate

The hotfix package reproduced byte for byte from a separate archive of the runtime revision. Both Candid directions passed compatibility checks. The runtime source diff contains only six deletions from source-call budget declaration and admission.

The disposable test completed 23 distinct reviews in 70 ingress updates, including initial Activity and one supporting check per review. It made 1,007 physical calls and recorded 1,097 logical receipts. The preceding package completed 17 reviews before returning PublicBudget at its 768th physical call. Its completed comparisons were byte-identical to the corresponding hotfix comparisons. Every completed hotfix review independently checked its exact accepted calculation input digest, pinned Registry evidence and fresh final Governance result. This workload used advancing Registry pins with equivalent scoped evidence. [Batch measurements](evidence/batch.log)

The existing allowance still starts at 96 public ingress updates, with one replenishing every 30 seconds. A further Performance update for every proposal would put this example at 93 before any retries or additional callers. Report generation adds no reviewer ingress. The ordinary measured batch fits without a change to the ingress allowance.

The exact reviewer upgrade and rollback preserved nine retained fixture observations, a sampled raw Governance reply, 1,793 stable pages, settings and both controllers. The paused Registry checkpoint remained 4,270 with target 65,958 and the collector stayed disabled without an active lease. [Rehearsal](evidence/retained-state.log)

The read-only preflight matched all seven accepted packages, placements, controllers and settings. The reviewer had 37.21 modeled idle days above the freezing reserve, full installation and fallback prepayments, and the public liquid floor. The deployment account held 0.01122351 ICP. No funding is required for the authorized hotfix. [Preflight observations](evidence/preflight.json)
