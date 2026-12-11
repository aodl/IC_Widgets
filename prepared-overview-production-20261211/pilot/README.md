# Attended prepared-results pilot · 11 December 2026 UTC

**Paused early after three discovery attempts reached the per-job prepayment guard.** The scheduler made no background source calls and published no prepared results. An ordinary foreground Membership review reached the comparison, source details and a downloadable Pending package while the service was paused.

[Live proposal overview](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/) · [Installation and package checkpoint](../README.md) · [Attended runbook](../decision/README.md#attended-pilot) · [Facilitated session guide](../../product-evaluation/README.md)

## Activation, admission and pause

- Activated at **17:05:19 UTC** with a 7,200-second ceiling, 500 billion accounted cycles, eight active entries, the existing 960-billion UTC-day allowance and foreground priority. The certificate recorded a deadline of 19:05:19 UTC. [Activation observation](activation.json) · [Refreshed preflight](preflight.json)
- The first production discovery batch quoted **220,228,534,766 cycles** in upfront prepayment against a fixed **100-billion-cycle per-job cap**. The quote alone exceeded the cap by **120,228,534,766 cycles**. All three attempts stopped before dispatch. The batch is formed from the pending and voting Governance reads at the start of discovery. Earlier fixture qualification observed 84,205,044,000 cycles for its peak batch. The production quote is an admission requirement and never became a debit. [Repeated admission stop](repeated-admission-stop.json) · [Discovery source](https://github.com/aodl/IC_Widgets/blob/5b22711dc86e3b5fe430768c4a0110f372c20487/canisters/reviewer/src/on_demand/activity.rs#L991) · [Fixture operating evidence](https://github.com/aodl/IC_Widgets/blob/5b22711dc86e3b5fe430768c4a0110f372c20487/docs/prepared-proposal-overview/OPERATING_POLICY.md)
- Issued the pause at approximately **17:06:20 UTC** and verified the certified paused state at **17:06:31 UTC**. Checks at 17:09:11 and 17:11:44 UTC confirmed three settled attempts, zero source calls and reply bytes, zero observed job debit, no completed discovery and an empty catalogue. The 1.5 billion accounted cycles are three unsuccessful-job settlement allowances. The legacy collector remained disabled and its status was unchanged. [Pause observation](pause-observation.json) · [Certified samples](certified-monitor.jsonl) · [Settlement](settlement-monitor.jsonl) · [Final certified catalogue](final-certified-catalogue.json)

Prepared-result latency, independent-reader reuse, Governance freshness and expiry, Registry refresh, revision behaviour and simultaneous background/foreground contention were unmeasurable in this run. The official reserve for the window passed at activation and settlement. An additional balance transfer would leave the per-job admission decision unchanged.

## Actual composed application

The Chromium walkthrough opened the production overview and saw “Discovery has not run yet.” The paused explanation was under **Coverage and refresh**. **Workspace → Activity review** remained available. One ordinary Activity discovery took **47.9 seconds** from opening its view and found two undecided Membership proposals, #145679 and #145680, across two subnets. The Activity result reported Registry **67,256**, a resolved pinned roster and complete voting pagination. Its scoped cross-proposal search was incomplete, with zero references observed. This is the Activity view's observed mix. The prepared catalogue had no observations. [Paused overview](paused-overview.png) · [Activity result](foreground-discovery.png)

Selecting #145679 opened the Membership Inspector and rendered a usable provisional comparison after **24.0 seconds**. It showed one addition and one removal, leaving seven members, and preserved the original pin. The browser opened source details, downloaded the review ZIP and returned to the overview. The ZIP contained Markdown, a result map and a manifest. The file hashes matched the manifest and the written Markdown retained **Vote Pending**, node changes and decentralisation sections. Incoming assignments outside the checked subnet and related-proposal discovery remained incomplete. This walkthrough did not exercise the separate accepted-evidence capture action, await full verification or measure optional Performance. The browser test deliberately blocked the optional on-demand Performance call. This single automated foreground sample establishes an available fallback and one observed latency, with no conclusion about real-user comprehension or concurrent behaviour. No review was posted and no vote was submitted. [Browser timings and package verification](foreground-browser-observation.json)

## Settled resources

| Reviewer observation | Cycles |
| --- | ---: |
| Liquid immediately before activation | 2,358,678,183,783 |
| Liquid after pause, before foreground | 2,358,228,260,752 |
| Liquid after foreground and settlement | 2,355,884,020,435 |
| Observed decrease before foreground | 449,923,031 |
| Observed decrease from the foreground baseline to final sample | 2,344,240,317 |
| Total observed decrease | 2,794,163,348 |
| Protected operating and rollback reserve | 1,628,022,016,613 |
| Remaining headroom above that reserve | 727,862,003,822 |

The balance differences include idle burn and control, verification and application work in each interval. They are independent of scheduler accounting. Reviewer stable allocation remained **184,614,912 bytes** and reserved cycles remained zero. The closing headroom covered the nominal 500-billion allowance, **100-billion** foreground contingency and **1,296,394,698** projected two-hour idle consumption, leaving **126,565,609,124** cycles beyond those amounts. No funding was needed or transferred. All eight certified module identities, controller sets and placements were preserved. Authenticated management settings and reserve checks matched for Reviewer, Inspector and Nexus. [Cost observations](observed-costs.json) · [Final resource gates and installed hashes](final-resource-gates.json) · [Certified module and placement observations](certified-module-continuity.json)

## Operating recommendation

Keep preparation paused and use the existing on-demand workflow. A separately reviewed future pilot needs a production-equivalent measurement of the discovery prepayment on the 34-node placement, and evidence that the work can pass admission while retaining foreground priority and protected reserves. Until then, this run establishes no sustainable collection cadence, capacity increase or funding rate. For any separately authorised requalification, retain the two-hour and 500-billion ceilings, eight-entry capacity, existing daily guard and 100-billion foreground contingency. Keep the legacy collector disabled. There was no renewal, deployment, settings change or PR merge during this pilot. The installed packages and earlier release evidence remain at their recorded identities for the subsequent closeout decision.
