# Membership reliability and Firewall Review production record

On 1 December 2026, Reviewer and combined Standalone were upgraded in that order. Network Nexus followed after verification of the certified Firewall route and a bounded live walkthrough. Activity and Inspector remain on their preceding production packages, pending the user's funding decision and installation authorization.

| Component | Canister | Installed gzip SHA-256 | Settled at UTC |
| --- | --- | --- | --- |
| Reviewer | `s34gv-3qaaa-aaaar-qcifa-cai` | `3fa1f04a2756dba59cc97101ad1889ce7135b23e2aa074d4457fe7682fd011a5` | 11:13:54.362 |
| Combined Standalone | `s45ab-wiaaa-aaaar-qcifq-cai` | `00929f3b2306223740c82e8cc667251d4204758380bafb29e5acf9e1bb2612f8` | 11:15:43.473 |
| Network Nexus | `5i3qr-tyaaa-aaaar-qcjaq-cai` | `d4f0e5a28b26ac4508463e065fd3974629a540e77c80748bff6b61c7983f5668` | 11:18:27.546 |

The candidate and fallback packages were checked against their exact reviewed digests. All three were on the same certified Fiduciary subnet before and after, with unchanged controllers and management settings. The combined Standalone was installed directly from its production predecessor. The exact fallback path is Host, Standalone, then Reviewer, restoring only affected components and rechecking the full reserve before each attempt. No rollback was needed. [Package and rehearsal provenance](../firewall-review/RELEASE-GATES.md)

| Component | Observed installation-window balance decrease | Post-install liquid | Estimated freezing reserve | Additional idle days after freezing, fallback and applicable liquid floor |
| --- | ---: | ---: | ---: | ---: |
| Reviewer | 48,380,544,795 | 2,269,718,780,465 | 392,436,265,710 | 79.71 |
| Combined Standalone | 18,588,708,085 | 2,519,646,587,112 | 79,575,321,240 | 624.10 |
| Network Nexus | 12,524,061,210 | 2,272,183,544,726 | 71,350,609,200 | 595.46 |

Each upgrade held 784,628,461,538 cycles for installation and the same amount for fallback before dispatch, plus the freezing reserve and at least 14 additional idle days. Reviewer also retained its 50,000,000,000-cycle floor. Observed balance decreases include ordinary cycle use during the installation window. [Reviewer](evidence/reviewer-result.json), [Standalone](evidence/standalone-result.json), [Nexus](evidence/host-result.json)

## Production verification

- Certification v2 verified the Standalone root, `/firewall`, and the referenced JavaScript and CSS. The Firewall document permits only the exact Nexus origin as frame ancestor. The Standalone root denies framing. [Certified response evidence](evidence/standalone-certification.json)
- Recorded #145100 matched `D72C727E524AF4FAAD574C377A46C1E1C82F9930ABFDCF02358134D5DB1B253F` at Registry 66,344. It showed six to seven ordered rules, one new scoped allowance and two repeated allowances. Clipboard Markdown matched `review.md` by bytes, and all evidence ZIP file hashes matched. A bounded shared Governance discovery observed one eligible Firewall proposal with incomplete coverage. Live capture of that proposal, #145100, matched at Registry 66,538. [Browser evidence](evidence/firewall-live.json)
- Historical #128294 returned unavailable individual Governance evidence and produced no historical comparison. A separate signed Governance page of 30 terminal proposals in the observed Firewall topic contained no identifiable supported Firewall action. The mainnet sample did not establish a distinct terminal proposal with a retrievable payload. [Historical observation](evidence/firewall-terminal.json), [Bounded terminal search](evidence/terminal-candidates.json)
- All 24 collector observation records matched the preceding published manifest. Raw observation bytes for IDs 14 and 23 retained the published hashes. Collection remains disabled without an in-flight lease. Registry ingestion remains at 4,270 with fixed target 65,958. [Observation manifest](evidence/observations-1-24.json), [Reviewer state](evidence/reviewer-state-after), [Raw evidence checks](evidence/retained-raw-verified.json)

## Recover the Membership batch

Open the [Standalone review library](https://s45ab-wiaaa-aaaar-qcifq-cai.icp.net/) and expand **Capture queue and saved reviews**. Import the six portable cases from the archived recovery batch using **Import historical review case**. Reopen each as a historical review. The production walkthrough imported all six and downloaded a valid ZIP with six maps, six manifests and a batch index. File checksums, proposal identities and the Registry pin matched for every package. These browser checks made zero reviewer calls. [Recovery batch](../membership-reliability/evidence/recovered-membership-reviews.zip), [Import and download evidence](evidence/library-integrity.json)

The separately packaged diagnoses for #145091 through #145095 explain each failed removal prerequisite and already-present addition at Registry 66,344. Use these as historical evidence without a projected membership or map. The production library opened all five authentic diagnosis rows in an isolated browser seeded with the recovered records and exported a verified five-case batch without maps or reviewer calls. The archived diagnoses can be read directly from the ZIP. The comparison importer was exercised on the six portable comparisons. The live reviewer returned all eleven original-pin baselines. Separately signed Governance observations still showed all eleven Open during this walkthrough. Completed incoming-assignment and cross-proposal discovery evidence for the batch remains unavailable. All eleven reviews still require reviewer judgement. [Adverse batch](../membership-reliability/evidence/recovered-adverse-reviews.zip), [Adverse browser evidence](evidence/adverse-library.json), [Original-pin queries](evidence/recovered-pins.txt), [Separate Governance observations](evidence/governance-lifecycles.json)

## Funding hold

At the post-walkthrough sample, Activity had 395,240,120,000 liquid cycles and needed **245,095,778,712 more**. Inspector had 395,072,569,865 and needed **246,239,177,655 more**. Each calculation includes two 300,005,000,000-cycle prepayments and 44 days of observed idle burn. The suggested 300 billion cycles each covers those sampled gaps. Funding and new installation authorization are pending. Recheck both prepayments after funding and release Inspector before Activity. [Activity status](evidence/activity-final.txt), [Inspector status](evidence/inspector-final.txt)

## Repository integration

[IC Widgets PR #21](https://github.com/aodl/IC_Widgets/pull/21) was merged before [PR #22](https://github.com/aodl/IC_Widgets/pull/22). The integrated main tree matches the reviewed final runtime sources. [Integrated revision](https://github.com/aodl/IC_Widgets/commit/626022d8000c55b506d764fb812adabce01ca105), [Integrated CI](https://github.com/aodl/IC_Widgets/actions/runs/46635065704), [Nexus deployment and screenshots](https://github.com/aodl/Network_Nexus/tree/9359b49194de28bb04dc307e85c281edb242cbac/docs/production/firewall-review-20261201)
