# Boundary Membership production release

On 1 December 2026, Reviewer, Inspector and Standalone were upgraded in that order from the exact authorized packages for [IC Widgets PR #23](https://github.com/aodl/IC_Widgets/pull/23). The installed runtime source revision is `64d056ef196fb350b40f2feeeb7395b07c702948`. The verified merge commit is `835a271f65ff54268ff2d5f96347aee8a80382d6`. This record adds documentation only.

| Component | Installed gzip SHA-256 | Settled UTC | Observed installation-window cycle decrease | Final liquid cycles | Additional idle days after fallback and other reserves |
| --- | --- | --- | ---: | ---: | ---: |
| Reviewer | `6bb5c33adaa0bf06b9a396f9a410add1611dfb6c05aa7709140030b93204561e` | 20:05:45.306363 | 48,941,844,010 | 2,187,701,877,736 | 73.22 |
| Inspector | `e58f769c16f810b282bea32b27058ed2a6fbf9aa1d1712149bce2e77c5673681` | 20:06:09.871627 | 5,668,831,219 | 683,388,157,992 | 378.33 |
| Standalone | `25898df7f5c88a41a99cdc8dfc2d6a1bbda8d47553c32cf729df37dea960df4e` | 20:08:42.207661 | 18,612,022,512 | 2,500,042,912,518 | 616.65 |
| Activity | `92a315f5bc008530d60edc96e7e824b2859c022136847658262da6a0aba4a12d` | Retained | None | 689,864,733,110 | Outside rollout |
| Map | `002c881e1cd1894a3810292d0b91e6f8470907a1aab3c8a623189dd916349804` | Retained | None | 410,654,202,161 | Outside rollout |
| Host | `d4f0e5a28b26ac4508463e065fd3974629a540e77c80748bff6b61c7983f5668` | Retained | None | 2,271,311,416,724 | Outside rollout |
| Performance | `df7cfc9b3483f3d7020d6974ea940d8c0ff8386d683ec36cd00fd13047fd8a4c` | Retained | None | 405,933,513,378 | Outside rollout |

Activity and Map retain the exact preceding production modules. Their reviewed terminology-only candidate packages are deferred. The other out-of-scope targets received no changes. [Approved manifest and preceding hashes](evidence/manifest.json)

The fresh preflight matched all candidate and predecessor hashes, controller sets, management settings and certified placements. Each install retained both full prepayments before dispatch, freezing reserves, 14 estimated additional idle days, and the 50-billion-cycle Reviewer floor where applicable. After each install, the settled balance still covered full rollback and applicable reserves. Installation-window decreases include ordinary cycle use. Final sample started at 2026-12-01T20:10:39Z. [Preflight](evidence/preflight-metrics.json) · [Final balances](evidence/final-metrics.json) · [Final placements](evidence/final-placements.json)

## Verification

- The disabled Reviewer collector had no active lease. All 24 observation manifests matched their preceding digests. Registry ingestion remains at 4,270 with fixed target 65,958. No settings or controllers changed. [Collector](evidence/collection_status.json) · [Registry checkpoint](evidence/registry_status.json)
- The live composed Inspector showed the current registered role roster at a checked Registry pin and returned descriptive coefficients 1, 2, 7, 4, 4, 7 in report dimension order. The running browser used the preceding Activity and Map. [Live pool check](evidence/current-pool-verified.json)
- From a cached disposable observation, the preceding production Activity sent single and combined selections to the corrected Inspector. Those proposal requests were intercepted before live dispatch. The six retained Registry 66,565 cases reopened in the production host with their original inputs, configuration evidence, coefficient rows, selection and map hashes. No historical before-state was reacquired. Checkpoint capture and exact original-pin resumption were covered by the exact-package rehearsal. [Historical replay](evidence/browser.json) · [Exact checkpoint rehearsal](https://github.com/aodl/IC_Widgets/blob/b56be0ef8c448e82a1d61fce5083d9a08fc2df60/corrected/rollback-rehearsal.log)
- The installed Standalone reopened retained Subnet Membership #145087 at Registry 66,344 and verified its review/map ZIP. Recorded Firewall #145100 reproduced its expected hash and verified the evidence ZIP, without reviewer calls. [Standalone smoke tests](evidence/standalone-smoke.json)
- Inspector and Standalone responses and bundles passed certification version 2. Standalone root retained its restrictive framing policy. Firewall retained the exact Network Nexus frame ancestor. [Inspector certification](evidence/inspector-certified.json) · [Standalone certification](evidence/standalone-certified.json)

Rollback, if later required, restores Standalone, Inspector, then Reviewer using the exact preceding packages and the established reserve gates. No rollback was needed. Replacement inventory remains deferred.
