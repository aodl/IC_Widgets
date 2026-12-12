# Third attended prepared-results pilot

This packet records the separately authorised rollout and its attended production pilot. The exact package sources and gzip and raw checksums remain in the [frozen qualification manifest](https://github.com/aodl/IC_Widgets/blob/cd5c1c246417f10e3dd92033caac6fa92520091e/prepared-eligible-admission-20261212/manifest.json). The prior two pilot records are preserved.

The live application is [Network Nexus](https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net/). Review output generated for this rehearsal stays browser-local. This operational packet records technical evidence and measurements.

## Production installation

| Component | UTC install response | Certified installed gzip SHA-256 | Installation-window debit |
| --- | --- | --- | ---: |
| Reviewer | 09:57:50.843 | `869b1b3da8d79959850c91e0dbfbf31052204645f074348f5100487cfda48cca` | 63,678,649,508 cycles |
| Inspector | 10:00:01.416 | `39748e61cc59a9ee2e0560fbba5d61aee7f2231765ae5cd5e5cfcc7f2f539f24` | 6,804,241,322 cycles |

Reviewer was paused, stopped and drained before replacement, and restarted paused. Its Registry and legacy collector checkpoints remained unchanged. Stable allocation was 184,614,912 bytes before and after replacement. Inspector was funded with 11,807,145,354 cycles, costing 0.01059151 ICP including the fee. The funded Inspector gate passed before dispatch. Its installed version served certified production routes with the expected Nexus frame ancestor. The disposable rehearsal installed the exact production predecessor, upgraded and restored the exact predecessor, verifying certification, framing, expected wording and settings in all three phases. [Reviewer observations](verification/reviewer-installation.json) · [Inspector observations](verification/inspector-installation.json) · [Disposable exact pair](verification/inspector-pair.log)

## Certified activation

The one attended window opened at **10:01:24.145 UTC** on 12 December. The automatic deadline is **12:01:24.145 UTC**. The pilot retains **500 billion** accounted cycles, **250 billion** per reservation, eight preparation slots, and the existing UTC-day ceiling. At activation the catalogue showed the first discovery job in flight. Retained list entries at that time still described the preceding pilot's scan.

Reviewer received **82,384,097,380 cycles** specifically for the foreground-safe pilot gate, at a cost of **0.07332380 ICP** including the fee. The gate was **3,154,682,284,484 liquid cycles**, with **6,952,419,198 cycles** of observed pre-activation margin. Both top-ups cost **0.08391531 ICP** including fees. [Certified activation](pilot/activation.json) · [Protected gate](pilot/activation-gate.json) · [Reviewer funding](verification/reviewer-pilot-funding.json)

The first new certified scan was incomplete. Its list calls timed out before returning any proposal rows, and the active preparation list was empty. This observation has zero observed proposals and therefore cannot establish the eligible proposal mix or result coverage. [First fresh discovery](pilot/first-discovery.json)

## Settled result

**The third pilot produced zero certified prepared results.** At 10:04:32.081 UTC, a certified observation confirmed preparation paused, 187.935 seconds after activation. The final read at 10:07:07.770 UTC confirmed the same pause. The three committed source scans were incomplete and each recorded zero proposals observed. The first scan recorded its incomplete outcome 5.714 seconds after activation and was first read from the certified catalogue at 10:01:43.354 UTC. The fourth scheduled attempt yielded to ordinary foreground work after acquiring reply bytes and did not commit a discovery result. Across the window, the scheduler recorded ten calls, 88,431 reply bytes, eight `list_proposals` call deadline rejects, one foreground yield, zero whole-job deadline failures and zero other source rejects. These failures were on the three-second listing path. There was no admitted background proposal to exercise the five-second individual Governance method or prepare pinned Registry evidence. Coverage counters reported no deferred, excluded or hydration-failed proposals in these scans because they established no proposal rows.

The separate foreground Activity path completed voting pagination at Registry 67,261 in 38.260 seconds. It identified two open Membership proposals, #145679 and #145680, with cross-proposal search explicitly incomplete. A browser review of #145679 showed its first review rendering after 24.620 seconds, subsequently passed final verification, retained accepted evidence and returned to the overview. The result showed a projected seven-member committee after one replacement. It checked the target subnet and disclosed that incoming assignments in the other 125 listed subnets were outside the check. The local ZIP contained the Markdown and PNG and recorded Vote Pending. No governance review was posted. The first foreground attempt reported contention. Its browser harness used an outdated retry label, and the corrected ordinary interaction succeeded. These observations describe the on-demand path. Prepared cache reuse, prepared map and publication parity, Registry refresh, deadline changes, closure and retirement remain supported by disposable qualification only.

The live reserve check paused during the second foreground discovery. It compared gross liquid balance of **2,940,018,561,630 cycles** with the full instantaneous buffered threshold, counting the full foreground provision while a temporary foreground call prepayment was outstanding. This made the check report a **212,078,175,436-cycle** gap. The balance rebounded by **218,255,296,216 cycles** by the next resource observation. The full protected operating and rollback floor stayed covered in the observed samples. The rebound distinguishes the transient low balance from settled consumption. The pilot stayed paused after that conservative stop.

| Settled metric | Observation |
| --- | ---: |
| Pilot-accounted cycles | 2,553,825,654 |
| Scheduled jobs' observed cycle decrease | 553,825,654 |
| Actual activation-to-settlement liquid decrease, including foreground and idle | 3,418,537,213 |
| Peak temporary batch prepayment in persisted telemetry, already present at activation | 220,228,576,612 |
| Settled Reviewer liquid cycles | 3,158,216,166,469 |
| Reviewer margin above protected operating and rollback reserve | 1,529,830,870,277 |
| Inspector margin above protected operating and rollback reserve | 299,195,569,038 |
| Reviewer stable allocation before and after | 184,614,912 bytes |
| Reviewer reserved cycles after | 0 |

The legacy collector remained disabled with the same checkpoint, and Reviewer and Inspector retained the authorised installed identities. Nexus retained its installed identity and the Standalone routes remained certified. No settings, controllers, other packages, votes or PR ancestry were changed.

Keep production preparation paused. The observed costs cover a short failed discovery workload and cannot establish cycles per useful result or support a continuous operating cadence. The next bounded qualification should measure the first pending and voting `list_proposals` pages separately against representative source latency, then choose the smallest reliable listing adjustment. Keep existing capacity and accounting limits. A later attended monitor should track in-flight foreground prepayments against the provision already funded and check reserve sufficiency when calls settle, with the protected floor enforced throughout.

[Settled measurements](pilot/settled-summary.json) · [Certified samples](pilot/certified-observations.jsonl) · [Final certified pause](pilot/final-certified-catalogue.json) · [Resource observations](pilot/reserve-observations.jsonl) · [Final buffered gates](pilot/final-resource-gates.json) · [Foreground package digest check](pilot/foreground-package-check.json) · [PR ancestry](verification/pr-ancestry.json)
