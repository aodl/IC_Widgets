#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
host=$(cd "${1:?Network Nexus checkout}" && pwd)
out=$(mkdir -p "${2:?Evidence directory}" && cd "$2" && pwd)
port=${3:-4972}
export DFX_IDENTITY=codex_local DFX_NETWORK=local CARGO_INCREMENTAL=0
export CARGO_TARGET_DIR=$(mkdir -p "${CARGO_TARGET_DIR:-target}" && cd "${CARGO_TARGET_DIR:-target}" && pwd)
wasms="$CARGO_TARGET_DIR/wasm32-unknown-unknown/release"
project=$(mktemp -d "$root/.local/node-gateway.XXXXXXXX")
export TMPDIR="$project"
trap '(cd "$project" && dfx stop)' EXIT
echo "Disposable project: $project"
local_dfx() { (cd "$project" && dfx "$@" --network local); }
if test -z "${NODE_DETAILS_REVIEWER_WASM:-}" || test -z "${NODE_DETAILS_SOURCE_FIXTURE:-}"; then
    cargo build --offline --locked --release --target wasm32-unknown-unknown \
        -p nexus-reviewer -p nexus-source-fixture --features nexus-reviewer/local-fixtures
fi
reviewer=${NODE_DETAILS_REVIEWER_WASM:-"$wasms/nexus_reviewer.wasm"}
fixture=${NODE_DETAILS_SOURCE_FIXTURE:-"$wasms/nexus_source_fixture.wasm"}
cp "$reviewer" "$project/reviewer.wasm"
cp "$fixture" "$project/fixture.wasm"
cp canisters/frontend/frontend.did "$project/frontend.did"
cp canisters/reviewer/reviewer.did "$project/reviewer.did"
candid-extractor "$fixture" > "$project/fixture.did"
jq -n --arg port "$port" '{version:1,networks:{local:{bind:("127.0.0.1:"+$port),type:"ephemeral"}},canisters:
  ((["nx_node","nx_subnet","nx_host","fixture","reviewer"]|map({key:.,value:{type:"custom",candid:"frontend.did",wasm:(. + ".wasm")}})|from_entries)
    | .fixture.candid="fixture.did" | .reviewer.candid="reviewer.did")}' > "$project/dfx.json"
(cd "$project" && dfx start --background --artificial-delay 0)
local_dfx canister create --all --no-wallet
fixture_id=$(local_dfx canister id fixture)
local_dfx canister install fixture --wasm fixture.wasm
local_dfx canister call fixture prepare_capture_batch '()'
local_dfx canister install reviewer --wasm reviewer.wasm --argument "(opt record { governance = principal \"$fixture_id\"; registry = principal \"$fixture_id\" })"
origin() { printf 'http://%s.localhost:%s' "$(local_dfx canister id "$1")" "$port"; }
export CANISTER_ID_REVIEWER=$(local_dfx canister id reviewer)
export IC_WIDGET_HOST_ORIGIN=$(origin nx_host)
for view in node subnet; do
    IC_WIDGET_EMBED_VIEW=$view ./scripts/build-frontend-wasm.sh
    cp "$wasms/nexus_frontend.wasm" "$project/nx_$view.wasm"
    local_dfx canister install "nx_$view" --wasm "nx_$view.wasm" --argument '()'
done
subnet=$(node --input-type=module -e '
    import {Principal} from "./web/node_modules/@icp-sdk/core/lib/esm/principal/index.js";
    const id=new Uint8Array(29).fill(22); id[0]=0; id[1]=0; id[28]=2;
    process.stdout.write(Principal.fromUint8Array(id).toText());
')
jq -n --arg node "$(origin nx_node)" --arg subnet "$(origin nx_subnet)" --arg principal "$subnet" '
  def port($id;$profile): {id:$id,profile:{id:("urn:ic-widgets:"+$profile),major:1}};
  def widget($id;$title;$origin;$inputs;$outputs): {definition:$id,title:$title,origin:$origin,path:"/embed",
      configuration:{version:1,value:{}},inputs:$inputs,outputs:$outputs};
  port("subnet";"subnet") as $scope | port("node";"node-evidence") as $evidence |
  [(widget("subnet";"Subnet Details";$subnet;[$scope];[
     port("scene";"map-scene"),port("filter";"node-filter"),$evidence])
     | .configuration.value.nodeDetails=1),
   widget("node";"Node Details";$node;[$evidence];[])] as $widgets |
  {widgets:$widgets,dashboard:{version:1,id:"node",title:"Node evidence",revision:0,views:[{
    id:"node",title:"Node evidence",layout:"two-column",inputs:[$scope+{value:$principal}],
    widgets:($widgets|map(del(.origin,.path)|. + {id:.definition})),
    bindings:[{from:{input:"subnet"},to:{widget:"subnet",port:"subnet"}},
      {from:{widget:"subnet",port:"node"},to:{widget:"node",port:"node"}}]}]}}
' > "$project/catalogue.json"
(cd "$host" && NEXUS_HOST_CATALOGUE="$project/catalogue.json" cargo build --offline --locked --release --target wasm32-unknown-unknown)
cp "$wasms/network_nexus_frontend.wasm" "$project/nx_host.wasm"
local_dfx canister install nx_host --wasm nx_host.wasm --argument '()'
node web/browser-node-details.mjs "$project" "$out"
