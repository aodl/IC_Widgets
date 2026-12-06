# Combined Split Review and Boundary lifecycle installation proposal

Approval checkpoint only. The source to preserve is IC Widgets `fc01d4c7487a1968719eae052fce696a903776af` with Git tree `4bff90456e6105d02083b6ad3d77c6d366951820` and Network Nexus PR #12 `e0a13f20f5418ccd75916bdc7546df23dba6d326`. The [package manifest](../manifest.json) is in the parent directory. Use the qualified gzips and check them with `sha256sum -c package-SHA256SUMS`. Map and Nexus reuse the previously rehearsed bytes.

## Final preflight

Obtain separate mainnet installation approval. Sample management status and certified placements immediately before installation. Require the exact manifest predecessor, certified placement, controller set and management settings. Check every target against liquid cycles, its full candidate prepayment, full exact-predecessor prepayment, freezing reserve, 14 additional idle days and applicable liquid floor. Continue to budget the full 16 MiB disposable Reviewer allocation increase plus rounded raw module growth. Read the production Reviewer Registry status, collector and lease status, and evidence manifest for the established 24 observations. Compare the durable values against the retained checkpoint and record allocation telemetry separately. The legacy completed-review inventory need not be called.

## Ordered upgrades

Apply these one at a time only after authorisation. After each one, wait for the deployed module hash and accounting to settle, verify the component and retain its full rollback prepayment plus applicable reserves. Stop the sequence on a failed gate. The last step exposes the new catalogue, after both specialist Map and Inspector are compatible.

| Step | Target principal | Exact relative candidate |
| --- | --- | --- |
| Reviewer | `s34gv-3qaaa-aaaar-qcifa-cai` | `packages/reviewer.wasm.gz` |
| Inspector | `mepoc-vyaaa-aaaas-am2cq-cai` | `packages/inspector.wasm.gz` |
| Standalone | `s45ab-wiaaa-aaaar-qcifq-cai` | `packages/standalone.wasm.gz` |
| Map | `mnmf6-dqaaa-aaaas-am2da-cai` | `packages/map.wasm.gz` |
| Nexus | `5i3qr-tyaaa-aaaar-qcjaq-cai` | `packages/nexus.wasm.gz` |

The proposed invocation for each row, with its exact file and principal substituted, is:

```bash
dfx canister install --network ic --identity APPROVED_IDENTITY --mode upgrade --argument '()' --wasm "packages/COMPONENT.wasm.gz" PRINCIPAL
```

If an authorised rollback is needed, restore only the components actually installed, in reverse order starting with Nexus when installed. Use upgrade mode with the same principal and `packages/predecessors/COMPONENT.wasm.gz` and verify the installed predecessor digest. Preserve frozen and 14-day reserves and the Reviewer floor when checking fallback ability.

## Production verification and source integration

Repeat the Reviewer durable checks and verify the checked module digests and settled reserves. Check certified paths and their framing policies, both split Map scene outputs, the retained #145276 replay and package pairing, Boundary lifecycle evidence identity and an existing Membership review. Use the retained evidence for historical smoke tests. Keep the observed 13-node parent and projected 26-node parent distinct. The planned pae4o operation is independent.

After successful separately authorised installation and smoke checks, integrate the IC Widgets branch with PR #28 in PR #29's ancestry and PR #27 reconciled with both. Use an ancestry-preserving merge and compare the resulting Git tree with the accepted tree. Integrate Nexus PR #12 separately. Record installed revisions, certified verification and resource observations in documentation outside the qualified runtime build inputs.
