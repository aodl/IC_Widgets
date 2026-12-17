#!/usr/bin/env bash
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd)
repo=$(cd -- "$here/../.." && pwd)
scratch=$(cd -- "${1:?Disposable IC Widgets qualification checkout}" && pwd)
release=$(cd -- "${2:?Directory containing frozen reviewer.wasm.gz}" && pwd)
source_fixture=$(realpath "${3:?Archived delayed Registry/Governance fixture Wasm}")
: "${POCKET_IC_BIN:?Select the existing PocketIC binary}"
: "${CARGO_TARGET_DIR:?Select the existing qualification Cargo target cache}"
POCKET_IC_BIN=$(realpath -- "$POCKET_IC_BIN")
CARGO_TARGET_DIR=$(realpath -- "$CARGO_TARGET_DIR")
export POCKET_IC_BIN CARGO_TARGET_DIR
export DFX_IDENTITY=codex_local CARGO_INCREMENTAL=0 PYTHONDONTWRITEBYTECODE=1
export RAYON_NUM_THREADS=2 TOKIO_WORKER_THREADS=2 MALLOC_ARENA_MAX=2
revision=dd883a459168d36064259c981074de09a0f5014d
case "${4:-package-a}" in
    package-a) reviewer_hash=e89b1ac7659e4e17962de894da5dfe8476bd3256b953040a9976cb19011db06a ;;
    package-b) reviewer_hash=25ba16e5e5d23ae3c2abaa4b9e0dc7420b213ffb2f5ffaba2309905b9a550979 ;;
    *) printf 'Choose the frozen package-a or package-b Reviewer.\n' >&2; exit 2 ;;
esac
cd "$scratch"
test "$(git rev-parse HEAD)" = "$revision"
fixture_source=canisters/reviewer/tests/prepared_spike.rs
git diff --exit-code HEAD -- "$fixture_source"
printf '%s  %s\n' "$reviewer_hash" "$release/reviewer.wasm.gz" | sha256sum --check
printf '%s  %s\n' 091df0e5262cea61633c283afd705c700e1ce714d51e623d5fd749e1ff20de3c "$source_fixture" | sha256sum --check
mkdir -p .local
out=$(mktemp -d "$scratch/.local/attended-alignment.XXXX")
printf 'Disposable evidence directory %s\n' "$out"
mkdir -p "$out/canisters/reviewer/tests" "$out/.local/pilot-fifth"
git show "$revision:$fixture_source" > "$out/canisters/reviewer/tests/prepared_spike.rs"
(cd "$out" && python3 "$repo/timer-liquidity-pilot-20261213/qualification/generate.py")
python3 "$here/prepare-replica-rehearsal.py" "$out/.local/pilot-fifth/fifth-fixture.rs" "$out/rehearsal.rs"

cp "$fixture_source" "$out/original.rs"
server_pid=
cleanup() {
    cp "$out/original.rs" "$fixture_source"
    if [[ -n $server_pid ]] && kill -0 "$server_pid" 2>/dev/null; then
        kill "$server_pid"
        wait "$server_pid" || true
    fi
}
trap cleanup EXIT
printf '\ninclude!(env!("ATTENDED_FIXTURE_RS"));\n' >> "$fixture_source"
export ATTENDED_FIXTURE_RS="$out/rehearsal.rs" ATTENDED_REPLICA_BRIDGE="$here/replica-bridge.py"
export ATTENDED_PAUSE_VERIFIER="$here/verify-replica-pause.mjs"
export ATTENDED_RUN_DIR="$out" TMPDIR="$out" PREPARED_RELEASE_DIR="$release" PREPARED_SLOW_SOURCE_WASM="$source_fixture"
export PYTHONPATH="$here/../operations:$repo/timer-liquidity-pilot-20261213/operator"
cat > "$out/rustc-qualification" <<'SH'
#!/usr/bin/env bash
for (( index=1; index<$#; index++ )); do
    if [[ ${!index} == --crate-name ]]; then
        crate=$((index+1))
        if [[ ${!crate} == nexus_reviewer || ${!crate} == prepared_spike ]]; then
            exec "$@" -C debuginfo=0 -C strip=debuginfo
        fi
        break
    fi
done
exec "$@"
SH
chmod u+x "$out/rustc-qualification"
export RUSTC_WRAPPER="$out/rustc-qualification"
cargo rustc --offline --locked -p nexus-reviewer --features prepared-spike --test prepared_spike \
    --message-format=json-render-diagnostics -- -C strip=debuginfo > "$out/build.jsonl"
parent=$(git rev-parse --path-format=absolute --git-common-dir)
executable=$(jq -ers '[.[] | select(.target.name == "prepared_spike" and .executable != null).executable][0]' "$out/build.jsonl")
exec 8>"$parent/attended-replica.lock"
flock 8
"$POCKET_IC_BIN" --ip-addr 127.0.0.1 --port-file "$out/replica.port" --ttl 120 --hard-ttl 900 \
    8>&- > "$out/replica.log" 2>&1 &
server_pid=$!
for _ in $(seq 1 100); do
    kill -0 "$server_pid"
    if [[ -s $out/replica.port ]]; then break; fi
    sleep 0.1
done
port=$(cat "$out/replica.port")
[[ $port =~ ^[0-9]+$ ]]
export ATTENDED_REPLICA_URL="http://127.0.0.1:$port/"
{
    "$executable" sustained_aligned_exact_pipeline \
        --ignored --nocapture --test-threads=1 2>&1 | tee "$out/run.log"
    exit
}
