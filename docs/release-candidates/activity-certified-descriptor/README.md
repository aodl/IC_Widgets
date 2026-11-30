# Certified Activity descriptor candidate

The ordinary embedded Activity build can publish a version 1 publisher index and a Subnet Activity descriptor. The build derives the public origin from the target canister principal, the embedding origin from the existing frame configuration, the protocol and output profile from the widget runtime, and the title from the Activity document. The certified metadata has an empty configuration schema, no inputs and no requested capabilities. The descriptor covers the established Subnet Activity catalogue entry. The same executable continues serving the existing API Boundary Activity mode.

## Build the exact Activity package

Use an existing assigned canister principal when preparing a package for deployment. Verify the digest in the manifest before handing it to the application's release workflow.

```sh
npm --prefix web ci
DFX_NETWORK=ic \
CANISTER_ID_REVIEWER=s34gv-3qaaa-aaaar-qcifa-cai \
IC_WIDGET_EMBED_VIEW=activity \
IC_WIDGET_HOST_ORIGIN=https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net \
IC_WIDGET_PUBLISHER_CANISTER_ID=mdoiw-yaaaa-aaaas-am2ca-cai \
  bash scripts/build-frontend-wasm.sh
```

The option is specific to the embedded Activity build. Leaving it unset preserves the previous publication behavior. The package is proposed only for the existing Activity frontend. Upgrading it requires a separately authorized in-place deployment with the exact predecessor held for rollback. The metadata identity is bound to that target. No reviewer, host or other runtime package is part of this candidate. [Exact manifest](manifest.json)

## Publisher integration guide

1. Choose a stable widget ID under the canonical publisher canister principal. Use the app's actual entry path, protocol, ports, configuration version and allowed host origin to generate the descriptor.
2. Serve the exact descriptor bytes as certified `application/json` at `/.well-known/network-nexus-widgets/<widgetId>.json`. Serve the version 1 publisher index at `/.well-known/network-nexus-widgets.json`. Bind each exact path to its descriptor SHA-256 and publish the files together.
3. Apply the application's existing embedding and content security policy to the actual widget entry. A declared origin or requested capability remains a claim until the operator verifies and approves it. Avoid immutable caching on the index and descriptor paths.
4. Use Network Nexus's operator tools to list the certified index, inspect one exact descriptor, compare an existing catalogue alias and explicitly approve the reviewed digest and any required permissions. Treat the exported entry as a proposal for a normal trusted-catalogue review. Certification authenticates metadata bytes from the publisher. It does not review the executable widget or grant permission to mount it. [Operator commands](https://github.com/aodl/Network_Nexus/blob/main/tools/descriptors/README.md)

## Disposable conformance

Run `bash scripts/rehearse-activity-publication.sh NEXUS_CHECKOUT EVIDENCE_DIR` with a prepared Network Nexus checkout, the locked dependencies in both repos, and the existing local browser environment. It builds the same ordinary frontend with a disposable publisher and a recorded proposal with the existing synthetic Activity listing supplement. The certificate verifier trusts the disposable root for the rehearsal only. Production operator tools retain their pinned IC root. The disposable publisher needs no temporary patches to its frontend source.

[Operator and certificate evidence](evidence/activity-conformance.json) [Disposable Activity](evidence/activity-disposable.png) [Build and rehearsal logs](evidence/)

The disposable browser selected a recorded proposal through the existing host bridge and verified the emitted Subnet Activity subject against the descriptor output. It also checked the capture-selection control and switched the same widget to API Boundary mode, where the pool action emitted the existing Boundary subject profile. The certified index, descriptor and entry response verified, with no outside network requests. Operator comparison found only the publisher identity addition to the existing alias and the explicit approval granted no sandbox permissions.

The canonical gzip repeated byte for byte. Its embedded Candid matches the exact preceding production Activity package. All 65 frontend tests passed.
