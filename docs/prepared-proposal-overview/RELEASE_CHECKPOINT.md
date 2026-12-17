# Prepared proposal overview release checkpoint

The [product evaluation checkpoint](evaluation/README.md) follows this frozen qualification. It includes the Firefox host save, the mobile overview changes and the current draft PRs. The package identities and earlier observations below describe this historical qualification.

The local candidate pairs a generic Nexus overview with the Inspector proposal view and a bounded Reviewer service that starts paused. It serves certified prepared facts for Membership, Merge, Split, subnet configuration, API Boundary, Firewall and Administration. InstallCode is recognised without a prepared analysis. The [capability matrix and journey evidence](README.md#capability-matrix) cover the unsupported, incomplete and unavailable paths.

## Frozen packages

| Module | Source revision | Tree |
| --- | --- | --- |
| Reviewer | `1174e313ba8627b6414d08f224d0df2975337cf0` | `196f5bf01d3ecbbdf9842de32a1cb6aed0810574` |
| Inspector | `c0ba9b3f4744d16d6bf4f40421daa8fd3d238b85` | `4214175544a52197ce93bbb2dd86664c97184720` |
| Network Nexus | `a16ef338247c65fb1a767b12ae155289a1ade30e` | `eca73d74acdd8c7ed38f6dc192727b4c31ebb028` |

| Module | Candidate gzip SHA-256 and bytes | Exact predecessor gzip SHA-256 and bytes |
| --- | --- | --- |
| Reviewer | `abee98d1edbc69c3e0d4ae6956a96d38346c9dc7318464a8561a6e0af04a7054` · 1,420,549 | `d56578bbf677ef2fb08381f230df8e7e813060385ab5afd550a1ba8b869aad88` · 1,331,230 |
| Inspector | `b83cc6861a8162250b56eeabf9836dcb409d383832b04736b391c9d9d949e201` · 1,293,593 | `69a3bc90e8081d6145c50e2742694c7648e07df4cd79353dd4406f84058cdb99` · 873,553 |
| Network Nexus | `ecabeda3cf3bcefc29492657cd50c0b9bedaa844521ccb8a02b0dbd5981df459` · 453,483 | `16e65b2633e3b8b63b8e2956e4febfcb00f2f7d8c0459f0273d6a37a43055129` · 453,378 |

The local archive `.local/prepared-scope-label/prepared-proposal-overview-wasm.tar.gz` has SHA-256 `9a0da22f9e9cbce0889db889610b2868238bf320fe18e213ab6bda54aed4fd1b`. Its manifest and checksum ledger give the raw and compressed sizes and digests. Each gzip member decompresses to its paired raw member. The scope clarification rebuilt Inspector only. The earlier preload archive in `.local/prepared-module-preload/` retains Inspector gzip digest `53f963b86d4e7ab2b30da9d0eced22e14a885be06269555e570c81526fd04913` and its earlier evidence.

### Independent source reproduction

All three candidate modules were rebuilt from separate exports of the pinned source trees. The comparison matched all three raw Wasms and all three gzip packages byte-for-byte. The extracted Reviewer Candid also matched. The frozen archive remained intact.

Run the locked Wasm release build with Rust 1.96.0 and `CARGO_INCREMENTAL=0`. Reviewer uses `-p nexus-reviewer --features prepared-results`. Nexus uses `DFX_NETWORK=ic` and `NEXUS_HOST_CATALOGUE` pointing to `docs/examples/nns-review.json` in its source export. Inspector uses the locked web dependencies and `-p nexus-frontend` with these build variables.

```sh
DFX_NETWORK=ic
IC_WIDGET_EMBED_VIEW=inspector
IC_WIDGET_PREPARED_OVERVIEW=1
CANISTER_ID_REVIEWER=s34gv-3qaaa-aaaar-qcifa-cai
IC_WIDGET_HOST_ORIGIN=https://5i3qr-tyaaa-aaaar-qcjaq-cai.icp.net
```

The reproduction used `cargo build --locked --offline --release --target wasm32-unknown-unknown` and `gzip -n -c` with gzip 1.10's default compression level. Toolchain details, the Inspector lockfile digest and the Nexus catalogue digest are recorded under `.local/prepared-module-preload/reviewer-reproduction/` and `.local/prepared-module-preload/frontend-reproduction/`. The scope clarification's Inspector reproduction is in `.local/prepared-scope-label/inspector-reproduction.log`.

## Evidence at this checkpoint

| Check | Result |
| --- | --- |
| Overview to result, evidence, save, offline reopen and return | Composed Chromium exercised selection and focus, original evidence pins, draft retention, earlier ZIP bytes and offline reopen. Membership, Merge and Split keep their distinct map roles. |
| Cold and warm browser performance | On the current scope fixture, the deferred build with preload measured a 2,114 ms median cold overview and 4,048 ms median through immediate detail opening. Warm overview was 316 ms p95, and local reopening was 260 ms p95. The [same-source comparison](README.md#inspector-option-with-deferred-review-code) reports five cold profiles and twenty warm samples per layout under the same simulated WAN conditions. |
| Shared work and lifecycle | Independent callers read the same signed revision. Sixteen repeat result queries in the mixed workload caused zero extra source calls. Workload fixtures exercised voting closure, delayed callbacks, failed pagination, retained evidence and restart. |
| Delivery and rollback | The frozen packages passed certified asset delivery and framing on a disposable gateway. Reverse rollback restored all three exact predecessor identities. Re-upgrading Reviewer recovered a paused prepared result with its original bytes. |
| Accessibility and human comprehension | Keyboard, reflow and automated Orca speech checks are recorded. The [facilitated session](SESSION.md) is ready. The proposed four-of-five comprehension target within 60 seconds awaits human participants. |
| Production service | Mainnet discovery coverage, first-use latency and pilot accounting remain unmeasured. |

The workloads, browser conditions and evidence locations are in the [journey record](README.md#acceptance-status), [timing comparison](README.md#inspector-option-with-deferred-review-code) and [operating policy](OPERATING_POLICY.md).

### Local source verification

The source checks ran on IC Widgets `6883a386056b6cb86363b713700c93292c041843` (tree `eaa39f87b75f28b54cd86d820852adddb696eefa`) and the frozen Nexus revision above. Only documentation differs between that IC Widgets checkout and the preceding preload Inspector source. The scope clarification has separate browser and frozen-package checks below.

- IC Widgets passed 102 web tests and 74 Rust tests. Formatting, native and Wasm Clippy with warnings denied, and the checked-in Reviewer JavaScript bindings also passed. The standard workspace invocation left 49 fixture-dependent tests ignored, including the 24 opt-in prepared service tests.
- Network Nexus passed 21 JavaScript tests and all three descriptor certificate tests. The Rust workspace command passed and reported zero tests.
- The exact-package Chromium rehearsal matched all eight prior view definitions, reopened the saved Firewall selection and preserved all 1,028 bytes of the custom dashboard. In the same rehearsal, the certified Tracker served nine verified assets, exposed its seven configured subjects and returned to the retained overview iframe. Tracker queries were blocked to keep the rehearsal local, so live balances remained outside this run. Reverse rollback restored all three predecessors.
- Four more opt-in runs used the frozen Reviewer. A failed list continuation preserved accepted bytes and later hydrated the omitted payload on recovery. Closure or execution during capture withheld a late result and kept a sibling result byte-identical. After eviction, Chromium verified a visible refusal to open the retired result and byte-identical offline reopening from the last complete response.

The fresh logs and tested source identities are in `.local/prepared-module-preload/source-qualification/`. These are local executions. The hosted workflow and the remaining opt-in fixture suites were outside this verification run.

The disposable eviction test also replayed the same signed catalogue and result after advancing the Chromium clock by two minutes. Both were refused as current without source work. The previously accepted case still reopened offline as a historical snapshot and exported the original certified bytes. The command-line verifier independently rejected an expired current read and authenticated the historical read with the original root, while rejecting modified bytes, a wrong canister and a wrong root. Logs are in `.local/prepared-module-preload/certificate-age/`.

The frozen Reviewer and Chromium also exercised six independently hydrated lifecycle cases. Executed, Rejected, Failed and Adopted stayed distinct from the observed voting window. Two open Membership proposals with missing reward status or deadline remained visible with unverified voting windows. The catalogue offered no result for those cases or for the recognised-only, unsupported and unverified instructions in the same fixture. See `.local/prepared-module-preload/lifecycle-qualification/catalogue-browser.log`.

The current Inspector explains the public discovery scope above the status and calls out the exclusion of reward-ineligible proposals. The browser fixture retained both open proposals with incomplete voting information and excluded the explicitly reward-ineligible proposal. The exact certified Inspector displayed that scope in the composed Nexus view and passed reverse rollback. All 102 web tests passed. The release logs, including the simulated WAN run, are in `.local/prepared-scope-label/`.

Two independent Chromium profiles dispatched concurrent queries for the same certified Membership revision. Both verified identical snapshot bytes and left the source-call and admitted-job counts unchanged. The first profile reopened its own summary, local vote, custom attribution and ZIP. The second opened its own retained case with a blank summary, Pending vote, default attribution and no prepared ZIPs. See `.local/prepared-scope-label/concurrent-reads/browser.log`.

A Chromium fixture held a new Membership result query while the reviewer opened the retained case through Saved reviews and edited its summary. The saved heading received focus on entry. After the certified query settled, the draft kept focus and the historical marker, original Registry pin, map and exact earlier ZIP bytes remained intact. The frozen Reviewer recorded no new source calls or jobs. See `.local/prepared-scope-label/saved-selection-race/browser.log`.

### Prepared service acceptance suite

On IC Widgets `06917965ae141958c9057957ebc65c9cb389e945` and the pinned Nexus revision, all 25 headless-compatible prepared fixture tests and all 102 web tests passed. The source-override cases used a disposable Reviewer build. The pilot, canonical source, upgrade and certified delivery cases used the frozen Reviewer and, where applicable, the frozen Inspector and Nexus. The suite exercised every supported family, pagination and omitted payloads, voting closure during capture, negative dependency refresh, capacity reuse, the pilot deadline and accounting, and reverse rollback. The separate Orca speech rehearsal and optional Tracker asset rehearsal remain recorded above.

In the upgrade tests, draining before module replacement produced no callback errors. The deliberate undrained upgrade reproduced callback and cleanup traps, then recovered the earlier signed result and outstanding reservation. The exact-package rehearsal restored all three predecessors and recovered the paused prepared result on re-upgrade. These tests use PocketIC. Mainnet operation and hosted verification remain open.

The test inputs and logs are in `.local/prepared-scope-label/acceptance-suite/`. With the recorded fixture and release directories and the Chromium settings from the browser rehearsal, run:

```sh
cargo test --offline --locked -p nexus-reviewer --features prepared-spike \
  --test prepared_spike -- --ignored --nocapture --test-threads=2 \
  --skip prepared_pilot_browser_checks_nexus_screen_reader_speech
```

### Firefox compatibility

Firefox 151 at 390 pixels opened the certified Membership result in Nexus, preserved focus and retained the review. It prepared the ZIP, but saving it from the embedded widget failed. A separate disposable probe reproduced the failure without the application. Firefox logged a `frame-src` violation for the widget’s `blob:` URL and wrote no file. With the same iframe sandbox and no parent CSP in the probe, Firefox saved the file. The host fixture restricts `frame-src` to the Inspector test origin. The frozen Nexus package uses `frame-src https://*.icp.net`, with a separate exact-origin widget handshake. No framing or sandbox settings changed.

The direct Firefox widget fixture passed Membership, multi-subnet Membership, Split, Merge and configuration checks, including the family-specific map and ZIP comparisons. Firefox also passed the separate-profile and delayed-response test against the frozen Reviewer. The original saved Registry pin, map, edited summary, focus and ZIP bytes stayed intact. The Chromium control passed as well. The Firefox automation does not include assistive technology.

The exact frozen Nexus and Inspector assets reproduced the Firefox block after certificate-v2 verification on the disposable gateway. The test loaded the certified assets and policies at their production origins with mainnet requests blocked. It tried the same disposable content from the approved iframe and the direct Inspector document. The host recorded a `frame-src` violation for `blob` in the iframe. The direct document saved all 55 probe bytes. Firefox also preserved the earlier dashboard’s 1,028 bytes across the upgrade rehearsal, and reverse rollback restored the exact predecessors. Run the ignored `prepared_release_packages_use_canonical_sources_and_approved_framing` test with `PREPARED_BROWSER=firefox` to reproduce.

With clipboard writes deliberately denied, the composed Chromium and Firefox fixtures both selected the full current Markdown in the read-only manual-copy field. The selection included the edited reviewer summary and a separate Pending vote. Chromium verified that the selected text matched `review.md` from its downloaded ZIP byte-for-byte. Firefox reached the same copy and preparation actions before the known ZIP download block. The copy fallback covers the Markdown text. Package and map downloads in the embedded Firefox view remain open. Logs are in `.local/prepared-scope-label/firefox/`.

A local prototype transferred bounded example bytes from the expected widget window and origin. An explicit save action in the host downloaded those bytes with the original framing policy. That prototype is outside the frozen candidate. Adding a generic host save capability would require a separate boundary decision and qualification. The paired browser runs and probes are in `.local/prepared-scope-label/firefox/`. Set `PREPARED_BROWSER=firefox` for the prepared browser fixture and, if needed, `FIREFOX_EXECUTABLE`.

### Legacy Reviewer compatibility

The frozen Reviewer interface was extracted again and checked as a subtype of its exact installed predecessor, the maintained Reviewer interface and the prepared-results extension. The five opt-in batch and editor tests passed against the frozen candidate on PocketIC. Fixture coverage included public work limits, stale proposal and caller-scope rejection, ordinary Membership capture, and Split evidence at an exact pin with terminal before-state withheld. Chromium exported the Membership PNG and ZIP, matched the direct PNG to its ZIP entry and reopened the same ZIP with zero additional fixture requests. The two performance comparisons in the batch suite use historical reference packages and fixed test inputs.

The historical Registry 66,013 voting detail also passed on the frozen Reviewer. A test-only source-override build passed the committed historical Membership and Boundary replay, public-session isolation, shared Activity discovery, and the Boundary lifecycle short-circuit checks. The historical test also verified that the frozen production candidate rejects fixture source overrides.

The maintained M0, M1 and M2 compatibility suites passed all ten opt-in tests on PocketIC. Canonical-source cases used the frozen Reviewer. Cases requiring source overrides used the test-only Reviewer with prepared results enabled. The run verified the pinned upstream Governance and Registry fixture hashes, the vendored interface ledger, 25 exact API replies and receipts, and 31 review-case manifests. It exercised the cross-subnet reply limits, legacy Registry and Governance upgrades, expiry during an outstanding callback, recovery from a deployed checkpoint, and immutable scoped reports across upgrade. Logs and input hashes are under `.local/prepared-module-preload/maintained-compatibility/`.

An older rollback test requires an identical collector report across the upgrade. Running it with the prepared package exposed a single changed field, total allocated stable pages. The exact installed-predecessor rehearsal now checks that field against management memory usage and compares every other collector and Registry field unchanged. The collector stayed disabled throughout. Stable allocation was 257 pages before the upgrade and 513 after both the upgrade and rollback. The 256-page increase equals the 16 MiB growth provision in the reserve model. The exact package rehearsal also passed certified delivery, framing, dashboard reopening and reverse rollback.

Logs and frozen input hashes are under `.local/prepared-module-preload/legacy-compatibility/`. The earlier portable handoff contains the preload Inspector and predates these supplementary tests. The Reviewer and Nexus packages and all rollback packages carry forward.

### Historical result and publication replay

Chromium replayed the retained cases at 1,280 and 390 pixels. The replay ran the current review source with local fixtures. The certified delivery rehearsal above exercised the frozen packages separately.

| Case | Verified result |
| --- | --- |
| Merge #145487, Registry 67,096 | The projected hosting map used the same 13 registered members as destination pae4o. The separately labelled qj5wi source map retained its 13 registered members. All three PNGs matched their ZIP entries, and the manifest bound each role to its roster digest, basis and original case. The earlier production ZIP reopened byte-for-byte. Delayed inspection left the retained map roles and draft owned by the saved case. |
| Split #145276, Registry 66,961 | Both projected 13-member results used the accepted 26-member projected parent while the observed 13-member parent remained distinct. Direct PNGs matched the ZIP and bulk preparation returned the exact individual ZIP. The original case identity and saved revision survived reopening. Focus and Return in Nexus kept the frames mounted, with zero source requests. |

The Merge replay used the recorded 67,096 evidence and its eleven observed ranges and ten overlaps. The later 67,128 observation remains narrower. The supplied 67,210 input-roster images are design references. The replay did not authenticate the underlying 67,210 evidence or establish current Registry state. Full topology distributions remain unavailable in the 67,096 case.

The browser logs and generated packages are in `.local/prepared-module-preload/historical-profile-checks/`. The Merge check used predecessor ZIP SHA-256 `7b6bfa7109d59b7edad11cce097c90df75e7f6346464b22e283f3a3762782f19`. The Split check imported portable evidence SHA-256 `7ad849483f4c6bfdbb4d05bbcf9b5973ad30a6a7f9ec8ce13903d88481a4b5f2`.

## Production funding gates

Read-only observations from 11 December 2026, 07:33:07–07:33:28 UTC, matched the preceding certified module identities, controller sets and placements for all eight canisters. Management settings matched for the three targets, and each had zero reserved cycles. The subnet records observed at Registry 67,220 retained their prior mutation versions. The new sample and calculation are in `.local/prepared-scope-label/readiness-20261211-073307/`. The 06:29 UTC sample remains in `.local/prepared-module-preload/readiness-20261211-0629/`.

| Target | Liquid cycles | Base installation reserve | Seven-day buffer | Surplus or shortfall with buffer |
| --- | ---: | ---: | ---: | ---: |
| Reviewer | 2,328,496,890,790 | 2,303,753,323,534 | 108,897,154,618 | −84,153,587,362 |
| Inspector | 648,728,573,927 | 642,783,300,196 | 6,804,843,213 | −859,569,482 |
| Network Nexus | 2,211,268,901,185 | 1,674,106,037,206 | 16,680,540,884 | +520,482,323,095 |

The base reserve covers both full installation prepayments, freezing reserve, fourteen additional idle days, applicable floors and conservative module and stable-memory growth. Both sampled subnets were below the reservation threshold. Refresh balances, tariffs, settings, placement and installed identities before a release decision. [ICP cycle costs](https://docs.internetcomputer.org/references/cycle-costs/), [ICP resource limits](https://docs.internetcomputer.org/references/resource-limits/)

Reviewer’s sampled installation gate with buffer is 2,412,650,478,152 cycles. After subtracting the full candidate prepayment of 784,628,461,539 cycles, the conservative remaining reserve is 1,628,022,016,613 cycles. It retains rollback, freezing, fourteen idle days, the seven-day buffer and the public-service floor. The minimum separately authorised pilot allowance is 100 billion cycles. The maximum is 500 billion cycles for up to two hours. At the sampled assumptions, budgeting for both installation and that operating allowance before a maximum installation debit would require 2,512,650,478,152 cycles for a minimum pilot or 2,912,650,478,152 for the full allowance. At this sample the minimum pilot and buffered installation together would be short by 184,153,587,362 cycles. The shortfall for the full pilot allowance would be 584,153,587,362 cycles. Recalculate at activation from settled management observations, allowing for actual growth already reflected in idle burn. Clamp the pilot to the lower of authorised allowance and available operating headroom.

## Release sequence

1. After authorisation and a passing fresh preflight, pause and drain Reviewer, upgrade using the frozen candidate, restart it with scheduling paused, and verify its installed digest, settings, certification, accepted evidence and rollback reserve.
2. Refresh each remaining gate before upgrading Inspector and then Nexus. Confirm certified delivery, exact-origin framing, overview and expert workflows, saved dashboards and bindings, and rollback headroom after each upgrade.
3. At the separate activation decision, establish the certified catalogue and resource baseline, then start only the authorised bounded pilot. Check lifecycle freshness, foreground admission, source accounting and reserve throughout the attended run. Stop admission on the time or allowance limit or a material gate failure.
4. On a material release failure, establish actual installed state before retrying. Pause admission and restore only changed components with the certified predecessor identities in reverse order. Use the Reviewer drain procedure, verify settlement and check retained workflows after rollback.

This checkpoint records local evidence and read-only production observations. The production installation gate fails for two targets, and the human comprehension benchmark and live pilot remain open.
