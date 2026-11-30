#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
host=$(cd "${1:?Usage: rehearse-boundary-view.sh <Network Nexus checkout> <evidence directory> [port]}" && pwd)
mkdir -p "${2:?Supply an evidence directory}"
output=$(cd "$2" && pwd)
port=${3:-4995}
[[ "$port" =~ ^[0-9]{4,5}$ ]] && (( 10#$port >= 1024 && 10#$port <= 65535 ))
export DFX_IDENTITY=codex_local DFX_NETWORK=local CARGO_INCREMENTAL=0
project=$(mktemp -d "$root/.local/boundary-gateway.XXXXXXXX")
echo "Local project: $project"
jq -n --arg port "$port" '{version:1,networks:{local:{bind:("127.0.0.1:"+$port),type:"ephemeral"}},canisters:
  (["fixture","reviewer","nx_host","nx_activity","nx_inspector","nx_map"]|map({key:.,value:{type:"custom",
  candid:(if .=="fixture" or .=="reviewer" then .+".did" else "frontend.did" end),wasm:(.+".wasm.gz")}})|from_entries)}' > "$project/dfx.json"
target="$root/target/wasm32-unknown-unknown/release"
cargo build --offline --locked --release --target wasm32-unknown-unknown \
  -p nexus-reviewer -p nexus-source-fixture --features nexus-reviewer/local-fixtures,nexus-source-fixture/boundary-fixture
gzip -n -c "$target/nexus_reviewer.wasm" > "$project/reviewer.wasm.gz"
gzip -n -c "$target/nexus_source_fixture.wasm" > "$project/fixture.wasm.gz"
candid-extractor "$target/nexus_source_fixture.wasm" > "$project/fixture.did"
cp canisters/reviewer/reviewer.did "$project/reviewer.did"
cp canisters/frontend/frontend.did "$project/frontend.did"
local_dfx() { (cd "$project" && dfx "$@" --network local); }
trap '(cd "$project" && dfx stop)' EXIT
(cd "$project" && dfx start --background --artificial-delay 0)
local_dfx canister create --all --no-wallet
local_dfx canister install --wasm fixture.wasm.gz fixture
local_dfx canister call --candid fixture.did fixture load_boundary_fixture '(0:nat8)'
fixture=$(local_dfx canister id fixture)
local_dfx canister install --wasm reviewer.wasm.gz reviewer --argument "(opt record { governance = principal \"$fixture\"; registry = principal \"$fixture\" })"
origin() { printf 'http://%s.localhost:%s' "$(local_dfx canister id "$1")" "$port"; }
host_origin=$(origin nx_host)
jq --arg activity "$(origin nx_activity)" --arg inspector "$(origin nx_inspector)" --arg map "$(origin nx_map)" '
 .widgets |= map(select(.definition|startswith("boundary-"))
  | .origin=(if .definition=="boundary-activity" then $activity elif .definition=="boundary-inspector" then $inspector else $map end)) |
 .dashboard.views |= map(select(.id=="boundary-review"))' "$host/docs/examples/nns-review.json" > "$project/catalogue.json"
export CANISTER_ID_REVIEWER=$(local_dfx canister id reviewer) IC_WIDGET_HOST_ORIGIN=$host_origin
for profile in activity inspector map; do
  IC_WIDGET_EMBED_VIEW=$profile ./scripts/build-frontend-wasm.sh
  cp "$target/nexus_frontend.wasm.gz" "$project/nx_$profile.wasm.gz"
  local_dfx canister install --wasm "nx_$profile.wasm.gz" --argument '()' "nx_$profile"
done
(cd "$host" && CARGO_TARGET_DIR="$root/target" NEXUS_HOST_CATALOGUE="$project/catalogue.json" \
  cargo build --offline --locked --release --target wasm32-unknown-unknown)
gzip -n -c "$target/network_nexus_frontend.wasm" > "$project/nx_host.wasm.gz"
local_dfx canister install --wasm nx_host.wasm.gz --argument '()' nx_host
node web/browser-boundary-review.mjs "$project" "$output"
