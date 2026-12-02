# Consolidation checkpoint

The Boundary lifecycle and Network Nexus port candidates are independently testable and reviewable. They share no deployment dependency.

## Release grouping

For the Boundary feature, group the additive Reviewer API with both frontends in one authorised maintenance window. Deploy Reviewer first so existing clients continue to work. Deploy Inspector and Standalone after checking the two-proposal Governance-only path. For rollback, restore Standalone and Inspector before Reviewer. A frontend pointed at the earlier Reviewer reports the refresh as unavailable. It leaves the original saved comparison in place and issues no full Boundary review.

Use separate exact-package gate calculations for all three components. Rehearse the grouped exact upgrade and reverse rollback before production authorisation. Inspector's reserve margin merits particular attention. The prior frontend releases required full installation and fallback prepayments, freezing and 14 idle days. Keep the same policy, along with the Reviewer reserve policy, in any eventual release.

The canonical port correction only needs a host package. It can share a later maintenance window if useful, or wait until a host or catalogue change needs it. Its package, gate and rollback stay independently checkable.

## Remaining structure

The original plan put state and publication correctness ahead of extraction. The active-review and effective-evidence slices now give saved and live modes a bounded handoff, put case context ahead of publication controls, and share the evidence resolution and export path. A second evidence store, package framework or set of entry adapters would duplicate established responsibilities.

The clearest remaining review coupling is the interaction between capture scheduling and saved-library rendering in the review library. Keep the current boundaries until another task walkthrough identifies a queue guard or checkpoint invariant that would be easier to test behind a focused extraction. The evidence resolver and package assembly already have separate modules.

In the host, the app controller still owns presentation, editing and frame lifetime. The shared signature removes one inconsistency without a new lifecycle layer. Use the existing saved-dashboard and iframe-retention browser scenarios to establish the next concrete problem before separating the controller. Composition, bridge and storage remain domain-blind.
