# Proposal review · [#145285](https://dashboard.internetcomputer.org/proposal/145285)

**VOTE**: Pending

**TLDR**: I recommend rejecting the removal. The operator records still reference this provider. Update those references before removing the provider.

The instruction requests removal of provider 7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe in Governance. Removal changes the Governance entry. It leaves Registry operator records, physical nodes, subnet memberships and Boundary roles in place.

This comparison uses a development fixture.

Accepted before-state · Registry 67059 · Open.

Remaining operator dependency yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae. The operator’s node population has not been established. The dependency check covers the selected Registry records.

| Field | Observed | Proposed |
| --- | --- | --- |
| Provider registration | <del>Registered</del> | <ins>Absent</ins> |
| Reward destination | <del>820d21432aa9960c2c437a67f64113603ae06d8dcc337e4dea8b21b5ad30bcea</del> | <ins>Absent</ins> |

0 registered nodes established among 1 selected IDs. Operator populations remain outside this check.

| Selected node | Registry record | Operator | Assignment |
| --- | --- | --- | --- |
| bxtlc-zjvai | Unchecked | Unresolved | Unchecked |

- Operator `yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae` · ge1 · observed provider `7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe`

<details>
<summary>Source observations</summary>

Development fixture. Source access was controlled for verification.

Proposal reply replayed 2026-12-07 22:32:56.643 UTC.

Governance register replies replayed 2026-12-07 22:32:59.306 UTC and 2026-12-07 22:33:01.197 UTC.

</details>
