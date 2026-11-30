#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
nexus=$(realpath "${1:?Pass a Network Nexus checkout with the publisher tooling}")
out=$(realpath "${2:?Pass an existing evidence directory}")
port=${ACTIVITY_PUBLICATION_PORT:-4973}
project=$(mktemp -d "$out/activity.XXXXXXXX")
export DFX_IDENTITY=codex_local
export CARGO_TARGET_DIR=$(realpath -m "${CARGO_TARGET_DIR:-target}")
export CARGO_BUILD_JOBS=${CARGO_BUILD_JOBS:-2} CARGO_INCREMENTAL=0
local_dfx() { (cd "$project" && dfx "$@" --network local); }
trap '(cd "$project" && dfx stop)' EXIT
jq -n --arg bind "127.0.0.1:$port" '{version:1,networks:{local:{type:"ephemeral",bind:$bind}},
  canisters:(["activity","reviewer","fixture"]|map({key:.,value:{type:"custom",wasm:(.+".wasm.gz"),candid:(.+".did")}})|from_entries)}' > "$project/dfx.json"
cargo build --locked --offline --release --target wasm32-unknown-unknown \
  -p nexus-reviewer -p nexus-source-fixture --features nexus-reviewer/local-fixtures
wasms="$CARGO_TARGET_DIR/wasm32-unknown-unknown/release"
gzip -n -c "$wasms/nexus_reviewer.wasm" > "$project/reviewer.wasm.gz"
gzip -n -c "$wasms/nexus_source_fixture.wasm" > "$project/fixture.wasm.gz"
cp canisters/frontend/frontend.did "$project/activity.did"
cp canisters/reviewer/reviewer.did "$project/reviewer.did"
candid-extractor "$wasms/nexus_source_fixture.wasm" > "$project/fixture.did"
(cd "$project" && dfx start --background --artificial-delay 0)
local_dfx canister create --all --no-wallet
activity=$(local_dfx canister id activity)
reviewer=$(local_dfx canister id reviewer)
fixture=$(local_dfx canister id fixture)
DFX_NETWORK=local CANISTER_ID_REVIEWER="$reviewer" IC_WIDGET_EMBED_VIEW=activity \
  IC_WIDGET_PUBLISHER_CANISTER_ID="$activity" IC_WIDGET_HOST_ORIGIN=https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net \
  "$root/scripts/build-frontend-wasm.sh"
cp "$wasms/nexus_frontend.wasm.gz" "$project/activity.wasm.gz"
local_dfx build --all
local_dfx canister install fixture
local_dfx canister call --candid fixture.did fixture load_composition_case '("nns-144954-recorded-open")'
local_dfx canister install reviewer --argument "(opt record { governance = principal \"$fixture\"; registry = principal \"$fixture\" })"
local_dfx canister install activity
node "$root/web/browser-test-activity-publication.mjs" "$activity" "$port" "$nexus" "$out"
