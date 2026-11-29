#!/usr/bin/env bash
set -euo pipefail
source_dir=$1
out=$2
target_dir=$3
cd "$source_dir"
export CARGO_TARGET_DIR="$target_dir" CARGO_INCREMENTAL=0 CARGO_BUILD_JOBS=4
export DFX_NETWORK=ic CANISTER_ID_REVIEWER=s34gv-3qaaa-aaaar-qcifa-cai
unset NEXUS_REPLAY_MANIFEST NEXUS_REPLAY_OUTPUT
mkdir -p "$out"
export NEXUS_RELEASE_SOURCE="$source_dir" RUSTC_WRAPPER="$source_dir/scripts/release-rustc.sh"
cargo build --locked --offline --release --target wasm32-unknown-unknown -p nexus-reviewer
wasm="$target_dir/wasm32-unknown-unknown/release"
cp "$wasm/nexus_reviewer.wasm" "$out/reviewer.wasm"
gzip -n -c "$out/reviewer.wasm" > "$out/reviewer.wasm.gz"
candid-extractor "$out/reviewer.wasm" | sed 's/[[:blank:]]*$//' > "$out/reviewer.did"
diff -u canisters/reviewer/reviewer.did "$out/reviewer.did"
unset RUSTC_WRAPPER NEXUS_RELEASE_SOURCE
export IC_WIDGET_HOST_ORIGIN=https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net
for profile in activity inspector; do
    IC_WIDGET_EMBED_VIEW="$profile" ./scripts/build-frontend-wasm.sh
    cp "$wasm/nexus_frontend.wasm" "$out/nx_$profile.wasm"
    cp "$wasm/nexus_frontend.wasm.gz" "$out/nx_$profile.wasm.gz"
done
(cd "$out" && sha256sum *.wasm *.wasm.gz reviewer.did > SHA256SUMS)
