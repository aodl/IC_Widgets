# Governance-driven development

## Development monitor

`python3 scripts/governance-development-monitor.py --state <local-state.json>` makes read-only Governance queries using the pinned Candid interface. It runs outside all canister builds and uses no Reviewer update methods. It checks undecided and accepting-votes scopes separately and scans new IDs in proposal history, including proposals that closed between observations. Its initial history window is 24 hours. Use an existing state file to resume a longer interruption. Each scan has a page limit. A failed listing leaves the successful observation and history watermark intact. A manual run can raise the page limit up to 24 to recover a missed interval. A gap larger than that needs a separately bounded historical investigation.

The monitor deduplicates by proposal ID and keeps evidence of the last usable executable type, observed lifecycle and known payload digest for relevant or unresolved cases. A missing payload does not certify an executable. A missing listing row does not establish closure. It tries up to eight retained identities individually where needed, oldest attempt first. Source errors remain visible. Neither a development observation nor its digest establishes historical Registry facts. Review captures, where justified, use the separately bounded native workflow.

Use `--quiet` for scheduling. It emits changed observations or directed-read errors, with no issue creation, Git changes or LLM invocation. The state file records the last successful listing scan. A lock prevents overlapping runs and state replacement is atomic. A first native read on 17 December returned three undecided proposals and 70 accepting votes across pages. It used seven source queries. An immediate second read also used seven queries and emitted no changes.

### Schedule and steering

The intended host schedule is every six hours at minute 17 UTC. Install the single command in the development user's crontab, using absolute paths to the checkout, executable and state to preserve the same lock between runs. Redirect quiet output and errors to a local log. Cron supplies an independent process and does not require a Codex session or a production deployment. Use `crontab -l` to inspect the schedule and `crontab -e` to comment, restore or retime that one entry. The same one-shot command remains available for testing. A successful cron exit with no report is expected when nothing material changed.

## Current queue

| Priority | Work | Evidence and boundary |
| --- | --- | --- |
| 1 | Qualify the integrated Package B Reviewer and Inspector | Lifecycle and original-pin assignment in #43 and bounded operator removal in #45 are frozen together in [PR #46](https://github.com/aodl/IC_Widgets/pull/46). The exact upgrade and rollback rehearsal passed. Inspector funding settled. Installation awaits a separate decision and a fresh reserve gate. |
| 2 | Make Subnet Details directly usable | Package A production walkthrough showed the connected node card reuses sufficient supplied evidence. [PR #49](https://github.com/aodl/IC_Widgets/pull/49) adds direct entry inside the widget and keeps supplied subnet input. |
| 3 | Reuse decentralisation analysis in subnet and Membership views | [PR #50](https://github.com/aodl/IC_Widgets/pull/50) reuses Membership topology analysis for the current registered roster. Keep registered-provider counts distinct from documented associations. |
| 4 | Investigate full native operator dependency coverage | Proposals 145700, 145701 and 145702 motivate complete NodeRecord evidence. [PR #52](https://github.com/aodl/IC_Widgets/pull/52) measures certified Registry history and identifies the trust and resource limits of the upstream archive. Keep negative findings unresolved pending a recent authenticated complete checkpoint with a bounded suffix, or a native versioned absence proof. |
| 5 | Explain migration-control proposals in the existing specialist | The [live review of 145703](proposal-reviews/145703/2026-12-17/evidence-and-ux.md) exposed the missing interpretation. [PR #51](https://github.com/aodl/IC_Widgets/pull/51) explains the pause and resumption instructions and preserves the limits on current intake and individual migration evidence. The desktop and mobile browser replays passed. This is a separate frontend increment after the frozen Package B release. |
| 6 | Qualify finite sustained preparation | Production preparation stays paused. [PR #48](https://github.com/aodl/IC_Widgets/pull/48) records rejected accounting brackets and estimates the next gate. A controlled timing rehearsal and a separate activation decision remain. |

Recent Cloud Engine software rollouts 145709, 145716 and 145748 use a distinct executable whose review is primarily code-oriented. They do not create a subnet operations development item. Group repeated examples under their existing capability instead of making one issue per proposal.

## Review changed proposals

Use changed observations from the monitor log as review leads. Cross-check the current state's `accepting_ids` and the [review archive](proposal-reviews/README.md) before starting a new review. Decision, execution and voting eligibility are separate. Give newly observed relevant proposals accepting votes priority. Classify by the executable, excluding proposals whose substantive review requires auditing source, security or a software implementation. A missed proposal can still expose a capability gap. Record the observation gap and any historical evidence that could actually be recovered.

1. Begin in production Network Nexus. Try to discover and open the proposal using the controls available to an ordinary visitor. Observe whether the result, material findings and limitations are clear, and try the relevant maps, comparisons and export. Record manual steps, unnecessary requests, waits and where the journey stops. Attribute any subsequent investigation separately. Disposable runs can qualify a fix and belong in the development evidence.
2. Draft a concise neutral forum review. Lead with what changes and why it matters. For topology, lead with the resulting subnet or subnets and their decentralisation characteristics. State verified findings, contradictions and material unknowns explicitly. Retain old and new value markup, link to the proposal and supporting sources, keep **Vote: PENDING**, and omit the TLDR by default. Avoid semicolons and long dashes. Keep external posting and voting with the human reviewer.
3. Archive the draft, original exports or stable case references, and separate evidence and interface notes. Reopen an archived review when a material change, additional evidence, new observation or released capability warrants it. Registry head advancement alone leaves an accepted review applicable at its original pin.
4. Group recurring findings in the existing queue. Record the proposal or journey, what the reviewer needed, what production established, what remained difficult or unavailable, and the smallest reusable change with a practical acceptance check.

The development scheduler performs discovery only. It exits quietly on unchanged input and leaves changed observations available in its local state and log for the next review run. Use the same state and archive when resuming after a missed run.
