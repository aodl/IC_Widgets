# Proposal review · [#145285](https://dashboard.internetcomputer.org/proposal/145285)

**VOTE**: Pending

**TLDR**: I recommend rejection until the selected operator records can be checked. Their absence from this review leaves the dependency unresolved.

The instruction requests removal of provider 7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe in Governance. Removal changes the Governance entry. It leaves Registry operator records, physical nodes, subnet memberships and Boundary roles in place.

This comparison uses a development fixture.

Accepted before-state · Registry 67059 · Open.

The dependency check is incomplete because a selected operator record was unavailable. The dependency check covers the selected Registry records.

| Field | Observed | Proposed |
| --- | --- | --- |
| Provider registration | <del>Registered</del> | <ins>Absent</ins> |
| Reward destination | <del>820d21432aa9960c2c437a67f64113603ae06d8dcc337e4dea8b21b5ad30bcea</del> | <ins>Absent</ins> |

0 registered nodes established among 1 selected IDs. Operator populations remain outside this check.

| Selected node | Registry record | Operator | Assignment |
| --- | --- | --- | --- |
| bxtlc-zjvai | Unchecked | Unresolved | Unchecked |

<details>
<summary>Source observations</summary>

Development fixture. Source access was controlled for verification.

Proposal reply replayed 2026-12-07 22:32:56.643 UTC.

Governance register replies replayed 2026-12-07 22:32:59.306 UTC and 2026-12-07 22:33:01.197 UTC.

</details>
