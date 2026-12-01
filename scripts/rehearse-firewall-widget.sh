#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
host=$(cd "${1:?Network Nexus checkout}" && pwd)
output=$(mkdir -p "${2:?Evidence directory}" && cd "$2" && pwd)
port=${3:-4963}
export DFX_IDENTITY=codex_local DFX_NETWORK=local CARGO_BUILD_JOBS=2 CARGO_INCREMENTAL=0
project=$(mktemp -d "${TMPDIR:-$HOME}/nx-fw.XXXXXXXX")
echo "Disposable project: $project"
export TMPDIR="$project"
trap '(cd "$project" && dfx stop)' EXIT
cp canisters/frontend/frontend.did "$project/frontend.did"
cp canisters/reviewer/reviewer.did "$project/reviewer.did"
jq -n --arg port "$port" '{version:1,networks:{local:{bind:("127.0.0.1:"+$port),type:"ephemeral"}},canisters:
  ((["nx_firewall","nx_host","fixture","reviewer"]|map({key:.,value:{type:"custom",candid:"frontend.did",wasm:(. + ".wasm.gz")}})|from_entries)
    | .fixture.candid="fixture.did" | .reviewer.candid="reviewer.did")}' > "$project/dfx.json"
cargo build --offline --locked --release --target wasm32-unknown-unknown -p nexus-reviewer -p nexus-source-fixture --features nexus-reviewer/local-fixtures
wasms="$root/target/wasm32-unknown-unknown/release"
gzip -n -c "$wasms/nexus_reviewer.wasm" > "$project/reviewer.wasm.gz"
gzip -n -c "$wasms/nexus_source_fixture.wasm" > "$project/fixture.wasm.gz"
candid-extractor "$wasms/nexus_source_fixture.wasm" > "$project/fixture.did"
local_dfx() { (cd "$project" && dfx "$@" --network local); }
(cd "$project" && dfx start --background --artificial-delay 0)
local_dfx canister create --all --no-wallet
fixture=$(local_dfx canister id fixture)
local_dfx canister install fixture --wasm fixture.wasm.gz
local_dfx canister install reviewer --wasm reviewer.wasm.gz --argument "(opt record { governance = principal \"$fixture\"; registry = principal \"$fixture\" })"
recorded=web/src/firewall-recorded-145100.json
candid_blob() { jq -r --arg key "$1" '.[$key] | gsub("(?<byte>..)"; "\\" + .byte)' "$recorded"; }
local_dfx canister call fixture prepare_firewall_record "(blob \"$(candid_blob record)\")"
local_dfx canister call fixture set_demo_proposal "(145100:nat64, blob \"$(candid_blob initial)\")"
origin() { printf 'http://%s.localhost:%s' "$(local_dfx canister id "$1")" "$port"; }
export CANISTER_ID_REVIEWER=$(local_dfx canister id reviewer)
IC_WIDGET_FIREWALL_HOST_ORIGIN=$(origin nx_host) ./scripts/build-frontend-wasm.sh
cp "$wasms/nexus_frontend.wasm.gz" "$project/nx_firewall.wasm.gz"
local_dfx canister install nx_firewall --wasm nx_firewall.wasm.gz --argument '()'
jq --arg origin "$(origin nx_firewall)" '
  {definition:"firewall",title:"Firewall Review",origin:$origin,path:"/firewall",
    configuration:{version:1,value:{}},downloads:true,
    inputs:[{id:"proposals",profile:{id:"urn:ic-widgets:proposal-ids",major:1}}],outputs:[]} as $widget
  | {widgets:[$widget],dashboard:{version:1,revision:0,id:"firewall",title:"Firewall Review",views:[{id:"firewall",title:"Firewall Review",
    layout:"stack",inputs:[],widgets:[$widget|del(.origin,.path,.downloads)|. + {id:"firewall"}],bindings:[]}]}}
  ' -n > "$project/catalogue.json"
(cd "$host" && CARGO_TARGET_DIR="$root/target" NEXUS_HOST_CATALOGUE="$project/catalogue.json"   cargo build --offline --locked --release --target wasm32-unknown-unknown)
gzip -n -c "$wasms/network_nexus_frontend.wasm" > "$project/nx_host.wasm.gz"
local_dfx canister install nx_host --wasm nx_host.wasm.gz --argument '()'
node web/browser-firewall-review.mjs "$project" "$output"
