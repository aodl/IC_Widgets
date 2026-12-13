#!/usr/bin/env bash
set -euo pipefail
export DFX_IDENTITY=codex_local DFX_WARNING=-mainnet_plaintext_identity
root=.local/pilot-fifth
id=s34gv-3qaaa-aaaar-qcifa-cai
for wait_seconds in 0 30 35 40; do
  sleep "$wait_seconds"
  stamp=$(date -u +%s)
  node .local/pilot-third/observe.mjs https://icp-api.io "$id" > "$root/settle-catalogue-$stamp.json" &
  proof=$!
  dfx canister call --network ic --candid ../ic/rs/types/management_canister_types/tests/ic.did aaaaa-aa canister_status "(record { canister_id = principal \"$id\" })" --output json > "$root/settle-resource-$stamp.json"
  wait "$proof"
  jq -e '.scheduler.enabled == false and .trust == "IC root"' "$root/settle-catalogue-$stamp.json" >/dev/null
  jq -c --argjson t "$stamp" '{observedAt:$t,cycles, reserved_cycles, stableBytes:.memory_metrics.stable_memory_size}' "$root/settle-resource-$stamp.json"
done
stop=$(date -u -d "$(jq -r .checkedAt "$root/certified-pause.json")" +%s)
now=$(date -u +%s)
if (( now < stop + 145 )); then sleep "$((stop + 145 - now))"; fi
bash "$root/reviewer-proof.sh" final
bash "$root/sample.sh" fifth-final
jq -e '.targets.reviewer.isCandidate and .targets.reviewer.margin>=0' .local/pilot-production/fifth-final/gate.json >/dev/null
cmp <(jq -S '.Ok | del(.allocated_pages)' "$root/pre-pilot-collector.json") <(jq -S '.Ok | del(.allocated_pages)' "$root/final-collector.json")
