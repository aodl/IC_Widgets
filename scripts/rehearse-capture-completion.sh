#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
output=${1:?Usage: rehearse-capture-completion.sh <evidence directory> [port]}
mkdir -p "$output" .local
output=$(cd "$output" && pwd)
project=$(mktemp -d "$root/.local/capture-completion-gateway.XXXXXXXX")
port=${2:-4991}
export DFX_IDENTITY=codex_local DFX_NETWORK=local CARGO_INCREMENTAL=0
cargo build --offline --locked --release --target wasm32-unknown-unknown \
  -p nexus-reviewer --features nexus-reviewer/local-fixtures -p nexus-source-fixture
target="$root/${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release"
cp "$target/nexus_reviewer.wasm" "$project/reviewer.wasm"
cp "$target/nexus_source_fixture.wasm" "$project/fixture.wasm"
candid-extractor "$project/fixture.wasm" > "$project/fixture.did"
cp canisters/reviewer/reviewer.did "$project/reviewer.did"
jq -n --arg port "$port" '{version:1,networks:{local:{bind:("127.0.0.1:"+$port),type:"ephemeral"}},canisters:
  (["fixture","reviewer"]|map({key:.,value:{type:"custom",candid:(. + ".did"),wasm:(. + ".wasm")}})|from_entries)}' > "$project/dfx.json"
local_dfx() { (cd "$project" && dfx "$@" --network local); }
trap '(cd "$project" && dfx stop)' EXIT
(cd "$project" && dfx start --background --artificial-delay 0)
local_dfx canister create --all --no-wallet
local_dfx canister install --wasm fixture.wasm fixture
local_dfx canister call fixture prepare_capture_batch '()'
fixture=$(local_dfx canister id fixture)
local_dfx canister install --wasm reviewer.wasm reviewer --argument "(opt record { governance = principal \"$fixture\"; registry = principal \"$fixture\" })"
node web/browser-capture-completion.mjs "$project" "$output" "$port"
