# Bounded scheduled development

The editorial job remains separate. It discovers genuine Governance proposals, visits production Nexus through restricted browser routes, and archives draft reviews. The development dispatcher takes a finite ready item from a project-controlled queue. Raw proposal content and archived model output do not become commands or grant permissions.

The 21:56 UTC cron qualification used the observed difficulty of scanning 146 registered subnet principals. The empty queue exited without a worker, the ready item started one short-lived worker and produced [draft PR #57](https://github.com/aodl/IC_Widgets/pull/57). The repeated queue exited without a second worker. The job used a separate sparse checkout, confined changes to three declared paths and passed syntax and whitespace checks. The PR remains subject to hosted tests, browser qualification and independent release gates. [Cron transcript](qualification.log) · [Persisted revision and receipt](observations.json)

Run `python3 scripts/governance-development-dispatch.py --queue /path/to/queue.json --state /path/to/observations.json` from the development checkout. A ready item pins a base revision and branch, exact paths, short objective, acceptance criteria, live evidence link and draft PR title. Keep item IDs stable across repeated observations or attempts. A blocked or interrupted receipt needs reconciliation before a deliberate retry. The checkout lock prevents overlap. The text-only worker has no shell or browser tools, and the wrapper publishes only the isolated code draft.

A separate repository closeout item uses `kind: qualified-merge` with an exact PR number and head SHA. It waits quietly for hosted success and merges the pinned revision to main without involving a model. Use it for an independently verified closeout. It does not install a canister or fund an operation. Canister installation, rollback or pilot activation continue through the existing operating runbooks, authenticated observations and funding controls.

The host runs the dispatcher at minute 37 every six hours. It is easy to steer by editing the small local queue, marking an item as held, or commenting out its single cron entry. Deployment authority and the phase allowance remain separate from this working queue.

## Qualified source closeout

At 22:03 UTC the scheduled dispatcher merged the already deployed combined subnet source only after the exact reviewed head and all three hosted checks passed. GitHub recorded merge `ccb2ba950a86bf3eaf92871aeca5bff83c304db8`. The merge ran without a model invocation. The 22:01 attempt produced no merge while GitHub checks were still pending. The host also exhausted its workspace disk around this time. Removing regenerable Rust intermediates restored space for the bounded retry. [Exact source PR](https://github.com/aodl/IC_Widgets/pull/55) · [Recorded receipt](observations.json)

The second closeout ran at 22:10 UTC. It independently checked the Inspector source head and six passing hosted jobs, then merged #53 as `714c2330e3dd3f180e244aaf3421a2fec64c53e9`. Both releases kept their original installed hashes and exact rollback records. [Inspector source PR](https://github.com/aodl/IC_Widgets/pull/53)

## Subnet filter browser check

The exact scheduled draft `9c79d9c57259a8b90d0843da1525d9eb67e489af` passed five filter unit tests and Chromium walkthroughs at 1440 and 390 pixels. The browser bundled the draft's Subnet Details component with the existing form and a fixed two-item Reviewer response. Typing a filter, trying a missing value, pressing Enter and clearing the filter kept the applied principal and Registry pin. The fixture saw one directory request and one snapshot request only after pressing Load subnet. This is browser fixture evidence. Deploying a new certified asset remains separate from this check. [Desktop](filter-1440.png) · [390 pixels](filter-390.png) · [Draft](https://github.com/aodl/IC_Widgets/pull/57)
