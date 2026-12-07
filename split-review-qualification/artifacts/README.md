# Subnet Split #145276 candidate

The two directories contain alternative Inspector and Standalone package pairs. Review the map correction independently, then review the workflow follow-up. The workflow pair includes the map correction. Each directory identifies its source commit and contains its own reviewable patch. Both descend from IC Widgets `ec9dc60bca83fe050089d6990130872f60ad5dba`. The live walkthrough and browser contract refer to Network Nexus `34006bf94e0779ef35c38b6211959eb910fcbb4f`.

| Package pair | Contents |
| --- | --- |
| `correctness/` | Normalize both Split outputs to the existing JSON contract and clip both exported maps to the canvas map body. |
| `workflow/` | Retain the selection during bounded busy waiting, provide a saved-case editor with Return to live review, surface related-proposal coverage, shorten public Markdown, and show prepared revision feedback. |
| `rollback/` | Exact Inspector and Standalone gzip artifacts from the preceding combined release. |

The normal web build uses `src/app.js` for Inspector and Standalone. Both consume the Split modules. Map uses `src/node-map-widget.js`, and its rebuilt production gzip matched the preceding artifact at `a27bf4fd1377aaa3130cead992fd1f5b3bb0e7cac51219a4043c4a2db50753da`. The changes use the existing host contract and Reviewer methods. Inspector expects the canonical dashboard origin `https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net`; use that address when opening the prepared Split view.

## Registry 66,969 qualification

- The browser regression passes the handoff's retained Candid reply into the production Inspector application at the transport seam. It exercises the real Nexus bridge, output validation, and both independent Map iframes at 1280 and 390 pixels. It completes capture while Inspector is focused, returns with zero additional iframe loads, and reopens the locally saved native case without a new source request.
- The observed parent has 13 nodes. The explicit preparation sequence projects 13 → 16 → 20 → 26, then 13 + 13. Both connected maps reported 13/13 located. Invalidation cleared both outputs.
- Each full PNG header was checked visually and compared pixel-for-pixel with the header before map drawing. Both direct PNGs matched their respective ZIP entries and manifest digests.
- Revision `a446a8ccc1dc` was restored into the fresh browser fixture and downloaded before and after preparing a new revision. It matched the original handoff ZIP at `eaab0544729088054a66ff3b5f8a72574c8de0125a22f63fba01f720467b02db`.
- The workflow rehearsal also checks a busy response, duplicate-submit prevention, one retry, saved-editor return, grouped findings and the incomplete executable coverage, an observed response without a comparison, and direct re-download of the prepared package.
- The browser fixture replays a retained observation. Gateway verification and upgrade/rollback use exact production-profile packages on a disposable local replica.

## Test results

The web unit suites passed 91 tests for the correction and 92 for the workflow follow-up. The recorded 66,961 browser regression also passed. Both exact package pairs upgraded on a disposable replica, passed HTTP v2 response verification, and rolled back to the recorded preceding module digests.

The focused deny-by-default test verified 11 certified responses, zero external requests, and zero protocol requests when reopening and packaging the retained Split case on local Standalone. The full legacy Membership network script stops at its ten-update expectation, against three observed updates. A diagnostic rerun with the current count reached a stale Membership Markdown-preview selector. The focused test retains the existing network allowlist. To reproduce it, place `evidence/split-network-scope.mjs` in the checkout's `web/` directory and pass the disposable fixture project, output directory, `frontend`, `reviewer`, and the handoff ZIP.

## Build and review

Use Rust 1.96.0 with the Wasm target, Node 24.15.0, the repository lockfiles, and the ordinary `scripts/build-frontend-wasm.sh`. Set `DFX_NETWORK=ic`, `CANISTER_ID_REVIEWER=s34gv-3qaaa-aaaar-qcifa-cai`, `NEXUS_RELEASE_SOURCE` to the checkout root, and `RUSTC_WRAPPER` to that checkout's `scripts/release-rustc.sh`. For Inspector set `IC_WIDGET_EMBED_VIEW=inspector` and `IC_WIDGET_HOST_ORIGIN=https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net`. For Standalone set `IC_WIDGET_FIREWALL_HOST_ORIGIN` to the same canonical origin and clear the two Inspector build variables. The build logs record raw Wasm and deterministic gzip digests. `SHA256SUMS` identifies the distributed bytes.

The two package pairs are prepared for review. A production installation requires a separate decision and fresh reserve assessment.
