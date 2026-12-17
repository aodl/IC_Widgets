# Package B compatibility rehearsal

The integration test exercises a production-build Reviewer from the combined topology and Package B source in disposable PocketIC. The exact frozen Package B Reviewer from PR #46 is the starting and rollback module. Fixture canisters occupy the native Governance and Registry principals inside the replica. Production remains outside the rehearsal. The combined source was `6a993e02942661290770780665cea3b4ed730ffd`.

The test prepares a Membership result under Package B, pauses the scheduler, captures a current subnet and performs the stopped upgrade. It checks the accepted result's digest and raw bytes, the Registry pin and individual receipt identities, the original roster and node, operator and location records, and the new optional topology. It repeats the retained-result and original-record checks after restoring the exact Package B module.

The extracted Candid differs from Package B only by the optional registered topology field and its type. Both Candid compatibility directions passed. The generated JavaScript binding matched the checked-in binding. All 114 web tests and the frontend build passed.

The prior topology candidate's desktop, mobile and recorded Split evidence remains [separately available](https://github.com/aodl/IC_Widgets/blob/e9a45ccc74e0b98faf3db26a98ba9b113e8d817a/docs/composability/current-subnet-topology.md). This branch qualifies the Reviewer integration ahead of a separate release decision.

## Results

- The stopped upgrade and reverse upgrade preserved the prepared Membership digest and bytes and left preparation paused.
- The 50-member subnet was observed at fixture Registry pin 5. All 60 Registry receipt identities and source reply digests matched, along with the roster and resolved records. The candidate returned registered topology for all 50 members, including its coverage metadata.
- Before the upgrade, both inspections used eight physical calls after preparing the Membership example. The first lookup after upgrading used 60 physical calls as the heap-local Registry cache rebuilt. The immediately repeated lookup used eight. The equal warm costs and identical receipt sets distinguish cache warm-up from acquisition added by the topology computation.
- Tested compressed Reviewer identities were `25ba16e5e5d23ae3c2abaa4b9e0dc7420b213ffb2f5ffaba2309905b9a550979` for Package B and `0543ac21af0d5842b0d26da288778ec0633c43e4e8baa56635db512ca6fd5a04` for the integrated build. The prepared-enabled Wasm interfaces passed compatibility in both directions as well.

## Reproduce

Build `nexus-reviewer` for `wasm32-unknown-unknown` with `--release --features prepared-results` and without local fixture features. Compress the resulting Wasm using `gzip -n` and place it at `$TOPOLOGY_PACKAGE_B_CANDIDATE/reviewer.wasm.gz`. Verify `prepared_catalogue` is exported. Point `TOPOLOGY_PACKAGE_B_PREDECESSOR` to the Package B candidate directory that contains its frozen `reviewer.wasm.gz`.

With the existing PocketIC binary and `PREPARED_SPIKE_WASM_DIR` source fixture used in the Package B qualification, run:

```sh
cargo test --locked -p nexus-reviewer --features prepared-spike --test prepared_spike \
  registered_topology_preserves_package_b_prepared_result_and_subnet_evidence -- --ignored --nocapture
```
