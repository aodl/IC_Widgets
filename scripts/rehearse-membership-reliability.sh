#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
host=$(cd "${1:?Network Nexus checkout}" && pwd)
output=$(mkdir -p "${2:?Evidence directory}" && cd "$2" && pwd)
port=${3:-4962}
export DFX_IDENTITY=codex_local DFX_NETWORK=local
export CARGO_BUILD_JOBS=2 CARGO_INCREMENTAL=0
project=$(mktemp -d /home/codexdev/nx-rel.XXXXXXXX)
echo "Disposable project: $project"
export TMPDIR="$project"
trap '(cd "$project" && dfx stop)' EXIT
cp canisters/frontend/frontend.did "$project/frontend.did"
cp canisters/reviewer/reviewer.did "$project/reviewer.did"
jq -n --arg port "$port" '{version:1,networks:{local:{bind:("127.0.0.1:"+$port),type:"ephemeral"}},canisters:
  ((["nx_activity","nx_inspector","nx_host","fixture","reviewer"]|map({key:.,value:{type:"custom",candid:"frontend.did",wasm:(. + ".wasm.gz")}})|from_entries)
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
local_dfx canister call fixture prepare_membership_reliability_batch '(32:nat8)'
local_dfx canister install reviewer --wasm reviewer.wasm.gz --argument "(opt record { governance = principal \"$fixture\"; registry = principal \"$fixture\" })"
origin() { printf 'http://%s.localhost:%s' "$(local_dfx canister id "$1")" "$port"; }
export CANISTER_ID_REVIEWER=$(local_dfx canister id reviewer)
export IC_WIDGET_HOST_ORIGIN=$(origin nx_host)
for view in activity inspector; do
    IC_WIDGET_EMBED_VIEW=$view ./scripts/build-frontend-wasm.sh
    cp "$wasms/nexus_frontend.wasm.gz" "$project/nx_$view.wasm.gz"
    local_dfx canister install "nx_$view" --wasm "nx_$view.wasm.gz" --argument '()'
done
jq --arg activity "$(origin nx_activity)" --arg inspector "$(origin nx_inspector)" '
  .widgets |= map(select(.definition == "activity" or .definition == "inspector")
    | .origin = (if .definition == "activity" then $activity else $inspector end))
  | .dashboard.views = [{id:"capture",title:"Membership capture",layout:"sidebar",inputs:[],
    widgets:(.widgets|map(del(.origin,.path,.downloads)|. + {id:.definition})),
    bindings:[{from:{widget:"activity",port:"subject"},to:{widget:"inspector",port:"subject"}}]}]
  ' docs/composed-view/catalogue.example.json > "$project/catalogue.json"
(cd "$host" && CARGO_TARGET_DIR="$root/target" NEXUS_HOST_CATALOGUE="$project/catalogue.json"   cargo build --offline --locked --release --target wasm32-unknown-unknown)
gzip -n -c "$wasms/network_nexus_frontend.wasm" > "$project/nx_host.wasm.gz"
local_dfx canister install nx_host --wasm nx_host.wasm.gz --argument '()'
node web/browser-membership-reliability.mjs "$project" "$output"
