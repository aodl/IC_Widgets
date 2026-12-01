# Corrected Boundary release candidate

This directory contains offline review artifacts for [IC Widgets PR #23](https://github.com/aodl/IC_Widgets/pull/23), source revision `64d056ef196fb350b40f2feeeb7395b07c702948`. Every comparison retains Registry pin 66,565 and its original calculation input and portable case digests. Publication revision `boundary-membership/3` identifies the regenerated report. The original case files and exported packages are unchanged.

| Comparison | Markdown | Matching map | Evidence package |
| --- | --- | --- | --- |
| #145096 | [Markdown](145096/review.md) | [PNG](145096/map.png) | [ZIP](145096/review.zip) |
| #145097 | [Markdown](145097/review.md) | [PNG](145097/map.png) | [ZIP](145097/review.zip) |
| Addition first, after #145096 | [Markdown](combined-0-step-1/review.md) | [PNG](combined-0-step-1/map.png) | [ZIP](combined-0-step-1/review.zip) |
| Addition first, after #145097 | [Markdown](combined-0-step-2/review.md) | [PNG](combined-0-step-2/map.png) | [ZIP](combined-0-step-2/review.zip) |
| Removal first, after #145097 | [Markdown](combined-1-step-1/review.md) | [PNG](combined-1-step-1/map.png) | [ZIP](combined-1-step-1/review.zip) |
| Removal first, after #145096 | [Markdown](combined-1-step-2/review.md) | [PNG](combined-1-step-2/map.png) | [ZIP](combined-1-step-2/review.zip) |

[All six reviews and technical evidence](six-revised-reviews.zip) · [Rendered #145096](145096/rendered.png) · [Rendered #145097](145097/rendered.png)

The six scenarios assert the strict one-third threshold and coefficient for each registered dimension in the replayed model, the rendered Markdown and the technical evidence. The PNG hashes still match the earlier published maps. The regenerated reports preserve the three pending and three incomplete cross-proposal observations. The retained Activity view had complete voting pagination but incomplete broader discovery. It provides no completed exact-case supporting cross-proposal checks. [Quantitative replay and digest proof](retained-verification.json) · [Rendered verification](rendered-verification.json)

[Affected and deferred packages with exact hashes](package-manifest.json) · [Candidate Wasm](candidate-wasm.zip) · [Exact preceding Wasm](preceding-wasm.zip)

The proposed rollout installs Reviewer, Inspector, then Standalone. Rollback reverses that order. Earlier Activity and Map modules remain installed alongside the new candidate. The optional five-component rollout uses the same verified candidate bytes for those two widgets and requires separate authorization and reserve provision for Map. The repository revision describes candidate sources while the manifest identifies which exact modules the proposal would install. Replacement inventory remains deferred under the [recorded source assessment](../verification/current-inventory.md).

[Release readiness, preflight and rehearsal](readiness.md)
