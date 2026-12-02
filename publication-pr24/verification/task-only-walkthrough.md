# PR #24 task-only reviewer walkthrough

Task: prepare a review for the retained #145102 comparison, add a short conclusion and obtain the complete Markdown and its matching map. The browser was given the retained portable case as its input, with no preloaded case, profile, vote or draft. The walkthrough used the visible application and its accessibility text. No control sequence was supplied for the first run. Codex navigated the first run and repeated the discovered route in a separate fresh context at 390 pixels. This was a browser walkthrough, with no independent human participant.

The browser served the exact Standalone document and content-addressed assets extracted during the package rehearsal for source revision 457d4a282ed32d8adb84db8e43bfef69bbb1d1db. Asset hashes were verified on delivery. Clipboard readback used the native browser API. Source requests were blocked, and none were attempted.

## Observations

- The opening screen prioritises a live Proposal ID form. The route for the retained comparison is a collapsed “Capture queue and saved reviews” group, which also contains unrelated queue and batch actions. Import and “Open historical review” are separately visible actions.
- Once imported, #145102 and original Registry 66,344 are visible in the saved row and editor context. The fresh profile leaves vote, summary and attribution blank. The live review form remains above the historical editor, so the two modes are still visually competing. The historical editor renders a literal “null” before the record-publication section.
- “Reviewer summary” is the control that becomes TLDR in the preview and Markdown. The unambiguous Copy Markdown, Download map PNG and Download review package actions are grouped beside it. Publication preparation remains in its own collapsed group.
- Importing the portable case alone does not import its separate assignment-check evidence. The walkthrough export therefore correctly kept the unresolved incoming-assignment qualification. The earlier review artifact includes a distinct retained assignment observation. Adding that observation's supported affirmative finding belongs to the effective-evidence slice.
- The task completed at 1280 and 390 CSS pixels. Clipboard Markdown matched the ZIP's review.md byte-for-byte. Each direct PNG matched the ZIP member and manifest hash, and both runs used proposal #145102, Registry 66,344 and publication revision subnet-membership/1. Neither viewport had document-level horizontal overflow. The four principal pieces of friction were locating the collapsed saved-review route, queue clutter, competing live and historical contexts, and the literal null. No publication or export correctness defect was observed.

[Recorded steps, hashes and viewport measurements](task-only-walkthrough.json)

## Release recommendation

Ready for separately authorised Inspector then Standalone installation, subject to fresh read-only preflight under the existing reserve policy. The approved exact Wasm packages and reverse rollback rehearsal remain applicable. No runtime edit, rebuild or production change was made for this walkthrough. Keep the active-review and effective-evidence work in their planned separate slices.
