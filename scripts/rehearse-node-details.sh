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
standalone=${NODE_DETAILS_STANDALONE_WASM:-}
jq -n --arg port "$port" --arg standalone "$standalone" '{version:1,networks:{local:{bind:("127.0.0.1:"+$port),type:"ephemeral"}},canisters:
  (((["nx_node","nx_subnet","nx_host","fixture","reviewer"] + (if $standalone == "" then [] else ["standalone"] end))|map({key:.,value:{type:"custom",candid:"frontend.did",wasm:(. + ".wasm")}})|from_entries)
    | .fixture.candid="fixture.did" | .reviewer.candid="reviewer.did")}' > "$project/dfx.json"
(cd "$project" && dfx start --background --artificial-delay 0)
local_dfx canister create --all --no-wallet
if test -n "$standalone"; then
    cp "$standalone" "$project/standalone.wasm.gz"
    local_dfx canister install standalone --wasm standalone.wasm.gz --argument '()'
fi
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
node scripts/compose-node-catalogue.mjs - "$(origin nx_node)" "$(origin nx_subnet)" "$subnet" > "$project/connected-catalogue.json"
jq '.dashboard.views += [(.dashboard.views[0] | .id="direct-subnet" | .title="Direct subnet" |
    del(.inputs[0].value))]' "$project/connected-catalogue.json" > "$project/catalogue.json"
(cd "$host" && NEXUS_HOST_CATALOGUE="$project/catalogue.json" cargo build --offline --locked --release --target wasm32-unknown-unknown)
cp "$wasms/network_nexus_frontend.wasm" "$project/nx_host.wasm"
local_dfx canister install nx_host --wasm nx_host.wasm --argument '()'
mkdir -p "$out/packages"
for widget in nx_node nx_subnet nx_host; do
    cp "$project/$widget.wasm" "$out/packages/$widget.wasm"
    gzip -n -9 -c "$project/$widget.wasm" > "$out/packages/$widget.wasm.gz"
done
cp "$project/catalogue.json" "$out/catalogue.json"
node web/browser-node-details.mjs "$project" "$out"
if test -n "$standalone"; then
    node --input-type=module - "$project" > "$out/standalone-certified.json" <<'JS'
import { testCatalogue } from './web/test-cases/catalogue.mjs';
import { verifyEmbeddedGateway } from './web/verify-embedded-frontend.mjs';
const catalogue = await testCatalogue();
const retained = catalogue.cases.find(row => row.id === 'nns-144954-recorded-open');
const report = await verifyEmbeddedGateway(process.argv[2], 'standalone', {
  cases: [retained], assets: { [retained.asset]: catalogue.assets[retained.asset] },
});
console.log(JSON.stringify(report, null, 2));
JS
fi
if test -n "${NODE_DETAILS_PRODUCTION_FRONTENDS:-}"; then
    for view in node subnet; do
        local_dfx canister install "nx_$view" --mode reinstall --yes \
            --wasm "$NODE_DETAILS_PRODUCTION_FRONTENDS/$view.wasm.gz" --argument '()'
    done
    node --input-type=module - "$project" > "$out/production-widget-certification.json" <<'JS'
import { localCanisters, verifyEmbeddedGateway, verifyWidgetRoute } from './web/verify-embedded-frontend.mjs';
const results = [];
for (const name of ['nx_node', 'nx_subnet']) {
  const canisters = await localCanisters(process.argv[2], name);
  results.push({
    http: await verifyEmbeddedGateway(process.argv[2], name),
    route: await verifyWidgetRoute(canisters, 'https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net', '/embed'),
  });
}
console.log(JSON.stringify(results, null, 2));
JS
fi
