# Active review and saved-case navigation candidate

This candidate resumes the consolidation programme after the [PR #24 task-only walkthrough](https://github.com/aodl/IC_Widgets/blob/990815d6ae39a6430f40c5035bb81cfac69fdf06/publication-pr24/verification/task-only-walkthrough.md). That walkthrough reached the correct Markdown and PNG, while the live search and saved review competed for attention and the report appeared after the operational list.

- Saved reviews and Capture queue are separate controls. Retaining a case updates an already-open chooser.
- A saved comparison opens in one active editor with its original Registry pin, ordered proposal identities and selected step. The live editor is suspended. Return to live review restores the latest connected selection.
- The Map follows the accepted saved comparison where the composition supports its scope. Captured diagnostics clear the map rather than leaving a scene for an unrelated live proposal. Connected Performance waits for a live selection while a saved case is active.
- Saved and live draft stores retain their established case and comparison keys. Expired editor closures cannot copy or download after the context switches.
- Public interfaces, accepted evidence, stored-case schemas and package formats are unchanged. Effective-evidence wording, lifecycle routing and host port ordering remain separate.

Only Inspector and Standalone change. Build with the repository frontend script and the reviewer and host identities recorded in the manifest. For Inspector set `IC_WIDGET_EMBED_VIEW=inspector` and `IC_WIDGET_HOST_ORIGIN`; for Standalone set `IC_WIDGET_FIREWALL_HOST_ORIGIN`. Use `DFX_NETWORK=ic` for the asset build. The package archive includes the exact PR #24 predecessors for reversal. A future production release requires fresh operational gates and separate authorisation.

- [Candidate PR](https://github.com/aodl/IC_Widgets/pull/25)
- [Exact package manifest](manifest.json)
- [Exact Inspector then Standalone upgrade and reverse rollback](rehearsal.log)
- [Composed Boundary browser regression](composition.json)
- [Capture and saved-case browser regression](capture-browser.json)
