# Reproduce the focused qualification

Use the [qualification source](https://github.com/aodl/IC_Widgets/tree/06546cf55d6c21068277e046e5b5e7787b004537) with Rust 1.96, the locked dependency graph, PocketIC v14, the web dependencies installed with `npm --prefix web ci`, and the exact package files from this evidence directory. Use a local path for each package directory and set `POCKET_IC_BIN` to the local PocketIC v14 executable. No production calls are required.

```sh
cargo build --locked --release --target wasm32-unknown-unknown \
  -p nexus-source-fixture --features slow-governance
export PREPARED_SLOW_SOURCE_WASM="$PWD/target/wasm32-unknown-unknown/release/nexus_source_fixture.wasm"
export PREPARED_RELEASE_DIR=/absolute/path/to/evidence/candidate
export PREPARED_PREVIOUS_RELEASE_DIR=/absolute/path/to/evidence/predecessor
cargo test --locked -p nexus-reviewer --features prepared-spike \
  --test prepared_spike prepared_mixed_admission_captures_older_supported_work_at_production_prices \
  -- --ignored --nocapture --test-threads=1
```

The mixed test installs the raw exact Reviewer content, using the bytes verified against both published gzip packages. It adds the controlled source delay in the fixture and obtains the cycle quotation from the running replica. It uses the existing frontend certification client against that replica's HTTP gateway.

For the individual affected pilot regressions, build the normal source fixture without the delay feature and set `PREPARED_SPIKE_WASM_DIR` to the directory containing that `nexus_source_fixture.wasm`. Use the same `cargo test` command with the desired test name.
