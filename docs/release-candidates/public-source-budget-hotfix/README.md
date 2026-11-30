# Public source-read hotfix

This reviewer-only candidate removes the shared cumulative allowance of 768 physical source calls. Physical call, cache receipt, byte and cycle accounting retain their existing behavior. The per-dispatch reservation and 50-billion-cycle floor, single-flight guard, eight-call batches, 120-second deadline, 384-receipt and byte limits, exact Registry pinning, caller contexts and final Governance verification remain in force. The Candid interface is byte-identical and retains PublicBudget for installed clients.

Build the pinned runtime in the [exact manifest](manifest.json) using locked dependencies, `CARGO_INCREMENTAL=0`, and the repository's `scripts/release-rustc.sh` wrapper with `NEXUS_RELEASE_SOURCE` set to the checkout path. Use `cargo build --offline --locked --release --target wasm32-unknown-unknown -p nexus-reviewer` without fixture features and compress with `gzip -n`.

The previous exact compressed reviewer is in the [batch-throughput candidate](../reviewer-batch-throughput/reviewer.wasm.gz). This upgrade changes heap-only admission and has no stable-state format changes. The release gate verifies a representative exact-package disposable batch, nonempty-state rollback and fresh production preflight before the authorized installation.
