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

## Proposed authorization checkpoint

An initial attended pilot can be limited to two hours or 500 billion accounted cycles, whichever comes first, with the candidate's stricter hard limits still active. Six times the latest mixed 20-minute workload is about 143 billion accounted cycles. That estimate guides the stop threshold and provides no production cost assurance. The pilot is for checking observed status, true queue behaviour and the source costs of the real proposal mix.

Confirm the exact installed predecessors and current placement, tariffs, liquid and reserved balances before any installation decision. Apply the established full candidate and rollback prepayments, freezing reserve, idle windows, applicable floors and module growth allowances to these exact package sizes. Keep the service admission floor separate from those installation reserves. The packet still needs fresh production observations and a review of the pilot allowance.

The proposed deployment order is Reviewer with scheduling paused, Inspector, then Nexus. Check certified delivery and the default view before authorizing scheduler activation separately. During an attended pilot, compare catalogue scan age and voting observation age with the workload figures, monitor the accounted balance and check that a foreground review is admitted after its bounded retry. Pause at the time or accounting limit, or sooner on a failed reserve gate, repeated foreground failure, a material certification or ownership error, or persistent stale coverage. A production rollback would pause admission first and restore Nexus, Inspector and Reviewer in reverse order using the exact predecessor gzip packages. The disposable rehearsal already verified the predecessor hashes and recovery of the paused prepared result after Reviewer was upgraded again.

The local ledgers and logs are in `.local/prepared-overview-candidate/`, `.local/prepared-batched-candidate/` and `.local/prepared-grace-candidate/`. Run the ignored `prepared_pilot` tests with the existing PocketIC binary, `PREPARED_RELEASE_DIR` and `PREPARED_SPIKE_WASM_DIR` set to the frozen candidate and source fixture directories. Human comprehension, assistive-technology and production-network readiness remain separate evidence.
