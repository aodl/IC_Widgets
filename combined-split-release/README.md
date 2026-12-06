# Subnet Split Review and Boundary lifecycle release checkpoint

The combined IC Widgets source is `fc01d4c7487a1968719eae052fce696a903776af` with Git tree `4bff90456e6105d02083b6ad3d77c6d366951820`. It has the reviewed PR #27, #28 and #29 revisions and the documentation currently on maintained main as ancestors. Only the overlapping Candid declarations required manual conflict resolution, performed by extracting the integrated service from the built Reviewer and regenerating the web binding. The already qualified Map and Nexus packages match the respective original exact gzip files. The Map HTML, CSS and JS also rebuilt byte-identically in the integrated tree. The Nexus host source is unchanged from the catalogue-only PR #12 revision.

- [Integrated source](https://github.com/aodl/IC_Widgets/commit/fc01d4c7487a1968719eae052fce696a903776af)
- [Hosted CI](https://github.com/aodl/IC_Widgets/actions/runs/47704223018)
- [Qualified Split Review alternative](https://github.com/aodl/IC_Widgets/tree/38a5744b050d6af3c47d56e91b2785ba3b5b2463/split-release)
- [Original neutral package](https://github.com/aodl/IC_Widgets/tree/ce88f1e0d2d75f7ac4a736083349626bcac1b5c0/subnet-split-runtime) and [revised neutral package](https://github.com/aodl/IC_Widgets/tree/4ac9740a4ade2098d823ce99ae1522cc0d179ab3/split-completion)

## Installation and stewardship

Stage Reviewer, Inspector, Standalone, Map and then the Nexus catalogue. Only proceed after each canister has settled, confirmed its digest and met the remaining fallback gate. Roll back the exact predecessors in reverse order, starting with Nexus so the new composition is no longer exposed. The locally installed packages use disposable Reviewer state. Its checkpoint, disabled collector, empty manifest and legacy completed review list were compared across the sequence.

The production read-only checkpoint separately matched 24 retained observation records against their established manifest, Registry ingestion 4,270 against bootstrap target 65,958, and a disabled collector with no lease in flight. Repeat the relevant production reads immediately before separately approved installation and after installation or rollback. The existing completed-review inventory returned an empty list and lazily allocated 8 MiB when first called on the exact predecessor in the isolated test. The same 8 MiB increase was observed between production checkpoint samples. The optional legacy inventory is unnecessary for the future comparison. The release assessment uses observed production usage and reserves for the entire 16 MiB cold group increase again as a conservative bound, plus any raw module size increase rounded up to a memory page. The allocated pages remained at 513 after disposable rollback.

For the Git integration, retain the ancestry of PR #28, then PR #29 and PR #27. Land the verified integration branch as one ancestry-preserving merge after approval. If separate PR merges are preferred, integrate #28 before retargeting #29 to main, then reconcile #27 with the resulting source. In either case compare the identical final Git tree before release. Keep Nexus PR #12 separate and expose its catalogue only after the specialist packages are verified.

## Funding proposal

The pre-authorization funding calculation is in `funding-plan.json`. This is a historical quote. The source wallet balance, controller principals, operational identity and private paths are omitted. All amounts are based on the per-canister management sample, certified placement, the current replica tariff and the certified CMC quote. The reviewer recommendation offers roughly two weeks of additional headroom at a planning rate near 20 billion cycles per day, consistent with recent production balance change. The Map and Inspector recommendations allow additional operating runway and install-window variation, including the roughly 6 billion historically observed frontend debit. The ledger totals include one fee per top-up. The rate is a timestamped quote and should be refreshed before approval or execution.

The operation for pae4o is independent of this release. The authentic Registry 66,961 observation retains 13 members. The expanded 26-node parent and both child results remain projected. The retained report and its published neutral ZIP remain usable. Keep later observed evidence separate using the bounded procedure in `docs/SUBNET_SPLIT_REVIEW.md`.

Validate the exact release and rollback gzips with `sha256sum -c package-SHA256SUMS`. The rehearsal log records the same candidate and restored module identities in execution order. The browser Boundary evidence records qualified operation when the preceding Reviewer lacks the lifecycle method.
