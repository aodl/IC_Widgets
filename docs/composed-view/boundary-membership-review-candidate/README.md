# API Boundary Membership review candidate

Boundary publication now uses the shared Membership renderer for linked headings, optional reviewer fields, maps, node-role markup, unchanged nodes and the six registered grouping dimensions. Boundary adds IPv4 and Domain to the publication table. The technical evidence keeps the HTTP endpoint, configured version, calculation inputs and receipts. The shared deterministic grouping engine supplies the descriptive strict one-third coefficient independently of its consensus calculations. Older saved reports have no derived threshold field. Their offline replay reconstructs it from the verified original pinned group labels, preserving unavailable values when grouping evidence is incomplete. The portable case and its prior packages keep their original bytes. The new technical report identifies the replay calculation separately from the original source evidence.

## Registry semantics and inventory

The deployed Registry canister's public `git_commit_id` metadata was `3925f1e7e16cda257960604fa89d6470b56f6a05` when sampled on 1 December 2026. The add mutation, remove mutation and Boundary invariants were byte-identical to those at the earlier `1675f59a8247387ff6fa1b42bb6d907402e3a27b` pin. The add mutation checks node existence, a disjoint registered role, consensus assignment, duplicate instructions and election. The invariant checks required domain and HTTP fields, parseable IPv6 and any supplied IPv4, and exact domain uniqueness. Role removal leaves the node record registered. Public-format IPv4, DNS hostname shape and duplicate IPv4 are separately described operational checks. No DNS, certificate, network or offchain calls are made by the analysis.

- [Add mutation](https://github.com/dfinity/ic/blob/3925f1e7e16cda257960604fa89d6470b56f6a05/rs/registry/canister/src/mutations/do_add_api_boundary_nodes.rs)
- [Remove mutation](https://github.com/dfinity/ic/blob/3925f1e7e16cda257960604fa89d6470b56f6a05/rs/registry/canister/src/mutations/do_remove_api_boundary_nodes.rs)
- [Boundary invariants](https://github.com/dfinity/ic/blob/3925f1e7e16cda257960604fa89d6470b56f6a05/rs/registry/canister/src/invariants/api_boundary_node.rs)

Replacement inventory is deferred. The native Registry interfaces expose Boundary enumeration, known-key reads and change transport. A Boundary roster and complete consensus membership scan still omit unassigned identities. Existing retained observations are not a complete snapshot or change replay at 66,565. A known-key scan would require at least one node record per distinct identity after obtaining a complete identity inventory, plus consensus and Boundary assignment and any required geography. It would exceed a normal request at more than 384 logical reads, even before byte limits, the reservation floor and the 120-second deadline. Replaying and retaining the full change history to discover all identities would be separate work. No subtraction from incomplete sets, runtime Dashboard lookup or collector restart is used.

## Geographical analysis

The reference set is the union of registered locations in the accepted baseline and applicable proposed states. The combined comparison uses one reference set for both orders and all steps. Sites retain exact coordinates. Distances use the shared engine's mean Earth radius and rounded metres. Ties use rounded distance, registered data-centre ID and node principal, in that order. The alternative must be in a distinct registered data centre. Affiliation compares the chosen nodes' registered labels. Incomplete location or centre evidence withholds a claim to the exact nearest pair. The report distinguishes unavailable evidence from the absence of an alternative.

For the retained #145096 and #145097 cases, both combined orders have the same final geographical result:

| Reference | Initial nearest / alternative (km) | Final nearest / alternative (km) |
| --- | --- | --- |
| wa3 | fr2 885.169 / bu1 945.031 | wa3 0 / fr2 885.169 |
| bu1 | bu1 0 / zh5 1396.993 | wa3 945.031 / zh5 1396.993 |
| lv1 | lv1 0 / sj2 616.464 | sj2 616.464 / bc1 1605.060 |

These comparisons describe geographical access points in the Registry, without assumptions about actual routing or outage recovery.

## Capture, compatibility and rollback

The reviewer adds bounded capture and resume methods and an idle query. The existing Boundary method remains available for earlier frontends. Capture retains the initial lifecycle and executable payload, head-bracketed roster, original pin and receipt identities before enrichment. The browser saves the reference separately from a verified comparison. Resume checks pinned role, node, assignment and version evidence, then requires the existing fresh Governance check. A late or changed proposal does not gain a verified comparison. Resumption uses the original roster and does not query the unversioned enumeration again.

An append-only stable map uses memory ID 24, up to 64 entries of 192 KiB each for 14 days. Older modules ignore the new memory ID. Expiry does not invalidate an already exported verified case. A browser that closes before receiving a checkpoint reference may have no reference to resume. The new paired frontend and reviewer packages must be deployed together in reviewer-first order. When rolling back, restore the prior frontends first; their old reviewer calls remain supported. No host, Firewall-specific service, Performance, controller or collector changes are required.

An ordinary new review uses one additional reviewer ingress for the checkpoint and reuses the original acquisition receipts during resume, without another Registry or Governance source read in the normal path. Waiting performs bounded idle queries without source dispatch. No mainnet cycle expenditure was measured. Install prepayments, observed cycles, freezing and fallback reserves require separate release preflight.

Opening a saved Boundary case selects historical map mode until the reviewer explicitly returns to live mode. Changing the Activity selection while historical keeps the historical map and records the latest live input for when the reviewer returns. Saved case labels carry the order, step and pin. Regeneration uses publication revision `boundary-membership/3` and preserves the portable case digest. An earlier prepared package remains downloadable byte-for-byte.

## Validation artifacts

The six retained live cases were replayed in Chromium with network requests blocked. Their original package files were left untouched. Six replacement publications, maps, technical evidence files and manifests are generated by `web/boundary-retained-review.mjs` using the authentic retained input directory. Outputs are local review material and were not published.

The disposable reviewer verified checkpoint capture followed by resume at the original pin, reuse of the roster receipt, failure on a changed executable payload, and rejection of an unknown continuation ID. The synthetic fixture used four physical source reads for checkpoint and 16 for resumption. The certified composed Chromium run used synthetic live requests and imported the real #145096 historical case. It switched the map to 66,565, retained it while Activity changed selection, and restored the latest synthetic live scope when leaving historical mode. No unauthorised requests or browser errors were recorded.

The new live path checks the original source digest and scope. A request already observed as terminal takes the legacy display path after checkpoint admission returns no reference, which can require one extra Governance read per selected proposal. No measurements from this local fixture are extrapolated to production cycle spend.

The earlier standalone and composed investigation established byte-identical re-download of the six prior packages and original portable cases. The candidate generates distinct publication revision 2 ZIPs. An offline run of the preceding frontend sources reproduced the historical-switch defect: the imported historical report opened but the map and controls stayed on the synthetic live combined comparison. The certified candidate run exercised the corrected composition. The preceding exact production module was not reinstalled.

Release scope: Reviewer, Inspector and Standalone for acquisition and publication; Activity and the shared Map for Boundary-specific wording. Host and Performance packages remain out of scope. A production deployment and rollback rehearsal using these exact gzip packages remain release gates.

All 74 IC Widgets frontend tests and 18 Network Nexus tests passed. The candidate reviewer Candid interface was checked against its predecessor. Two builds produced matching gzip bytes for all five proposed packages.

The focused release proposal upgrades Reviewer, Inspector and Standalone, in that order. It retains the installed Activity and Map revisions because their candidate changes are terminology only. Their exact packages remain deferred under the existing reserve requirements. Refer to the separate artifact manifest for the build revisions and rollout scope. Complete compiled packages for the deferred widgets may include the shared correction, but are outside the proposed three-component rollout.
