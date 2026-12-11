# Prepared review operating envelope

The frozen Reviewer candidate is suitable for an attended disposable rehearsal. Its current scheduling policy does not establish full-day production coverage for eight proposals. This packet proposes a bounded pilot for separate review and leaves activation paused.

## Exact candidate measurements

The test installed Reviewer gzip `d6233ef5b66c142fbedd78caa06ae8a97040a46070ca2b7df87ac5e3a14208d3` on PocketIC and placed disposable fixture Wasms at the canonical Governance and Registry IDs inside that replica. The load profile started with four Membership and four Firewall proposals. It admitted another Membership proposal during the run and observed a Firewall proposal close. There were five foreground Membership reviews and sixteen result queries from two independent viewers. The test advanced virtual time in five-second steps and let admitted source work settle between steps.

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

## Candidate limits and implications

| Control | Current policy |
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

The next policy experiment should reduce repeated per-proposal lifecycle work by using verified bounded Governance pages for observed voting metadata, while keeping individual confirmation for closure and exact executable checks for analysis. Absence from a page and an omitted payload supply no confirmation. Re-measure the cost of the cheap metadata refresh separately from a full capture before adjusting the margin or requesting a larger budget. Compare the proportion of clearly fresh results and the full-day admission projection against this run.

## Proposed authorization checkpoint

An initial attended pilot can be limited to two hours or 500 billion accounted cycles, whichever comes first, with the candidate's stricter hard limits still active. Six times the measured 20-minute workload is about 373 billion accounted cycles. That estimate guides the stop threshold and provides no production cost assurance. The pilot is for checking observed status, true queue behaviour and the source costs of the real proposal mix.

Confirm the exact installed predecessors and current placement, tariffs, liquid and reserved balances before any installation decision. Apply the established full candidate and rollback prepayments, freezing reserve, idle windows, applicable floors and module growth allowances to these exact package sizes. Keep the service admission floor separate from those installation reserves. The packet still needs fresh production observations and a review of the pilot allowance.

The proposed deployment order is Reviewer with scheduling paused, Inspector, then Nexus. Check certified delivery and the default view before authorizing scheduler activation separately. During an attended pilot, compare catalogue scan age and voting observation age with the workload figures, monitor the accounted balance and check that a foreground review is admitted after its bounded retry. Pause at the time or accounting limit, or sooner on a failed reserve gate, repeated foreground failure, a material certification or ownership error, or persistent stale coverage. A production rollback would pause admission first and restore Nexus, Inspector and Reviewer in reverse order using the exact predecessor gzip packages. The disposable rehearsal already verified the predecessor hashes and recovery of the paused prepared result after Reviewer was upgraded again.

The local evidence lives in `.local/prepared-overview-candidate/pilot-workload.log`. Run the ignored `prepared_pilot` tests with the existing PocketIC binary, `PREPARED_RELEASE_DIR` and `PREPARED_SPIKE_WASM_DIR` set to the frozen candidate and source fixture directories. Human comprehension, assistive-technology and production-network readiness remain separate evidence.
