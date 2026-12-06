#!/usr/bin/env bash
set -euo pipefail
root=$1
base=$2
project=$3
artifacts="$base/completion-certified-packages"
export DFX_IDENTITY=codex_local DFX_NETWORK=local
cd "$project"
trap 'dfx stop' EXIT
dfx start --background --artificial-delay 0
tool() { dfx canister "$@" --network local; }
phase() {
    local alias=$1 label=$2 wasm=$3 mode=$4 argument='()' expected actual
    if [[ "$alias" == reviewer && "$mode" == install ]]; then argument='(null)'; fi
    expected=$(sha256sum "$wasm" | cut -d' ' -f1)
    actual=$(tool status "$alias" | sed -n 's/^Module hash: 0x//p')
    if [[ "$actual" != "$expected" ]]; then
      if [[ "$mode" == install && -n "$actual" ]]; then mode=upgrade; argument='()'; fi
      tool install "$alias" --wasm "$wasm" --mode "$mode" --argument "$argument"
    fi
    actual=$(tool status "$alias" | sed -n 's/^Module hash: 0x//p')
    [[ "$expected" == "$actual" ]]
    printf '%s %s %s\n' "$label" "$alias" "$actual"
    if [[ "$alias" == reviewer ]]; then
      for method in registry_status collection_status; do
        tool call reviewer "$method" '()' --candid reviewer.did >"$method-$label.txt"
        if [[ "$method" == collection_status ]]; then
          grep allocated_pages "$method-$label.txt"
          sed '/allocated_pages/d' "$method-$label.txt" > "$method-$label-state.txt"
        else
          cp "$method-$label.txt" "$method-$label-state.txt"
        fi
        if [[ "$label" != predecessor ]]; then cmp "$method-predecessor-state.txt" "$method-$label-state.txt"; fi
      done
    else
      node "$base/probe-completion-certificates.mjs" "$root/web" "$project" "$alias" "$label"
    fi
}
for component in reviewer inspector standalone map nexus; do
  phase "$component" predecessor "$artifacts/predecessors/$component.wasm.gz" install
done
for component in reviewer inspector standalone map nexus; do
  phase "$component" candidate "$artifacts/$component.wasm.gz" upgrade
done
for component in nexus map standalone inspector reviewer; do
  phase "$component" restored "$artifacts/predecessors/$component.wasm.gz" upgrade
done
