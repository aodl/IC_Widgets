#!/usr/bin/env bash
set -euo pipefail
fixture=$(cd -- "$(dirname -- "$0")" && pwd)
operations=$fixture/../operations
repo=$(cd -- "$fixture/../.." && pwd)
export PYTHONPATH="$operations:$repo/timer-liquidity-pilot-20261213/operator" PYTHONDONTWRITEBYTECODE=1
mkdir -p "$repo/.local"
base=$(mktemp -d "$repo/.local/pair.XXXX")
pids=()
for case_name in "$@"; do
(
    root=$base/$case_name
    mkdir "$root"
    export ATTENDED_RUN_DIR="$root"
    bash -c '"$1/detach.sh" "$5" bash -c '\''exec python3 "$1/process-test.py" "$3" > "$2/process.log" 2>&1'\'' _ "$2" "$3" "$4" && kill -TERM $$' _ "$operations" "$fixture" "$root" "$case_name" "$base/${#pids[@]}.sock" || test "$?" = 143
    for _ in $(seq 1 100); do if test -s "$root/pids.json"; then break; fi; sleep 0.1; done
    test -s "$root/pids.json"
    case "$case_name" in
        supervisor-loss) kill -KILL "$(jq -r .supervisor "$root/pids.json")";;
        watchdog-stall) kill -STOP "$(jq -r .watchdog "$root/pids.json")";;
        watchdog-loss) kill -KILL "$(jq -r .watchdog "$root/pids.json")";;
        malformed|stale|reserve|malformed-heartbeat) touch "$root/fault";;
    esac
    for _ in $(seq 1 240); do if test -s "$root/certified-pause.json"; then break; fi; sleep 0.1; done
    if test "$case_name" = watchdog-stall; then kill -CONT "$(jq -r .watchdog "$root/pids.json")"; fi
    jq -e --slurpfile activation "$root/activation.json" '.scheduler.enabled == false and .scheduler.pilot.deadlineNs == $activation[0].scheduler.pilot.deadlineNs' "$root/certified-pause.json" >/dev/null
    case "$case_name" in
        supervisor-loss|malformed-heartbeat) expected='stream lost';;
        watchdog-loss) expected='watchdog stopped';;
        watchdog-stall) expected='stale or invalid independent watchdog heartbeat';;
        reserve) expected='protected-reserve-shortfall';;
        turnover) expected='hard reserve failure during an accounting observation';;
        malformed) expected='Invalid isoformat';;
        stale) expected='stale certified observation';;
    esac
    jq -er .reason "$root/stop-intent.json" | rg -F "$expected" >/dev/null
    if test "$case_name" = turnover; then
        jq -e -s '[.[].verdict] == ["timer-working-capital-in-use", "funded", "timer-working-capital-in-use", "funded", "timer-working-capital-in-use", "funded"]' "$root/resources.jsonl" >/dev/null
        test "$(wc -l < "$root/alignment-rejections.jsonl")" -eq 6
    fi
    jq -c --arg fault "$case_name" '.+{fault:$fault,paused:true}' "$root/stop-intent.json"
)&
pids+=("$!")
done
status=0
for job in "${pids[@]}"; do wait "$job" || status=1; done
exit "$status"
