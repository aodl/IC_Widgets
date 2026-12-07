# Administration browser evidence

These Candid responses were captured on a disposable Reviewer using the canonical source principals on a local replica. `observation.didbin` replays the recorded #145280 Governance and Registry evidence under `crates/ic-sources/tests/fixtures/administration-145280/`. The disposable observation times and replayed final response are fixture data. The originals and their capture notes are retained in commit `a8900ce06826e42f058c3b8bf3b06e7a08127da7`.

The other observations and all relationship checks use synthetic supplements. The numerical fixture IDs do not identify authentic proposals.

| Fixture | Scenario |
| --- | --- |
| `145281.didbin` | Operator update limited to the provider reference |
| `145284.didbin` | Operator update with provider, allowance and data-centre changes |
| `145285.didbin` | Provider removal with a remaining operator and a selected registered consensus node |
| `145286.didbin` | Operator instruction with an invalid before-state |
| `relationships.didbin` | Bounded lifecycle and relationship replay |
| `relationships-terminal.didbin` | Later terminal lifecycle with the same action |
| `relationships-changed.didbin` | Later observation with a changed action identity |
| `relationships-removal.didbin` | Selected-node relationships for the removal fixture |

Hosted Chromium exercises the UI and wire handling with an allowlist of fixture digests on the controlled validation path. The Rust evidence suite independently exercises deterministic reconstruction and semantic tampering. Setting `ADMINISTRATION_VALIDATOR_CANISTER` routes browser validation to an actual disposable Reviewer for local end-to-end verification.
