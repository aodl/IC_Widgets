#!/usr/bin/env bash
set -euo pipefail
phase="$1"
root=.local/pilot-fifth
r=s34gv-3qaaa-aaaar-qcifa-cai
export DFX_IDENTITY=codex_local DFX_WARNING=-mainnet_plaintext_identity
node .local/pilot-third/observe.mjs https://icp-api.io "$r" > "$root/$phase-catalogue.json" &
proof=$!
dfx canister call --network ic --candid canisters/reviewer/reviewer.did "$r" registry_status '()' --output json > "$root/$phase-registry.json" &
reg=$!
dfx canister call --network ic --candid canisters/reviewer/reviewer.did "$r" collection_status '()' --output json > "$root/$phase-collector.json"
wait "$proof" "$reg"
jq -e '.scheduler.enabled==false and .trust=="IC root"' "$root/$phase-catalogue.json" >/dev/null
jq -e '.Ok.enabled==false and (.Ok.in_flight|length)==0' "$root/$phase-collector.json" >/dev/null
jq -e 'has("Ok")' "$root/$phase-registry.json" >/dev/null
