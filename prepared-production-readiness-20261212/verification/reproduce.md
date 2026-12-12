# Reproduce the bounded review

Use the PR source, Rust 1.96, the locked dependency graph, PocketIC 14 and `npm --prefix web ci`. The integration test exercises the **exact** candidate first-page and specialist acquisition package and the current exact rollback package. Rebuild only the development source fixture.

```sh
cargo build --locked --release --target wasm32-unknown-unknown -p nexus-source-fixture --features slow-governance
export PREPARED_SLOW_SOURCE_WASM="$PWD/target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm"
export PREPARED_RELEASE_DIR=/absolute/path/to/packet/candidate
export PREPARED_PREVIOUS_RELEASE_DIR=/absolute/path/to/packet/predecessor
export POCKET_IC_BIN=/absolute/path/to/pocket-ic
cargo test --locked -p nexus-reviewer --features prepared-spike --test prepared_spike \
  preparedness_pipeline_qualifies_delayed_foreground_and_background_sources \
  -- --ignored --nocapture --test-threads=1
python3 -m unittest discover -s scripts -p test_prepared_pilot_reserves.py
python3 scripts/prepared_pilot_reserves.py < /absolute/path/to/packet/verification/monitor-input.jsonl
```

The monitor input is one JSON object per chronological observation with `at` in seconds, `cycles` and optional `foreground_started_at` on the same clock. Feed certified pilot balance accounting and authenticated management liquid and reserved cycles from adjacent observations. Derive remaining background allowance after accounted work and outstanding reservations. Record the optional foreground start only for an actual timed attended submit. It establishes a bounded waiting window and does not establish an amount. Use a nonzero `verified_foreground_prepaid` only if a trusted observation proves the current, still-outstanding amount. The production interfaces used for this packet do not expose that amount.

The checker emits the verdict and both floor inputs. Exit 2 or a failed or stale observation requires certified pause confirmation by the attended operator. During a settlement wait, withhold additional attended foreground actions and recheck resources before the fixed deadline. A read-only watcher cannot enforce the interval between resource samples, so retain full activation funding, scheduler fencing and the supervised stop procedure.

The installed operator observer already supplies certified timestamp, pilot deadline, allowance, and accounted cycles. Use `live_reserve_sample()` with that verified observation, the authenticated management response, and the activation gate augmented with the signed `pilotDeadlineNs` and `pilotAllowance`. It checks timestamp alignment, module identity, settings, allocation and the pilot window before deriving cycle terms. The third-pilot authenticated and certified samples were replayed through this adapter and returned the same three verdicts. Poll frequently while awaiting settlement and stop on loss of that stream. No production service was started to run this replay.
