# Reproduce the production packages

Use the exact revisions in the manifest. The builds used Rust 1.96.0, Node 24.15.0, npm 11.12.1, gzip 1.10 and the locked input dependencies. Prepare a Rust wasm32-unknown-unknown target and run `npm --prefix web ci` in IC Widgets before the offline build.

In the IC Widgets checkout:

```sh
export CARGO_INCREMENTAL=0 DFX_NETWORK=ic
export CANISTER_ID_REVIEWER=s34gv-3qaaa-aaaar-qcifa-cai
export IC_WIDGET_HOST_ORIGIN=https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net
unset NEXUS_REPLAY_MANIFEST NEXUS_REPLAY_OUTPUT

for profile in activity inspector performance; do
  IC_WIDGET_EMBED_VIEW="$profile" ./scripts/build-frontend-wasm.sh
  cp target/wasm32-unknown-unknown/release/nexus_frontend.wasm.gz "/path/to/output/nx_$profile.wasm.gz"
done
```

In the Network Nexus checkout:

```sh
export DFX_NETWORK=ic CARGO_INCREMENTAL=0
NEXUS_HOST_CATALOGUE="$PWD/docs/examples/nns-review.json" \
  cargo build --offline --locked --release --target wasm32-unknown-unknown
gzip -n -c target/wasm32-unknown-unknown/release/network_nexus_frontend.wasm > /path/to/output/nx_host.wasm.gz
```

The artifacts were built again from separate Git archive source directories, with the same locked toolchain and cached dependencies. All uncompressed and gzip bytes matched. Both directions of Candid compatibility with the preceding public interface files passed. [Checks and hashes](reproducibility-checks.log) · [Publication preview dependency licences](../../../../web/licenses/publication-preview.txt)
