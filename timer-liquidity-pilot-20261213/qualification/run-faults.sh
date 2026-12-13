#!/usr/bin/env bash
set -euo pipefail
export DFX_IDENTITY=codex_local POCKET_IC_BIN="$PWD/.local/prepared-production-admission/bin/pocket-ic"
export PREPARED_RELEASE_DIR="$PWD/../IC_Widgets_Pilot_Production_Evidence/prepared-production-readiness-20261212/candidate"
export PREPARED_SLOW_SOURCE_WASM="$PWD/.local/prepared-readiness/slow-source-fixture-verified.wasm"
export CARGO_TARGET_DIR="$PWD/../IC_Widgets_Operations_Followup/.local/package-target"
export CARGO_INCREMENTAL=0 TMPDIR="$PWD/.local/pilot-fifth" RAYON_NUM_THREADS=2 TOKIO_WORKER_THREADS=2 MALLOC_ARENA_MAX=2
flock --close "$PWD/.local/prepared-eligible/replica.lock" cargo test --offline --locked -p nexus-reviewer --features prepared-spike --test prepared_spike fifth_attended_faults_pause_exact_reviewer -- --ignored --nocapture --test-threads=1
