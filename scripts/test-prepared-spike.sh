#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DFX_IDENTITY=codex_local
: "${POCKET_IC_BIN:?Set POCKET_IC_BIN to a PocketIC 14.0.0 server binary}"
test "$("$POCKET_IC_BIN" --version)" = 'pocket-ic-server 14.0.0'
target="${CARGO_TARGET_DIR:-$PWD/target}"
export PREPARED_SPIKE_WASM_DIR="$target/wasm32-unknown-unknown/release"
cargo build --locked --release --target wasm32-unknown-unknown \
    -p nexus-reviewer --features prepared-spike -p nexus-source-fixture
cargo test --locked -p nexus-reviewer --features prepared-spike --test prepared_spike -- --ignored --nocapture --skip prepared_release_packages --skip prepared_pilot
node web/verify-prepared-spike.mjs --historical
