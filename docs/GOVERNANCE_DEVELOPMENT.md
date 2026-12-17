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
| 2 | Make Subnet Details directly usable | Package A production walkthrough showed the connected node card reuses sufficient supplied evidence. [PR #49](https://github.com/aodl/IC_Widgets/pull/49) adds direct entry and keeps supplied subnet input. The frozen Subnet Details-only package passed exact disposable upgrade and rollback. The [release gate](https://github.com/aodl/IC_Widgets/tree/2aefdf2363e85d63ac52d294b7588eb94bbeb75e/docs/composability/direct-subnet-release) was short by 292,251,405,736 cycles on 17 December. Funding and installation require a separate decision. |
| 3 | Reuse decentralisation analysis in subnet and Membership views | [PR #50](https://github.com/aodl/IC_Widgets/pull/50) reuses Membership topology analysis for the current registered roster. [PR #54](https://github.com/aodl/IC_Widgets/pull/54) qualifies that work against Package B on a separate branch. Keep registered-provider counts distinct from documented associations. |
| 4 | Investigate full native operator dependency coverage | Proposals 145700, 145701 and 145702 motivate complete NodeRecord evidence. [PR #52](https://github.com/aodl/IC_Widgets/pull/52) measures certified Registry history and identifies the trust and resource limits of the upstream archive. Keep negative findings unresolved pending a recent authenticated complete checkpoint with a bounded suffix, or a native versioned absence proof. |
| 5 | Explain migration-control proposals in the existing specialist | The [live review of 145703](proposal-reviews/145703/2026-12-17/evidence-and-ux.md) exposed the missing interpretation. [PR #51](https://github.com/aodl/IC_Widgets/pull/51) explains the pause and resumption instructions and preserves the limits on current intake and individual migration evidence. The desktop and mobile browser replays passed. This is a separate frontend increment after the frozen Package B release. |
| 6 | Qualify finite sustained preparation | Production preparation stays paused. [PR #48](https://github.com/aodl/IC_Widgets/pull/48) completed the 34-node rehearsal on the exact Package A and Package B Reviewers through repeated maintenance, voting closure, signed pause and settlement. The [Package B evidence](https://github.com/aodl/IC_Widgets/blob/39f38e0c29e4942e93be0d2a32b8e71e8618c54b/sustained-preparation-pilot-20261213/qualification/PACKAGE-B-ALIGNMENT.md) and updated planning balance support a separate activation decision after installation and a fresh reserve gate. |
| 7 | Explain targeted API Boundary version changes | The [live review of 145747](proposal-reviews/145747/2026-12-17/evidence-and-ux.md) reached an instruction-only view. [PR #53](https://github.com/aodl/IC_Widgets/pull/53) displays the affected nodes, requested version and observed voting eligibility in the existing specialist without another source call. Registry prerequisites and configured outcomes remain qualified where no evidence was acquired. Keep running software and release code review separate. |

Recent Cloud Engine software rollouts 145709, 145716 and 145748 use a distinct executable whose review is primarily code-oriented. They do not create a subnet operations development item. Group repeated examples under their existing capability instead of making one issue per proposal.

## Review changed proposals

Read the saved leads when resuming a review session. Add `--since` with the ISO 8601 cutoff from your last handled observation to focus on changes made after that time. Omit it to see all changed leads still in the bounded monitor state.

```sh
python3 scripts/governance-development-monitor.py \
  --state .local/governance-monitor/state.json --review-leads \
  --since 2026-12-17T00:00:00Z
```

This reads the last successful Governance observation and the [review archive](proposal-reviews/README.md) locally. It makes zero source queries and leaves the state and schedule untouched. Leads present in the last accepting-votes scan come first, ordered by observed deadline. A missing listing row does not confirm closure. Rows whose lifecycle needs checking are marked, and unchanged baseline proposals without a tracked change are listed separately. The observation timestamp indicates how old these findings are. An existing draft path lets you compare revisions before deciding whether another review is useful.

Decision, execution and voting eligibility are separate. Give newly observed relevant proposals accepting votes priority. Classify by the executable, excluding proposals whose substantive review requires auditing source, security or a software implementation. A missed proposal can still expose a capability gap. Record the observation gap and any historical evidence that could actually be recovered.

1. Begin in production Network Nexus. Try to discover and open the proposal using the controls available to an ordinary visitor. Observe whether the result, material findings and limitations are clear, and try the relevant maps, comparisons and export. Record manual steps, unnecessary requests, waits and where the journey stops. Attribute any subsequent investigation separately. Disposable runs can qualify a fix and belong in the development evidence.
2. Draft a concise neutral forum review. Lead with what changes and why it matters. For topology, lead with the resulting subnet or subnets and their decentralisation characteristics. State verified findings, contradictions and material unknowns explicitly. Retain old and new value markup, link to the proposal and supporting sources, keep **Vote: PENDING**, and omit the TLDR by default. Avoid semicolons and long dashes. Keep external posting and voting with the human reviewer.
3. Archive the draft, original exports or stable case references, and separate evidence and interface notes. Reopen an archived review when a material change, additional evidence, new observation or released capability warrants it. Registry head advancement alone leaves an accepted review applicable at its original pin.
4. Group recurring findings in the existing queue. Record the proposal or journey, what the reviewer needed, what production established, what remained difficult or unavailable, and the smallest reusable change with a practical acceptance check.

The development scheduler performs discovery only. It exits quietly on unchanged input. Later quiet runs retain recent change timestamps for the next reviewer. Tests cover successive discovery runs, a missed proposal, an unchanged run, durable prior leads, archive references and reading the handoff without a source call.
