# Proposed closeout for the installed release

The evidence branch holds operational changes. The reviewed runtime PRs retain their source heads and frozen artifacts. Reviewer remains at gzip `9ad558b70333d5afd940b1b74dfd0ec1e9a94e2cab9a92234602cac048a26c1e`, built from `e175c0db0a4b657d52a951fa6c346461170a44d8` with source tree `67decb4c5c9c542f5ac1c1ed881e876fbd09c9d8`. This source is an ancestor of the reviewed #37 head. The exact frozen Reviewer rollback is `869b1b3da8d79959850c91e0dbfbf31052204645f074348f5100487cfda48cca`. Preserve all previously recorded component predecessors and caps. [Reviewer package manifest](https://github.com/aodl/IC_Widgets/blob/2d0c14894135d9c820e76810b7c5e24b81b31bff/prepared-production-readiness-20261212/manifest.json) · [Current draft heads and CI](pr-ancestry.jsonl)

After separate closeout authorisation:

1. Verify the recorded draft heads, bases and runtime-source ancestry against live PRs. Review any runtime tree diff since the frozen builds, and leave any unreviewed runtime change in a separate PR.
2. Merge IC Widgets #34 into main using a merge commit. Retarget #35 to main, verify that its incremental diff and checked head match what was reviewed, then merge with a merge commit. Repeat for #36 and #37 in order. Carry the original heads and exact package manifest links into the release record. Keep dependency branches available until the child review and its links have been verified.
3. Merge Network Nexus #14 using a merge commit after confirming the exact installed host provenance and the widget compatibility evidence. Keep the independent host PR and package provenance in the release record.
4. Keep the operating packet and durable supervisor changes as operational evidence. Final closeout can link the fifth and sustained pilot records and immutable qualification manifests. Any further design, acquisition or runtime change goes through separate review.

This is a proposed merge sequence. The current pilot operation preserves the draft and runtime heads.
