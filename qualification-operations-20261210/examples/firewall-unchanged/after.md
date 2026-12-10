# Firewall review - Proposal [145100](https://dashboard.internetcomputer.org/proposal/145100)

Add firewall rules - firewall\_rules\_replica\_nodes

Disposable fixture observation. Initial lifecycle Open at 2026-12-01 01:34:10.570 UTC. Final lifecycle Open at 2026-12-01 01:34:10.570 UTC.

Expected result hash matches. 6 to 7 ordered rules at Registry 6.

- New scoped allowance: 2600:c00:2:100::/64 / TCP 9090.

- Repeats listed allowance: 2001:4c08:2003:b09::/64 / TCP 9090 (overlap at positions 0).

- Repeats listed allowance: 2602:fb2b::/36 / TCP 9090 (overlap at positions 0).

Same-scope discovery has not been run.

This review covers the selected Registry scope. At the inspected revision the Registry rules compile as TCP, with omitted or unspecified direction included inbound. The ReplicaNodes scope also includes relevant unassigned and CloudEngine roles. Other scopes, generated rules, user qualifiers, templates, defaults, software versions and catch-up can change effective access. Prefix and port overlap alone does not decide reachability, ownership, authentication or operational need.

## Reviewer judgement

No judgement recorded.
