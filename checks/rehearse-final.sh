#!/usr/bin/env bash
set -euo pipefail
export DFX_IDENTITY=codex_local
root=$(cd ../../.. && pwd)
run=$(cd .. && pwd)
work=$run/work/exact-final
mkdir -p "$work"
web=$root/.local/split-review-workflow/web
fixture=$root/.local/subnet-split-boundary-release/packages
frontends=$root/.local/split-review-handoff-candidate/workflow
localdfx() { dfx "$@" --network local; }
state() {
    local phase=$1 method
    for method in collection_status discovery_status list_completed_reviews; do
        localdfx canister call exact_reviewer "$method" '()' --output raw > "$work/$phase-$method.hex"
        didc decode -d "$run/predecessor.did" -m "$method" "$(cat "$work/$phase-$method.hex")" > "$work/$phase-$method.candid"
    done
}
package() {
    local phase=$1 name=$2
    case "$phase:$name" in
        candidate:*) printf '%s/candidate-final/%s.wasm.gz\n' "$run" "$name" ;;
        *:reviewer) printf '%s/reviewer.wasm.gz\n' "$fixture" ;;
        *) printf '%s/%s.wasm.gz\n' "$frontends" "$name" ;;
    esac
}
verify() {
    local phase=$1 name=$2 target archive hash installed
    target=exact_$name
    archive=$(package "$phase" "$name")
    hash=$(sha256sum "$archive" | cut -d' ' -f1)
    localdfx canister info "$target" > "$work/$phase-$name.info"
    installed=$(sed -n 's/^Module hash: 0x//p' "$work/$phase-$name.info")
    [[ "$installed" == "$hash" ]]
    printf '%s %s %s %s %s\n' "$phase" "$name" "$(localdfx canister id "$target")" "$installed" "$(date -u +%FT%TZ)"
}
install() {
    local phase=$1 name=$2 archive
    archive=$(package "$phase" "$name")
    localdfx canister install "exact_$name" --mode upgrade --wasm "$archive" --argument '()'
    verify "$phase" "$name"
    if [[ "$name" != reviewer ]]; then
        node "$run/work/certify-current.mjs" "$web" "$name" "$(localdfx canister id "exact_$name")" "$phase" >> "$work/certificates.ndjson"
    fi
}
for name in reviewer inspector standalone; do verify predecessor "$name"; done
state predecessor
for name in reviewer inspector standalone; do install candidate "$name"; done
state candidate
for name in standalone inspector reviewer; do install rollback "$name"; done
state rollback
for method in collection_status discovery_status list_completed_reviews; do
    cmp "$work/predecessor-$method.candid" "$work/candidate-$method.candid"
    cmp "$work/predecessor-$method.candid" "$work/rollback-$method.candid"
done
for name in reviewer inspector standalone; do
    for phase in candidate rollback; do
      diff -u <(sed -n '/^Controllers:/p' "$work/predecessor-$name.info") <(sed -n '/^Controllers:/p' "$work/$phase-$name.info")
    done
done
printf '%s\n' 'All exact modules and certified frontend routes verified, then restored in reverse order. Warmed Reviewer state and controller sets matched throughout.'
