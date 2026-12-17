# Prepared review operating envelope

The frozen Reviewer candidate is suitable for an attended disposable rehearsal. Its current scheduling policy does not establish full-day production coverage for eight proposals. This packet proposes a bounded pilot for separate review and leaves activation paused.

## Per-proposal polling baseline

The baseline test installed Reviewer gzip `d6233ef5b66c142fbedd78caa06ae8a97040a46070ca2b7df87ac5e3a14208d3` on PocketIC and placed disposable fixture Wasms at the canonical Governance and Registry IDs inside that replica. The load profile started with four Membership and four Firewall proposals. It admitted another Membership proposal during the run and observed a Firewall proposal close. There were five foreground Membership reviews and sixteen result queries from two independent viewers. The test advanced virtual time in five-second steps and let admitted source work settle between steps.

| Measurement | Observed result |
| --- | --- |
| Eight prepared entries available | 45 virtual seconds |
| Warm workload | 20 virtual minutes after preparation |
| Background jobs | 120 including 9 during preparation |
| Settled background source work | 268 calls and 191,640 response bytes |
| Peak source-batch prepayment | 84,205,044,000 cycles |
| Settled worker balance decrease | 2,180,023,992 cycles |
| Accounted against the admission limit | 62,180,023,992 cycles |
| Total canister balance decrease | 5,790,632,198 cycles including foreground and other replica charges |
| Voting observations within 30 seconds | 186 of 472 samples before the overload injection |
| p95 voting observation age before overload | 85 seconds |
| Confirmed closure and active eviction | 90 virtual seconds from the fixture's closure |
| Foreground review latency | 54, 262, 66, 55 and 55 ms in the local test |
| Active result bytes at the end | 116,583 bytes |
| Allocated stable memory | 8,454,144 bytes initially and 16,842,752 bytes after warmup and at the end |

The sixteen result queries reused the same signed revision without changing the source counters. The foreground requests ran between scheduled jobs. The separate in-flight test verifies that the background job yields to an interactive retry. The mixed workload kept the result for a proposal whose Governance reply became unavailable, reported incomplete discovery while the eight entries were occupied and admitted a replacement after fresh confirmation of closure. It also published a new revision once an open proposal's Registry refresh became due.

A second run interrupted nine jobs after admission. At 901,108,947,479 accounted cycles, the next 100-billion-cycle reservation could no longer fit within the 960-billion-cycle UTC allowance. Source counters stayed fixed during a one-hour jump and the retained result remained available. The next UTC day admitted new work with 1,012,549,085 accounted cycles in the new window. Work whose settlement was fenced retained its full reservation.

The operation metrics are measurements of these fixture workloads. Production tariff, request size, open-proposal mix and availability can change the cost. The storage figures distinguish allocated stable memory from the bytes in active results.

## Baseline limits and implications

| Control | Baseline policy |
| --- | --- |
| Admission | One Reviewer source-work slot with foreground priority and a ten-second foreground retry opportunity |
| Discovery | 120 seconds after settlement, subject to capacity, source availability and the allowance |
| Lifecycle | 90 seconds after the preceding attempt or at the observed voting deadline when earlier |
| Registry evidence | Refresh eligible after 15 minutes while open, subject to the same queue and allowance |
| Background source work | Two requests in flight per batch, three-second call timeout, 384 calls and 4 MiB of replies per request |
| Background execution | Two-minute request deadline and 200 million instructions checked at source boundaries |
| Retry | Starts at 15 seconds with capped exponential delay of five minutes |
| Storage | Eight catalogue entries and 256 KiB per active result |
| Minimum balance for job admission | 150 billion liquid cycles, including the existing 50-billion-cycle floor and the full job reservation |
| UTC-day allowance | 960 billion accounted cycles. Job prepayment is 100 billion cycles. Settlement replaces its reservation with the observed decrease and a 500-million-cycle allowance |
| Pause and eviction | Controller pause fences unfinished work and keeps certified results available. A fresh confirmed closure clears the active result. Browser-retained cases and ZIPs follow their own retention rules |

The 30-second browser freshness label was met in 39.4% of the healthy-window samples. At the measured accounted rate, the 860 billion cycles available before the next full reservation would cover roughly 4.6 hours. That projection includes warmup and is a planning estimate. The fixture demonstrated the actual daily stop separately. Even with the small observed cycle burn, continuous eight-entry operation under the existing allowance is unqualified.

## Shared voting observation

The updated Reviewer checks one bounded Governance voting page every 25 seconds after settlement while it has active results. Positive voting information can update several catalogue entries at once, with the page's observation time and reply digest. A newer effective deadline can reschedule an individual expiry check. A conflicting row requests an individual check. A missing row, partial page, failed read or omitted payload leaves the accepted result available. Discovery remains bounded and reports its coverage independently.

An individual reply still confirms closure and executable identity. The original prepared snapshot and source archive retain their own observation, pin and digest. When page information ages out, the 90-second fallback resumes. Registry evidence remains eligible for refresh after 15 minutes. Admission still reserves 100 billion cycles for each job. The bounded one-page path has a 100-million-cycle settlement margin, with the 500-million-cycle margin retained for discovery and individual refreshes.

### Exact package comparison

The updated Reviewer was built from `f6d4087ca7b57bc2d6cf742604af70c72494f1aa` (tree `62377315f677292496f63a97e9c50d2567304274`). Its gzip SHA-256 is `881c7a34c2dc3517b625b10d88f99fc7677380beeb65071f050292274b349ac7` (1,404,702 bytes). Its raw SHA-256 is `262c8ecff94f5293a966738ee991485215712d5d9b9b3716a595d162fadbf817` (7,724,050 bytes). Inspector, Nexus and the exact installed predecessor packages were reused.

| Measurement | Per-proposal polling | Shared page |
| --- | --- | --- |
| Eight entries prepared | 45 s | 45 s |
| Background jobs | 120 | 97 |
| Source calls and reply bytes | 268 and 191,640 | 245 and 278,657 |
| Settled worker balance decrease | 2.180 billion cycles | 2.106 billion cycles |
| Accounted allowance | 62.180 billion cycles | 33.406 billion cycles |
| Total balance decrease including foreground and idle | 5.791 billion cycles | 5.399 billion cycles |
| Voting observations within 30 seconds | 186 of 472 (39.4%) | 452 of 472 (95.8%) |
| p95 voting observation age | 85 s | 30 s |
| Fixture closure to active eviction | 90 s | 10 s |
| Peak source-batch prepayment | 84.205 billion cycles | 84.205 billion cycles |

The comparison uses the same eight-entry load, 20-minute virtual window, overload, closure and five foreground reviews. The new run also extended a proposal deadline and verified that the catalogue accepted the change without modifying the existing result or its original deadline. Page reuse brought more reply bytes across the network in this fixture. Sixteen queries from two viewers still did no additional source work. The unavailable proposal retained its accepted revision. Allocated stable memory finished at 16,842,752 bytes and active result payloads at 116,583 bytes.

The updated budget-pressure test charged all nine fenced reservations, held the previous result and stopped admission at 901,109,270,324 cycles before the 960-billion-cycle UTC limit. Admission resumed after rollover. At the mixed trial’s accounted rate, the 860 billion cycles before the next full reservation would cover about 8.6 hours. That extrapolation includes warmup and one entry repeatedly unavailable from the fixture. It establishes neither full-day capacity nor the worst-case cost of settling a full page with maximum-size stored results. The 54 discovery and individual jobs accounted for 27 billion cycles of fixed margins, compared with 4.3 billion for the 43 shared pages. Measure those heavier paths separately over several Registry refresh intervals and test whether unchanged active evidence can be revalidated cheaply. Keep the two-minute discovery and 30-second freshness targets separate from evidence recapture. Measure worst-case settlement before changing the allowance.

The exact combination passed the disposable-replica certified delivery and framing checks. Restoring the three recorded predecessors in reverse order succeeded, and re-upgrading Reviewer recovered its paused result. The 19 Reviewer unit tests, 102 web tests and Clippy also passed.

## Sustained eight-entry comparison

The sustained profile kept four Membership and four Firewall proposals open for 75 virtual minutes after warmup. The workload leaves the same Registry head in place and has no injected outage or foreground calls. It samples the certified catalogue every five virtual seconds and records the entire Reviewer balance drop for each settled phase, including idle charges in that interval. The mixed trial above still covers traffic, overload, closure, and deadline extension.

| Phase | Settlements | Source calls | Accounted cycles | Peak interval debit |
| --- | ---: | ---: | ---: | ---: |
| Voting page | 153 | 153 | 17.047 billion | 32.2 million |
| Discovery | 37 | 148 | 19.824 billion | 55.6 million |
| Evidence recapture | 34 | 289 | 19.176 billion | 115.7 million |
| Individual check or failed job | 108 | 108 | 54.959 billion | 31.1 million |

The shared-page baseline spent 111.005 billion accounted cycles in the sustained window and kept 6,740 of 7,200 voting observations within 30 seconds. Stable memory remained at 16,842,752 bytes. All 108 jobs in the individual-or-failed class made exactly one source call in aggregate. The scheduler was falling back to individual work after short delays. The updated schedule gives a delayed page 40 seconds before falling back, with exact work still due at the observed deadline, after a conflicting row or when evidence recapture is due. The visible freshness limit remains 30 seconds. If a page fails and backs off, the scheduler wakes for individual work when the grace expires and the normal individual interval is due.

The updated schedule was built from Reviewer source `eb6d73ff343ae87f4dbc8a7d895f5acf54be5e4e` (tree `d0b98e522b4efa61f09f1589aea53b416f512ace`). The gzip SHA-256 is `1448b543343bea558a2eb8d5e2fea3c11adb869b5ab7baae94c102b942f186fc` (1,404,719 bytes). The raw SHA-256 is `c930e6a41869e6c3e179e5b72e38f1674d596945b5c62d7d010f01bfde83b35c` (7,724,051 bytes). Inspector, Nexus and the approved predecessor bytes are unchanged between the two runs.

| Phase with the updated schedule | Settlements | Source calls | Accounted cycles | Peak interval debit |
| --- | ---: | ---: | ---: | ---: |
| Voting page | 177 | 177 | 19.721 billion | 32.3 million |
| Discovery | 37 | 148 | 19.824 billion | 55.7 million |
| Evidence recapture | 37 | 317 | 20.888 billion | 115.7 million |
| Individual check or failed job | 0 | 0 | 0 | — |

The updated schedule used 60.432 billion accounted cycles and made 642 source calls, compared with 111.005 billion cycles and 698 calls on the shared-page baseline. It kept 7,198 of 7,200 observations within 30 seconds. The 860-billion-cycle room before the next full reservation covers about 17.8 hours at this rate. That is a projection from a 75-minute fixture run. Stable memory stayed at 16,842,752 bytes. Discovery, voting and evidence recapture each now account for about a third of the sustained cost. A useful next measurement is whether the service can preserve a current exact revision after checking an unchanged Registry head, and how often that condition holds. A newer head still requires the family’s scoped evidence checks.

The updated mixed 20-minute trial used 23.785 billion accounted cycles and kept all 472 healthy-window observations within 30 seconds, with p95 at 20 seconds. Closure reached active eviction in 20 seconds in that trial, compared with 10 seconds on the preceding shared-page run. The deadline-extension check kept the original prepared revision and deadline. All five foreground reviews completed, and all 16 cache queries performed no additional source work. The pressure test again stopped admission before the daily limit after nine fenced jobs, preserved the accepted result and resumed after UTC rollover.

The exact updated package combination passed certified delivery and framing on the disposable gateway. Reverse rollback restored each recorded predecessor, and re-upgrading Reviewer recovered the paused prepared result. The 20 Reviewer unit tests, three workload tests and Clippy passed. The frontend packages remain byte-identical to the previously tested combination.

## Same-pin evidence confirmation

At a due refresh, Reviewer can retain an eligible Membership or Firewall analysis if the analysis version, proposal instruction and review text still match. It reads the canonical Registry head between two individual Governance observations. A matching head preserves the original result digest, scope and preparation time. The catalogue adds the Registry observation time and reply digest separately. The confirmation dates the Registry head check. Each archived reply retains its original source time.

A newer head still runs the specialist acquisition. An unavailable or older head leaves the original result visible with a refresh failure. Incomplete Membership profiles, failed source records, unprojectable Firewall comparisons and earlier captures without a reuse identity continue through full refresh. A decision or voting-window change still goes through the existing lifecycle checks, including retirement after confirmed closure. A successful three-call confirmation settles with the same 100-million-cycle margin as one voting page. The 100-billion-cycle admission reservation, UTC allowance and other safety limits stay in force.

The first sustained fixture used a Registry data-centre record with chunks unavailable from that fixture. In 75 virtual minutes, all 18 eligible Firewall refreshes reused their original revision and 19 Membership refreshes recaptured because the location evidence was unavailable. Those Membership recaptures made 1,330 source calls. The test initially expected reuse for both families, so it failed that assertion and the mixed projection's unchanged-revision assertion. The healthy fixture supplies the data-centre record inline. The unavailable-location workload remains a separate profile and continues to require Membership recapture.

With readable locations and a fixed Registry head, the eight-entry run replaced all 37 due captures with three-call confirmations. Over 75 virtual minutes it made 436 source calls and used 44.272 billion accounted cycles. The paired earlier package made 1,649 calls and used 66.245 billion cycles with the same readable locations and fixed head. The confirmed result digests stayed stable. The catalogue had 7,198 of 7,200 voting observations within 30 seconds. The 860-billion-cycle room before the next reservation covers about 24.3 hours at the observed rate. The unavailable-location run used 59.349 billion cycles and 1,709 calls, compared with 66.879 billion cycles and 1,763 calls for the paired earlier package. The unavailable-location run projects about 18.1 hours. These projections use local fixture traffic. A sustained production workload with changing Registry heads remains unqualified.

The mixed 20-minute trial verified that a deadline extension retained the accepted result while a proposal-title correction produced a new revision at the same Registry pin. It kept all 472 voting samples within 30 seconds, confirmed closure in 20 seconds and made no source calls for 16 cache reads. The focused Firewall test preserved the earlier result through a Registry outage and recaptured it after the observed pin advanced. Chromium showed the separate confirmation time and recovered the earlier ZIP offline. The budget-pressure test, 20 Reviewer unit tests, 102 web tests and Clippy passed.

The local Reviewer and Inspector build source is `d0fc7e29bfe0bcd352865b7c929a00e7d9e117ec` (tree `c11e3967dd30867fa3edfcb81ab29f8b0ed97e1f`). Reviewer gzip SHA-256 is `e1fc921cd5571a50cdc42576c35cbba8017452657f105b807229e2da4f78e99b` (1,414,087 bytes). Inspector gzip SHA-256 is `96458d8d2632cc3ce835b75ce92b82d525748de37d45517857c652410db51798` (1,292,245 bytes). The exact combination passed certified delivery, framing and reverse rollback. The prepared Reviewer Candid interface matches the previously extracted interface byte-for-byte. The ledger, raw checksums and evidence are in `.local/prepared-revalidation-candidate/`.

## Changing Registry head

The 75-minute churn fixture advanced the Registry head every two virtual minutes. It made one scoped change to a recorded data-centre location and used unrelated Registry records for the other advances. All four Membership results incorporated the changed coordinates. First refresh delays were 5, 870, 880 and 895 virtual seconds, depending on the proposal's refresh time. Both exact packages made all 37 due evidence recaptures, and 7,198 of 7,200 voting observations were within 30 seconds in both runs.

| Candidate in the churn fixture | Source calls | Accounted cycles | Projected admission window |
| --- | ---: | ---: | ---: |
| Before same-pin confirmation | 1,649 | 66.270 billion | 16.2 h |
| With same-pin confirmation | 1,686 | 66.530 billion | 16.2 h |

In this scenario the head probe found a newer version on each due refresh. The paired runs separately show a roughly 0.260-billion-cycle cost for the extra work. These measurements reflect the fixture cadence and scheduled mix.

### Sharing exact pinned Registry replies

Prepared captures can use the existing bounded volatile Registry cache when it has the original wire argument and reply for the exact pinned request. Each cached entry is keyed by the source canister, method, decoder revision, requested Registry version and Registry key. The cache accounts for the wire bytes within the existing 4 MiB aggregate and 64 KiB per-entry limits. A request with an archive uses only cache entries with complete wire evidence. The archive still charges reused replies to the request limits and records their original observation times and hashes. The source manifest marks reused observations. Newer pins and uncached entries still use direct replicated reads, and the Governance checks remain individual.

In the disposable cross-family fixture, Split preparation after Membership at the same Registry pin used 7 source calls. The previous run used 61. The test matched at least 50 reused arguments, replies, reply digests and original observation times to the Membership archive. The cache remains available to later captures only while its exact pinned entries are in memory.

With wire reuse, the paired churn run made 964 source calls and accounted for 62.519 billion cycles, down from 1,686 calls and 66.530 billion cycles. All four Membership results incorporated the new location with the same refresh delays. Both runs kept 7,198 of 7,200 voting observations within 30 seconds. The improved rate projects 17.2 hours before the next reservation can no longer fit.

The 37 full recaptures and 37 discovery jobs still each carry a 500-million-cycle settlement margin, and the 177 voting-page jobs each carry a 100-million-cycle margin. Together those margins account for 54.7 billion cycles in 75 minutes. At the measured cadence the margins alone would account for about 1.05 trillion cycles over a day. Reducing source calls therefore helps but leaves the existing full-day admission target out of reach in this fixture. The next qualification can separate short cache-assisted settlements from cold captures and measure both against bounded maximum payloads before proposing any change to their margins. Full prepayment, freezing reserves and rollback reserves remain separate.

The local Reviewer and Inspector source is `b247f668212ef0e5a19edbf14fae2550ca4d0f3e` (tree `f9dbadaa06fad86808c33d858e0471876f5a5a6a`). Reviewer gzip SHA-256 is `941d3104808a556c68b029f64da9bcb9d4e41a3f977cb1171b8aa7ccd68181fe` (1,415,274 bytes). Inspector gzip SHA-256 is `5dfd12174fcd59743cfa4e488456be076f24ed7f8893584fbe4cd9d6e53034b5` (1,292,300 bytes). The packages passed certified delivery and framing on the disposable gateway. The rehearsal restored the recorded predecessors in reverse order and recovered the paused result after upgrading Reviewer again. The extracted Reviewer interface is byte-identical to the previous candidate's. The local ledger and runs are in `.local/prepared-cache-candidate/`.

The composed browser verified the reused wire observations in the Split source archive, earlier ZIP recovery, keyboard navigation through Nexus and publication parity. Administration, Boundary, Firewall, Membership, Split, Merge and configuration fixture checks passed. The ordinary and prepared Reviewer unit suites, the web suite and Clippy passed.

## Bounded publication settlement

The candidate uses a 150-million-cycle settlement margin after successful discovery and refresh when aggregate active result payloads are at most 512 KiB. Larger states and unsuccessful discovery or refresh retain the 500-million-cycle margin. Shared voting pages and exact-pin confirmations retain their existing 100-million-cycle margin. The job admission and per-batch prepayment checks still use the original 500-million-cycle allowance. Fenced jobs keep the full 100-billion-cycle reservation.

The balance-profile test records each five-second interval's net Reviewer debit and the debit contained in the job's usage sample. Their positive difference includes any idle and pre-sample charges in that interval. It measures the net debit outside the sample, rather than instrumenting the final instruction segment in isolation. The comparison reuses the 75-minute changing-head schedule and measures three active-result sizes. The padded workloads vary one Registry record in all four Membership snapshots. They exercise publication size without changing the proposed membership changes.

| Final active result bytes | Previous accounted cycles | Candidate accounted cycles | Candidate peak debit outside sample for discovery or recapture | Projected hours before the next full reservation |
| ---: | ---: | ---: | ---: | ---: |
| 233,402 | 62.519 billion | 36.620 billion | 43.8 million | 29.4 |
| 458,636 | 64.187 billion | 38.284 billion | 59.6 million | 28.1 |
| 642,956 | 65.490 billion | 65.491 billion | 72.4 million | 16.4 |

In each pair, source calls and location refresh delays matched, 7,198 of 7,200 voting observations were within 30 seconds, and allocated stable memory stayed at 16,842,752 bytes. All 37 discovery jobs and 37 recaptures used the intended margin for their result-size range. The unit test checks both sides of the exact 512 KiB cutoff. Full-day operation at larger result sizes remains outside the measured envelope. Use an attended pilot and preserve the current discovery and voting cadence while collecting the actual proposal mix, observed debit and freshness. The balance profile does not establish a production tariff or duration guarantee.

In the mixed 20-minute trial, eight entries prepared within 45 virtual seconds, all 472 healthy-window voting samples stayed within 30 seconds, and a confirmed closure retired its active result in 20 seconds. All five foreground reviews completed and all 16 repeat result reads caused zero source calls. The new accounting charged 14,099,374,507 cycles against the allowance. The replica balance fell by 5,187,364,268 cycles for the whole trial, including foreground work and idle burn. The separate interruption test stopped admission with nine full fenced reservations held and resumed at UTC rollover without modifying the signed earlier result.

The only rebuilt package is Reviewer. Its source is `c4a6599117105092d91e5dbd8d8c50f620ba828d` (tree `0074e024727461c44d6c63c1a483f40567a5934a`). The gzip SHA-256 is `c0a0b931ec862da8049bb0cc851139fe40185aac1ae895df43d76bbf8a324c6e` (1,415,429 bytes). The raw SHA-256 is `449ad640e4977143dcd5fedc2c1552c78c75ff74cb94c735822cb42286bc2aad` (7,799,812 bytes). Inspector, Nexus and the three exact rollback modules are reused from the preceding rehearsal. The release build reproduced the frozen bytes. The Reviewer interface is byte-identical to the preceding candidate. Certified delivery, exact-origin framing, reverse rollback and recovery of the paused result passed on the exact packages. All 22 prepared Reviewer and 15 ordinary Reviewer unit tests passed, along with Clippy. The ledger and paired workload evidence are in `.local/prepared-accounting-candidate/`.

## Capability correction package

Reviewer source `066851dac4ad80cd23478305e6100c92403d138b` (tree `63b66832a7df6b64a63d50bc3ef63e043b90409c`) separates the availability of prepared analysis from Governance lifecycle. The gzip SHA-256 is `2cb8d409acaeafe1df02e8ba567f07662eae45b6bdc072794d07f061905909f8` (1,415,487 bytes). The raw SHA-256 is `a837d758130a66da776b31df8df48bb1c91e8d851befb743442bd5359c61ab6e` (7,800,118 bytes). Inspector, Nexus, rollback bytes and extracted Reviewer Candid match the preceding qualification. The portable Wasm archive and checksum ledger are in `.local/prepared-capability-candidate/`.

The package rehearsal verified delivery and Nexus framing, restored the three exact predecessors in reverse order and recovered the paused result on re-upgrade. The delayed Registry fixture also reproduced closure during a capture against these bytes. All 22 prepared Reviewer unit tests, Clippy and 21 Nexus Node tests passed.

The exact Reviewer used 36.621 billion accounted cycles for ordinary Registry churn and 65.492 billion above the result-size threshold. Both 75-minute runs kept 7,198 of 7,200 voting observations within 30 seconds and refreshed all four location projections after the Registry change. The eight-entry mixed workload, foreground reviews and daily allowance rollover also passed.

The Reviewer package still fits within the existing 655,360-byte module growth allowance. The earlier read-only balance sample yields the same reserve calculations for these bytes. Refresh that sample before any installation decision.

## Screen-reader focus candidate

The speech rehearsal changes Inspector and Nexus. Reviewer and all three rollback packages are byte-identical to the capability correction. Inspector source is `1f7ae2e6e684635b96e11153aa75b5dfb5865a2c` (tree `65e2c992eef854a0a70473804194fa1e672743c2`). Its gzip SHA-256 is `791c264c6dd92ece0af7546e2e97f72289a5259b271403e5eb1f42a962866265` (1,292,301 bytes). Nexus source is `a16ef338247c65fb1a767b12ae155289a1ade30e` (tree `eca73d74acdd8c7ed38f6dc192727b4c31ebb028`). Its gzip SHA-256 is `ecabeda3cf3bcefc29492657cd50c0b9bedaa844521ccb8a02b0dbd5981df459` (453,483 bytes).

The source-based composed browser rehearsal captured speech from Orca and synthesized audio while reading a certified Membership result from the exact Reviewer. The revised exact frontend packages separately passed the certified delivery, framing and reverse rollback gate. The checksum ledger, audio, browser and package logs are in `.local/prepared-speech-candidate/`. The new package sizes fit within the existing growth allowances used in the reserve assessment.

## Reviewer upgrade with outstanding calls

A same-binary upgrade of the frozen package while a delayed Registry call was outstanding retained the admitted 100-billion-cycle reservation and the earlier signed result. The interrupted capture had no published result. A single new admission prepared it after restart. Reviewer logs recorded callback and cleanup traps and two allocator panics during the undrained transition. This run verifies bounded recovery from an interruption with known runtime errors.

With the same delayed fixture and package, pausing admission, stopping Reviewer to drain open call contexts, upgrading and starting again produced no Reviewer callback traps or panics. The earlier result and reservation were preserved. The scheduler stayed paused until explicitly enabled, and one new capture prepared the remaining result. The management canister rejects new calls while stopping and acknowledges the stop when outstanding responses have been processed. [ICP management canister specification](https://docs.internetcomputer.org/references/ic-interface-spec/management-canister/#ic-method-stop_canister)

Allow for a brief Reviewer outage in both installation and rollback. Pause its prepared scheduler where available, stop Reviewer and confirm that its management status is Stopped before replacing its Wasm. If stopping times out, establish the actual canister status before any further action. After changing the module, start Reviewer and verify its exact hash and retained evidence. Resume scheduling only within a separately authorised operating window.

## Bounded pilot candidate

Reviewer source `1174e313ba8627b6414d08f224d0df2975337cf0` (tree `196f5bf01d3ecbbdf9842de32a1cb6aed0810574`) adds the controller-only pilot activation to the existing scheduler. The Reviewer gzip SHA-256 is `abee98d1edbc69c3e0d4ae6956a96d38346c9dc7318464a8561a6e0af04a7054` (1,420,549 bytes). The raw SHA-256 is `9f916eb68f2297dc9f7841abd228d927889014a76b063a2465a9088418b8ad9e` (7,822,619 bytes). Inspector, Nexus and all three exact rollback packages retain their prior bytes. The archive, checksum ledger, extracted Candid and exact-package logs are in `.local/prepared-pilot-candidate/`. The extracted interface passed checks against the existing Reviewer and updated prepared-results interfaces.

Four disposable exact-Wasm tests passed. They covered the deadline with an outstanding request, a fenced reservation across UTC rollover and upgrade, a remaining allowance below the next full reservation, and upgrade from the prior prepared catalogue with its original evidence intact. The gated release rehearsal verified certified delivery, Nexus framing, exact reverse rollback and recovery of the paused prepared result. A separate Chromium run verified reopening saved evidence offline after active-result retirement.

The same frozen Reviewer also passed the delayed Membership capture tests. Confirmed voting closure retired the pending result. An execution during capture withheld the obsolete analysis while the catalogue continued to show voting open. Both preserved the sibling result byte-for-byte. The run is `.local/prepared-pilot-candidate/full-window-lifecycle-regressions.log`.

The 20-minute bounded mixed workload held eight entries alongside five foreground reviews. It used 226 source calls and accounted for 14,112,500,346 cycles. All 472 sampled voting observations were within 30 seconds. Closure took 20 seconds and 16 repeated reads triggered no source work. The 75-minute ordinary Registry-churn fixture kept 7,198 of 7,200 observations within 30 seconds across 37 Registry head advances. It refreshed all four location projections and retained a 16,842,752-byte stable allocation. These are disposable workloads.

Run the ignored `prepared_pilot_window` tests against the frozen directory and existing fixtures. Set `PREPARED_PREVIOUS_RELEASE_DIR` to the prior exact prepared release to exercise the catalogue migration. The mixed-workload and Registry-churn reproductions are `prepared_pilot_sustains_eight_entries_and_foreground_work` and `prepared_pilot_profiles_sustained_eight_entry_work`.

For a full-window rehearsal, set `PREPARED_PROFILE_FULL_PILOT=1` and `PREPARED_PROFILE_WITH_REGISTRY_CHURN=1` when running `prepared_pilot_profiles_sustained_eight_entry_work`. The clock starts before preparation. The profile checks that the pilot reaches its own deadline, then advances the replica by three minutes and reopens every accepted result as a second caller. Run the ordinary profile with `PREPARED_PROFILE_EXPECTED_PUBLICATION_MARGIN=150000000`. For the larger-result profile, also set `PREPARED_PROFILE_PADDED_RECORD_BYTES=102400` and use `PREPARED_PROFILE_EXPECTED_PUBLICATION_MARGIN=500000000`.

Both full-window rehearsals prepared eight entries in 45 virtual seconds and stopped at the pilot deadline. Each observed 59 Registry head advances. After warmup, discovery observation age had a p95 of 110 seconds and a maximum of 120 seconds. In each run, 11,442 of 11,448 voting observations were within 30 seconds. Stable allocation stayed at 16,842,752 bytes after warmup. A second caller reopened all eight accepted results byte-for-byte after the stop with no new source work.

| Two-hour fixture | Final active result bytes | Source calls | Accounted cycles | Replica balance decrease |
| --- | ---: | ---: | ---: | ---: |
| Ordinary | 233,459 | 1,556 | 59,429,606,461 | 27,605,039,893 |
| Larger results with conservative settlement | 643,012 | 1,577 | 105,342,206,177 | 34,129,933,095 |

These totals include warmup. The admission check still requires room for the next full 100-billion-cycle reservation. The production reserve gate and proposed 500-billion-cycle limit are unchanged. The logs are `full-pilot-ordinary.log` and `full-pilot-large-results.log` in `.local/prepared-pilot-candidate/`.

### Capacity after repeated closures

Two disposable tests filled the eight-entry catalogue, retired four results on confirmed voting closure and filled the vacant slots. Each repeated the turnover three times while retaining the same four sibling results. The retired revisions became unreadable through the public result query. Four independent callers received the pinned sibling revision during each closure cohort. The surviving evidence bytes matched their original results.

| Fixture | Live result bytes with four surviving entries | Live result bytes after refilling | Allocated stable bytes after warmup and after all replacements |
| --- | ---: | ---: | ---: |
| Ordinary | 116,095 | 232,247 | 16,842,752 |
| Larger results | 320,872 | 641,800 | 16,842,752 |

The live result payload dropped on closure and the allocation stayed at its previous high-water mark. Run the ignored `prepared_pilot_reuses_capacity_after_successive_voting_closures` test against the frozen Reviewer and existing PocketIC fixture. Set `PREPARED_PROFILE_PADDED_RECORD_BYTES=102400` for the larger profile. The two logs are `reuse.log` and `large-results.log` in `.local/prepared-capacity-rehearsal/`.

## Overview scroll restoration candidate

In the composed 390-pixel browser, opening a proposal from scroll position 533 and using **Back to proposals** restored focus but moved the overview to position 570. The candidate keeps the opening position with the triggering control and restores both on return. It reuses this transition for prepared and saved reviews. The browser regression also checks that the focused proposal stays at the same viewport position through a delayed catalogue refresh. The 320-pixel reflow, disclosure, offline saved evidence and publication checks remain in the same browser run.

Inspector source is `f2870845beb76ff46d7d0bd8e79631c5e01e257c` (tree `beb61eb8661bac45b6d5d858f6baa1b7aec641c0`). Its gzip SHA-256 is `35b48c0f206d381618a391a818ee74882871803ba99c2fd8eb5019bd5468c71c` (1,292,355 bytes). The raw SHA-256 is `cb9e508258e89f9aee13b809bd85e4708ef23816ac118e65e4702f64c82946be` (3,402,495 bytes). Reviewer, Nexus and rollback bytes match the bounded pilot package. The new Inspector passed certified delivery, exact-origin framing, dashboard migration and reverse rollback in the disposable package rehearsal. The frozen archive and test logs are in `.local/prepared-overview-context/`.

The 102 web tests passed, as did the browser checks for Membership, Merge, Split, configuration, Boundary, Firewall and Administration. The automated Orca check confirmed the proposal heading and the return controls were spoken. The raw Inspector size is identical to the preceding candidate and fits the same module growth allowance. The reserve assessment below uses the 04:57 UTC observations with the recalculated Inspector package identity in `.local/prepared-overview-context/reserves.json`.

## Voting observation freshness candidate

The earlier Inspector left the voting label at its initial value while a review stayed open. The overview and result now update that label at the last observed voting deadline or when the observation exceeds 30 seconds. Passing the deadline makes voting status unverified. An older observation asks for a fresh Governance observation. The browser updates the text locally, retains the accepted evidence and keeps the focused proposal in place when the catalogue changes height. Prepared specialist results use the voting observation from the verified catalogue, with the snapshot observation available for earlier replies.

The 390-pixel regression advanced the browser clock past a known deadline and then past the freshness limit. It kept the proposal open at its original Registry pin and recorded zero new queries. The ordinary composed browser suite, Firewall browser check and 102 web tests also passed. Logs are in `.local/prepared-voting-freshness/`.

Inspector source is `561a0901934cf02ebef0dc07f439748f26476b6d` (tree `8e4d805015b7f9c7a7f14711e615522040da9a1b`). Its gzip SHA-256 is `9d07ca66f1dc1f15ae57b76ab9ce24eb67ba0802adea55ff4a2e783216a4a03b` (1,292,613 bytes). The raw SHA-256 is `923316064e0de5798428d76b32be822e1592232128ed2c04ef30c71483ac01e7` (3,403,263 bytes). Reviewer, Nexus and the rollback packages retain their previous bytes. The exact packages passed certified delivery, dashboard migration, the independent fleet journey and reverse rollback. The 04:57 UTC observation was reused for the reserve calculation in `.local/prepared-voting-freshness/reserves.json`. Inspector fits the same growth allowance and the reserve gates below are unchanged.

## Deferred review-code option

The alternative Inspector publishes the catalogue bootstrap, shared verification code and deferred review tools as same-origin certified modules. Every JavaScript filename contains the SHA-256 of the final module bytes, including its rewritten imports. See the [timing comparison](README.md#inspector-option-with-deferred-review-code) for the cold overview and first-result trade-off.

The source is `8fc1ea10b08c54698fc4f315040567fd3e447d06` (tree `f8e4285ef398694c651bfd2d4de7fc257602606c`). Inspector gzip SHA-256 is `cdab7cfa20d5917d394c7cb4459700b0402200de3acc0b3f863df821674dcf7f` (1,293,940 bytes). The raw SHA-256 is `7ee3795cee4091f571086e35e17c05c31a5c663a01b164a68db63b8d450ecfab` (3,404,799 bytes). The build reproduced both files byte-for-byte. Reviewer, Nexus and the three rollback packages keep their preceding bytes. The reserve model applied to the 04:57 UTC sample yields the same gates. The packages are in `.local/prepared-cold-split/`.

The exact gateway rehearsal verified the module digests and their certified GET and HEAD responses. Chromium fetched the deferred module on opening Saved reviews, and the rehearsal verified framing and exact rollback. The composed accessibility check and Membership, Merge, Split, configuration, Boundary, Firewall and Administration browser checks passed, along with 102 web tests. The single-bundle voting-freshness candidate remains available for comparison.

### Shared verification module preload

The next Inspector package adds an HTML preload for the static verification module. The source is `c76867079bc4d1c1814e852480741f00c0a8ad6f` (tree `cd4be29f4441032cbfc9d1048bd82a02d9e6d9d5`). Inspector gzip SHA-256 is `53f963b86d4e7ab2b30da9d0eced22e14a885be06269555e570c81526fd04913` (1,293,939 bytes). The raw SHA-256 is `ff9aab2a23f9eec0883511d488cf992b097b5bfcb5d6ee3642b927e5ace0c6e7` (3,404,927 bytes). Reviewer, Nexus and all rollback packages retain their preceding bytes. The reserve model applied to the 04:57 UTC observations gives the same gates. The archive and logs are in `.local/prepared-module-preload/`.

The disposable gateway verified the same three certified JavaScript bodies and stylesheet as the split Inspector. Chromium requested the shared module once at startup and loaded the deferred tools when Saved reviews opened. Certified framing, dashboard migration and exact reverse rollback passed. The shaped composed browser suite recovered the retained ZIP offline and checked the Membership, Merge, Split and configuration results.

## Proposed authorisation checkpoint

The proposed attended pilot has a maximum duration of two hours and a ceiling of 500 billion accounted cycles. Use the bounded activation method below only after separate authorisation. The full-window replica runs qualify the scheduler under their declared workload. During an authorised pilot, measure the actual proposal mix, queue behaviour and cycle use.

### Read-only production reserve sample

The 11 December 2026 sample from 04:57:47 to 04:57:53 UTC matched all three recorded predecessor gzip digests against certified state and authenticated management status. Reviewer and Nexus were on the 34-node subnet and Inspector on the 13-node subnet. Certified subnet state was approximately 75 and 42 GiB respectively. The signed Registry queries requested version 67,219 for both subnet records. The calculation uses full candidate and rollback prepayments, freezing reserve, fourteen idle days, the 50-billion-cycle Reviewer floor and growth allowances for the exact packages. Reviewer retains the established additional 16 MiB stable-memory provision. All three reported zero reserved cycles. [ICP cycle tariffs](https://docs.internetcomputer.org/references/cycle-costs/) · [Installation instruction limit](https://docs.internetcomputer.org/references/resource-limits/)

| Canister | Liquid cycles | Base reserve | Base headroom | Extra seven-day buffer | Shortfall with buffer |
| --- | ---: | ---: | ---: | ---: | ---: |
| Reviewer | 2,330,032,123,479 | 2,303,753,323,534 | 26,278,799,945 | 108,897,154,618 | 82,618,354,673 |
| Inspector | 648,834,442,376 | 642,783,300,196 | 6,051,142,180 | 6,804,843,213 | 753,701,033 |
| Nexus | 2,211,535,360,434 | 1,674,106,037,206 | 537,429,323,228 | 16,680,540,884 | 0 |

Reviewer and Inspector are below the required seven-day practical buffer. Nexus has 520,748,782,344 cycles above the buffered gate. Module digests, controller sets and subnet placement matched the preceding certified observation for all eight canisters. The authenticated settings for the three target canisters also matched. Refresh the predecessor identities, placements, tariff inputs and balances immediately before any authorised installation. Before any separately authorised activation, remeasure settled Reviewer resources and keep the full rollback prepayment, freezing and idle reserves, practical buffer and public floor available throughout the pilot. Limit the pilot to the smaller of the resulting operating headroom and its authorised allowance. The fresh reads, calculation and dated comparison are in `.local/prepared-pilot-candidate/readiness-20261211-0457/`. The earlier sample remains in `.local/prepared-pilot-candidate/production-readiness/`.

The proposed deployment order is Reviewer using the stopped-upgrade procedure above, Inspector, then Nexus. The disposable exact-package rehearsal exercised the drain for Reviewer rollout, rollback and re-upgrade. It verified module identities, preserved management settings and recovered the paused result. See `gateway-and-rollback.log` in `.local/prepared-pilot-candidate/`.

Before authorising activation, record a baseline certified catalogue and the settled Reviewer reserve. The controller starts a bounded pilot with `start_prepared_pilot(duration_seconds, cycle_allowance)`. Choose a duration from 1 to 7,200 seconds and an allowance from 100 to 500 billion cycles, using the lower authorised operating headroom where applicable. The lower limit funds one full admission. Wait for additional headroom if the amount available for the pilot is below that limit. Automatic admissions stop when the remaining pilot allowance falls below one full job reservation or when the deadline arrives. The existing 960-billion-cycle UTC ceiling still applies, and rolling into a new UTC day leaves the pilot's lifetime commitments intact.

The certified catalogue exposes the pilot deadline, allowance and accounted commitments alongside the daily ledger. A controller pause retains the pilot's commitments and deadline. Re-enabling the same pilot respects both. Starting a new pilot is a separate controller action on a paused schedule. The allowance bounds background job admissions. Compare settled liquid balance against the full production reserve separately because idle burn and foreground activity share Reviewer.

Take a certified snapshot before activation, during operator checks, and after the scheduler stops. From the IC Widgets checkout with the locked web dependencies installed, run:

```sh
node web/inspect-prepared-pilot.mjs "$PREPARED_GATEWAY_ORIGIN" "$PREPARED_REVIEWER_CANISTER"
```

The command queries the public catalogue once and verifies the result against the IC trust root and the specified canister. Add `--local` only for a loopback disposable gateway. The report carries the discovery timestamp and coverage, each voting observation age, scheduler state, jobs, last settlement, source totals and both cycle ledgers. Large integers are decimal strings. Missing or future source timestamps have no reported age. Compare observation ages and coverage separately from certificate validity. The report does not measure liquid or reserved cycles. Obtain those from management status and apply the reserve model before activation and during operator checks.

The ignored `prepared_pilot_operator_reads_certified_accounting_without_source_work` test ran this command through the disposable gateway against the frozen Reviewer. It matched the catalogue and scheduler fields and verified that reading it left source-call and admission counts unchanged. Its log is `.local/prepared-pilot-candidate/operator-read.log`.

The preload package rehearsal extended that test through a 120-second simulated pause. The accepted result, admissions, source calls and accounted allowance stayed unchanged during the pause. Resuming before expiry kept the original deadline, allowance and commitments, then charged newly admitted work to the same pilot. A resume after expiry returned `Pilot deadline reached` and left the earlier result byte-identical. The four related tests also passed for deadline fencing, UTC rollover, exhausted headroom and migration of the earlier prepared catalogue. The runs are in `.local/prepared-module-preload/operator-pause/`.

A separate frozen-Wasm rehearsal depleted only the disposable Reviewer's balance through simulated idle accounting. At approximately 130 billion cycles, the catalogue reported `Waiting for liquid cycle reserve` across two retry intervals with zero new jobs or source calls. It retained the previous scan time and exact result bytes. A local balance near 230 billion cycles still showed the wait in an exploratory run. Restoring ample headroom to approximately 1.13 trillion cycles let the same bounded schedule resume automatically. These samples do not establish an external balance at which the guard always admits work. Continue to use the independent management reserve assessment for any production decision. Logs are in `.local/prepared-module-preload/low-balance/`.

Pause with the controller-only `set_prepared_schedule(false)` and verify the certified catalogue reports `enabled = false`. Replicated requests already sent can settle. Before a module replacement, confirm the management status is Stopped.

Check certified delivery and the default view before authorising scheduler activation separately. During an attended pilot, compare catalogue scan age and voting observation age with the workload figures, monitor the accounted balance and check that a foreground review is admitted after its bounded retry. Pause at the time or accounting limit, or sooner on a failed reserve gate, repeated foreground failure, a material certification or ownership error, or persistent stale coverage. A production rollback would pause admission first and restore Nexus, Inspector and Reviewer in reverse order using the exact predecessor gzip packages and the same Reviewer drain procedure. The disposable rehearsal already verified the predecessor hashes and recovery of the paused prepared result after Reviewer was upgraded again.

The ledgers and logs for each candidate remain in their named `.local/` directories. The changing-head comparisons are in `.local/prepared-churn-qualification/`, `.local/prepared-cache-candidate/`, `.local/prepared-accounting-qualification/` and `.local/prepared-accounting-candidate/`. Run the ignored `prepared_pilot` tests with the existing PocketIC binary, `PREPARED_RELEASE_DIR` and `PREPARED_SPIKE_WASM_DIR` set to the frozen candidate and source fixture directories. The recorded screen-reader run verifies spoken navigation. Human comprehension and production-network readiness still need their own checks.
