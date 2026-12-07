#!/usr/bin/env bash
set -euo pipefail
export DFX_IDENTITY=codex_local
root=$(cd ../../.. && pwd)
run=$(cd .. && pwd)
work=$run/completion/exact-rehearsal-warmed
mkdir -p "$work"
web=$root/.local/split-review-workflow/web
fixture=$root/.local/subnet-split-boundary-release/packages
frontends=$root/.local/split-review-handoff-candidate/workflow
localdfx() { dfx "$@" --network local; }
state() {
    local phase=$1 method
    for method in collection_status discovery_status list_completed_reviews registry_status; do
        localdfx canister call exact_reviewer "$method" '()' --output raw > "$work/$phase-$method.hex"
        didc decode -d "$run/predecessor.did" -m "$method" "$(cat "$work/$phase-$method.hex")" > "$work/$phase-$method.candid"
    done
    localdfx canister call exact_reviewer probe_status '(1:nat64)' > "$work/$phase-probe.candid"
    rg -q 'completed_at_nanos = opt' "$work/$phase-probe.candid"
    localdfx canister call exact_reviewer probe_reply '(1:nat64, 0:nat32, 0:nat32)' --output raw > "$work/$phase-probe-reply.hex"
    didc decode -d "$run/predecessor.did" -m probe_reply "$(cat "$work/$phase-probe-reply.hex")" > "$work/$phase-probe-reply.candid"
    rg -q '\bOk\b' "$work/$phase-probe.candid"
    rg -q 'Ok = record' "$work/$phase-probe-reply.candid"
}
package() {
    local phase=$1 name=$2
    case "$phase:$name" in
        candidate:*) printf '%s/completion/runtime/final/%s.wasm.gz\n' "$run" "$name" ;;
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
if localdfx canister call exact_reviewer validate_administration_observation '(blob "")' --query > "$work/predecessor-unavailable.txt" 2>&1; then
    echo 'Unexpected portable validation support in the exact predecessor' >&2
    exit 1
fi
rg -qi 'has no.*method|method.*not found|method.*does not exist' "$work/predecessor-unavailable.txt"
state predecessor
for name in reviewer inspector standalone; do install candidate "$name"; done
localdfx canister call exact_reviewer validate_administration_observation '(blob "")' --query > "$work/candidate-validation-present.candid"
rg -q 'Err' "$work/candidate-validation-present.candid"
state candidate
for name in standalone inspector reviewer; do install rollback "$name"; done
state rollback
for method in collection_status discovery_status list_completed_reviews registry_status; do
    cmp "$work/predecessor-$method.candid" "$work/candidate-$method.candid"
    cmp "$work/predecessor-$method.candid" "$work/rollback-$method.candid"
done
for phase in candidate rollback; do
    cmp "$work/predecessor-probe-reply.hex" "$work/$phase-probe-reply.hex"
    diff -u <(sed '/cycles = /d' "$work/predecessor-probe.candid") <(sed '/cycles = /d' "$work/$phase-probe.candid")
done
for name in reviewer inspector standalone; do
    for phase in candidate rollback; do
      diff -u <(sed -n '/^Controllers:/p' "$work/predecessor-$name.info") <(sed -n '/^Controllers:/p' "$work/$phase-$name.info")
    done
done
printf '%s\n' 'All exact modules and certified frontend routes verified, then restored in reverse order. Warmed Reviewer state, the durable probe reply and controller sets matched throughout.'
