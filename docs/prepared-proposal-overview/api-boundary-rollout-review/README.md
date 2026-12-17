# Review of targeted API Boundary version rollouts

Proposal [145747](https://dashboard.internetcomputer.org/proposal/145747) reached an instruction-only result in production Network Nexus. The [live review archive](https://github.com/aodl/IC_Widgets/tree/fbf5cdcab74bc80480c0ed714a5d89f1e62cde0f/docs/proposal-reviews/145747/2026-12-17) separates that journey from the independently obtained Governance and Registry observations.

The existing Subnet Operations review uses the initial Governance reply already supplied by Reviewer. It verifies the source receipt and executable digest before displaying the targeted nodes and requested version. Execution and voting eligibility use separate fields, and the effective deadline is labelled as observed. The UI and saved ZIP share the interpretation. No new call or source query is needed to render it.

Function 47 updates the registered version for existing API Boundary Nodes. The reviewed path has no observations that establish release election, the previous or resulting configured version, running software or health. It displays those limits and keeps the result instruction-only. The later Registry evidence for 145747 remains in the separate archive at its original observation pin. Oversized, malformed, missing or inconsistent input remains unresolved.

The controlled desktop Standalone and 390-pixel embedded Inspector runs replay the original one-node executable digest in a constructed Governance response. A separate constructed case covers two target nodes and observed voting closure. Failure cases cover the wrong proposal identity, malformed or missing executable, and a digest mismatch. The test asserts the existing single Reviewer request, target links, voting observation, Pending Markdown and byte preservation on saved ZIP reopening. The broader run also exercises the established Subnet Operations and migration intake regressions.

[Desktop](desktop.png) · [Mobile](mobile.png) · [Generated review](fixture-review.md)

Run `npm --prefix web test` and `node web/browser-subnet-operations.mjs .local/api-boundary-rollout` from the repository root. The browser harness uses the local Playwright installation. Set `PLAYWRIGHT_MODULE` and `CHROMIUM_EXECUTABLE` if Playwright or Chromium are installed outside the default paths.
