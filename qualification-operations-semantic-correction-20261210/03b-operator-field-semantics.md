# Proposal review · [#145281](https://dashboard.internetcomputer.org/proposal/145281)

**VOTE**: Pending

**TLDR**: The update sets the legacy allowance to one and the rewardable type1 count to four. The type-specific maximums and data centre stay as recorded. These changes do not establish how many nodes the operator can register.

The instruction requests an update to operator yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae.

This comparison uses a development fixture.

Accepted before-state · Registry 67059 · Adopted, pending execution.

The instruction sets the legacy node allowance. That value alone does not establish registration capacity. The supplied rewardable-node counts replace the recorded totals for the operator. With node rewards enabled, the audited admission code checks type-specific maximum rewardable-node counts, subject to exceptions.

| Field | Observed | Proposed |
| --- | --- | --- |
| Legacy node allowance | <del>14</del> | <ins>1</ins> |
| Rewardable nodes | <del>type1.1 × 14</del> | <ins>type1 × 4</ins> |

- Operator `yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae` · ge1 · observed provider `7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe`

<details>
<summary>Comparison scope and qualifications</summary>

The comparison covers the fields of the audited Registry mutation. Other schema fields and Registry execution invariants were not evaluated.

The table compares effective values at the pin. Fields omitted by the instruction retain their current values under the audited mutation.

Operator and node checks cover only the selected records. Other dependencies have not been ruled out.

</details>

<details>
<summary>Source observations</summary>

Development fixture. Source access was controlled for verification.

Proposal reply replayed 2026-12-07 22:32:36.359 UTC.

Governance register replies replayed 2026-12-07 22:32:39.577 UTC and 2026-12-07 22:32:41.663 UTC.

</details>
