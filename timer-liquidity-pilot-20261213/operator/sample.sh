#!/usr/bin/env bash
set -euo pipefail
root=$PWD/.local/pilot-production
sample="$root/$1"
mkdir "$sample"
date -u +%FT%TZ > "$sample/status-started.txt"
export DFX_IDENTITY=codex_local DFX_WARNING=-mainnet_plaintext_identity
node ../IC_Widgets_Operations_Followup/.local/pr33-production/placements.mjs "$PWD/web/node_modules/@icp-sdk/core/lib/esm" > "$sample/placement.json" 2> "$sample/placement.log" &
cert=$!
pids=()
for pair in reviewer:s34gv-3qaaa-aaaar-qcifa-cai inspector:mepoc-vyaaa-aaaas-am2cq-cai nexus:5i3qr-tyaaa-aaaar-qcjaq-cai; do
  role=${pair%%:*}
  id=${pair#*:}
  dfx canister call --network ic --candid ../ic/rs/types/management_canister_types/tests/ic.did aaaaa-aa canister_status "(record { canister_id = principal \"$id\" })" --output json > "$sample/$role.json" 2> "$sample/$role.log" &
  pids+=("$!")
done
wait "$cert"
node "$root/registry.mjs" "$sample" > "$sample/subnet-record-pins.log"
for file in "$sample"/*.subnet.pb; do
  protoc --experimental_allow_proto3_optional -I vendor/ic/rs/protobuf/def --decode=registry.subnet.v1.SubnetRecord registry/subnet/v1/subnet.proto < "$file" > "${file%.pb}.txt"
done
for pid in "${pids[@]}"; do wait "$pid"; done
date -u +%FT%TZ > "$sample/status-finished.txt"
python3 .local/pilot-fifth/gate.py "$sample" > "$sample/gate.json"
jq -r '.targets|to_entries[]|[.key,.value.isCandidate,.value.liquid,.value.required,.value.margin,.value.stableBytes]|@tsv' "$sample/gate.json"
