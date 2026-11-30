# Proposal review · [#145052](https://dashboard.internetcomputer.org/proposal/145052)

Subnet [lhg73-sax6z-2zank-6oer2-575lz-zgbxx-ptudx-5korm-fy7we-kh4hl-pqe](https://dashboard.internetcomputer.org/network/subnets/lhg73-sax6z-2zank-6oer2-575lz-zgbxx-ptudx-5korm-fy7we-kh4hl-pqe)

## Proposer’s stated purpose · #145052

Replace nodes in subnet lhg73

Offboarding of the node providers 87m Neuron, LLC, Uvaca Labs LLC and Iancu Aurel, whose Gen1 remuneration schedules expire on December 14th 2026. Node \`ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae\` (Geeta Kalwani, bg1, Colombia) moves to subnet \`tdb26\` in the next round of proposals.

[Full proposer statement](https://dashboard.internetcomputer.org/proposal/145052)

## Summary

Add 2 and remove 2 nodes. The subnet remains at 13 nodes.

13 members · Add 2 · Remove 2 · Unchanged 11

Target subnet checked; assignments in the other 97 listed subnets were not checked.

## Evidence scope

Pinned Registry version **66,293**. Governance checked after the selected comparisons.

- #145052 · Open observed 2026-11-30 07:34:12.459 UTC

- Proposed membership is conditional on the pinned evidence. Full execution validity remains unverified.

## Review checks

Conservative availability model. The fault budget is floor((N − 1) / 3). Model departing nodes unavailable in the before-state and incoming nodes still synchronizing in the proposed state. The smaller margin applies. A margin below one triggers a warning. The cumulative case keeps all earlier arrivals unavailable while they remain in the subnet. These conditional margins do not establish global assignment, execution validity or actual liveness.

### Proposal #145052

Add and Remove are disjoint · Add duplicates 0 · Remove duplicates 0 · Membership preconditions · Incoming assignments could not be established across the Registry roster

Conditional margin · 2 additional faults tolerable · 3 would exceed the modeled budget

<details>
<summary>Instruction and margin arithmetic</summary>

- Duplicate Add principals · none
- Duplicate Remove principals · none
- Overlapping principals · none
- Individual proposal · lhg73-sax6z-2zank-6oer2-575lz-zgbxx-ptudx-5korm-fy7we-kh4hl-pqe · Before · 13 members, budget 4, modeled unavailable 2, remaining 2 · Proposed · 13 members, budget 4, modeled unavailable 2, remaining 2 · Limiting side: both states · Margin 2

</details>

Cross-proposal search pending.

## Map

![Map of registered node locations for the selected comparison](map.png)

Add (green) · Remove (red) · Unchanged (blue). 15 unique nodes across both states · 15/15 located. Positions use the registered data-center coordinates. The dotted halo indicates multiple node identities at the same coordinates.

Natural Earth map-unit boundaries are cartographic. Country shading uses recorded membership groups. Green shows increases and red shows decreases. A dashed border marks a country falling to zero. Small squares mark represented map units too small to see at the current zoom.

Changed sites · aw1 · 0 → 1 nodes · bc1 · 0 → 1 nodes · bg1 · 1 → 0 nodes · dl1 · 1 → 0 nodes

## Node changes

| Action | Node | Data center | Data center owner | Provider | Operator | Country |
| --- | --- | --- | --- | --- | --- | --- |
| Remove | [l3uqp-kuy6u-q7og4-oibsy-aisla-vu46q-hh3jr-fkmcb-cwthd-hymfj-cae](https://dashboard.internetcomputer.org/network/nodes/l3uqp-kuy6u-q7og4-oibsy-aisla-vu46q-hh3jr-fkmcb-cwthd-hymfj-cae) | [dl1](https://dashboard.internetcomputer.org/network/centers/dl1) | Flexential | [eipr5-izbom-neyqh-s3ec2-52eww-cyfpg-qfomg-3dpwj-4pffh-34xcu-7qe](https://dashboard.internetcomputer.org/network/provider/eipr5-izbom-neyqh-s3ec2-52eww-cyfpg-qfomg-3dpwj-4pffh-34xcu-7qe) | mw64v-jynex-7tu52-5a3te-ifbop-nh7y7-w7lno-ymmht-b7fmy-wfhha-gqe | United States (US) |
| Remove | [ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae](https://dashboard.internetcomputer.org/network/nodes/ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae) | [bg1](https://dashboard.internetcomputer.org/network/centers/bg1) | EdgeUno | [otzuu-dldzs-avvu2-qwowd-hdj73-aocy7-lacgi-carzj-m6f2r-ffluy-fae](https://dashboard.internetcomputer.org/network/provider/otzuu-dldzs-avvu2-qwowd-hdj73-aocy7-lacgi-carzj-m6f2r-ffluy-fae) | 74vhn-m7sov-ufexz-rjuzq-hgidx-jls6i-xufww-phun6-s4alk-mt3ha-5qe | Colombia (CO) |
| Add | [7cxax-hnjlw-qp45t-3k7y3-hlraz-bovyp-u2oyz-46ozt-x44dr-yhkb5-mqe](https://dashboard.internetcomputer.org/network/nodes/7cxax-hnjlw-qp45t-3k7y3-hlraz-bovyp-u2oyz-46ozt-x44dr-yhkb5-mqe) | [aw1](https://dashboard.internetcomputer.org/network/centers/aw1) | Tierpoint | [7a4u2-gevsy-5c5fs-hsgri-n2kdz-dxxwf-btcfp-jykro-l4y7c-7xky2-aqe](https://dashboard.internetcomputer.org/network/provider/7a4u2-gevsy-5c5fs-hsgri-n2kdz-dxxwf-btcfp-jykro-l4y7c-7xky2-aqe) | gv77f-r7ahj-gkbd3-6il3n-lfgb5-3ojpt-uxydp-5rdls-4xqam-upxju-2ae | United States (US) |
| Add | [hnjnm-p7kaw-pbp3a-i5osv-5sdcd-tutme-mmkcm-f3bax-jvkl3-cm5pe-5ae](https://dashboard.internetcomputer.org/network/nodes/hnjnm-p7kaw-pbp3a-i5osv-5sdcd-tutme-mmkcm-f3bax-jvkl3-cm5pe-5ae) | [bc1](https://dashboard.internetcomputer.org/network/centers/bc1) | Cyxtera | [7at4h-nhtvt-a4s55-jigss-wr2ha-ysxkn-e6w7x-7ggnm-qd3d5-ry66r-cae](https://dashboard.internetcomputer.org/network/provider/7at4h-nhtvt-a4s55-jigss-wr2ha-ysxkn-e6w7x-7ggnm-qd3d5-ry66r-cae) | feb2q-mgxwe-okz7r-juws2-mahg4-wflqu-oeflf-kvh4r-qaqit-hbqpg-uqe | Canada (CA) |

<details>
<summary>Other Nodes (11)</summary>

| Action | Node | Data center | Data center owner | Provider | Operator | Country |
| --- | --- | --- | --- | --- | --- | --- |
|  | [um4so-2axl2-74745-lhyhn-afhgh-yog7e-pcsso-mxxho-7x5ev-x65uz-eqe](https://dashboard.internetcomputer.org/network/nodes/um4so-2axl2-74745-lhyhn-afhgh-yog7e-pcsso-mxxho-7x5ev-x65uz-eqe) | [vl2](https://dashboard.internetcomputer.org/network/centers/vl2) | Data Inn | [vegae-c4chr-aetfj-7gzuh-c23sx-u2paz-vmvbn-bcage-pu7lu-mptnn-eqe](https://dashboard.internetcomputer.org/network/provider/vegae-c4chr-aetfj-7gzuh-c23sx-u2paz-vmvbn-bcage-pu7lu-mptnn-eqe) | inluf-zswst-3owy3-xklsg-jnn6r-izoj7-pf3il-fo33d-ghbka-lc34p-zqe | Lithuania (LT) |
|  | [r4642-fjh73-ltnlt-qhdcr-kfujl-v3up4-5pnci-o7zqi-set7a-pvi3p-5qe](https://dashboard.internetcomputer.org/network/nodes/r4642-fjh73-ltnlt-qhdcr-kfujl-v3up4-5pnci-o7zqi-set7a-pvi3p-5qe) | [hk1](https://dashboard.internetcomputer.org/network/centers/hk1) | Unicom | [r3yjn-kthmg-pfgmb-2fngg-5c7d7-t6kqg-wi37r-j7gy6-iee64-kjdja-jae](https://dashboard.internetcomputer.org/network/provider/r3yjn-kthmg-pfgmb-2fngg-5c7d7-t6kqg-wi37r-j7gy6-iee64-kjdja-jae) | vzsx4-ldpic-3zcoa-mfki2-gfsai-ok7ap-gb2sp-fxvaf-ckd7h-jluem-qqe | Hong Kong (HK) |
|  | [56ovz-lrvyd-gggsl-qtenl-uuokx-p7t3t-rg6mc-6lc5l-usfqb-fygiv-aqe](https://dashboard.internetcomputer.org/network/nodes/56ovz-lrvyd-gggsl-qtenl-uuokx-p7t3t-rg6mc-6lc5l-usfqb-fygiv-aqe) | [sc1](https://dashboard.internetcomputer.org/network/centers/sc1) | NEXTDC | [fwnmn-zn7yt-5jaia-fkxlr-dzwyu-keguq-npfxq-mc72w-exeae-n5thj-oae](https://dashboard.internetcomputer.org/network/provider/fwnmn-zn7yt-5jaia-fkxlr-dzwyu-keguq-npfxq-mc72w-exeae-n5thj-oae) | srrm2-zawrj-4euwg-w24k6-yiwlj-ln6r7-kxkgb-itaal-efw4m-fp36x-bqe | Australia (AU) |
|  | [5v4on-bsceg-rdgxe-zcqqf-l5wnq-fpxw7-x3ktj-3x4fs-o2cny-uzhor-vqe](https://dashboard.internetcomputer.org/network/nodes/5v4on-bsceg-rdgxe-zcqqf-l5wnq-fpxw7-x3ktj-3x4fs-o2cny-uzhor-vqe) | [jb2](https://dashboard.internetcomputer.org/network/centers/jb2) | Africa Data Centres | [nmdd6-rouxw-55leh-wcbkn-kejit-njvje-p4s6e-v64d3-nlbjb-vipul-mae](https://dashboard.internetcomputer.org/network/provider/nmdd6-rouxw-55leh-wcbkn-kejit-njvje-p4s6e-v64d3-nlbjb-vipul-mae) | 3bohy-zygmq-6novb-wm65r-3k3y2-deh42-7emld-zhqo7-xl2oa-iextm-fae | South Africa (ZA) |
|  | [c3xxv-clwfo-3pfn3-srt75-3wxn7-twfzm-7o5g6-pfvhd-rvsuj-47d3c-2qe](https://dashboard.internetcomputer.org/network/nodes/c3xxv-clwfo-3pfn3-srt75-3wxn7-twfzm-7o5g6-pfvhd-rvsuj-47d3c-2qe) | [ge1](https://dashboard.internetcomputer.org/network/centers/ge1) | HighDC | [7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe](https://dashboard.internetcomputer.org/network/provider/7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe) | yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae | Switzerland (CH) |
|  | [pdo46-iehoo-x2gfu-t5qu5-y3e64-cdymo-eioop-h6f4a-zebwa-fenb4-xae](https://dashboard.internetcomputer.org/network/nodes/pdo46-iehoo-x2gfu-t5qu5-y3e64-cdymo-eioop-h6f4a-zebwa-fenb4-xae) | [nm1](https://dashboard.internetcomputer.org/network/centers/nm1) | Rivram | [ulyfm-vkxtj-o42dg-e4nam-l4tzf-37wci-ggntw-4ma7y-d267g-ywxi6-iae](https://dashboard.internetcomputer.org/network/provider/ulyfm-vkxtj-o42dg-e4nam-l4tzf-37wci-ggntw-4ma7y-d267g-ywxi6-iae) | mpmyf-juliu-5qwcu-ofamg-es7ug-4mjt4-w5lht-dbrfb-ualjm-hcwmn-pae | India (IN) |
|  | [bptaj-nejw4-osqqa-zwrej-ysl2o-5ffgj-hkjr6-2w6fi-jczex-vjutw-iae](https://dashboard.internetcomputer.org/network/nodes/bptaj-nejw4-osqqa-zwrej-ysl2o-5ffgj-hkjr6-2w6fi-jczex-vjutw-iae) | [ta2](https://dashboard.internetcomputer.org/network/centers/ta2) | Telia DC | [3oqw6-vmpk2-mlwlx-52z5x-e3p7u-fjlcw-yxc34-lf2zq-6ub2f-v63hk-lae](https://dashboard.internetcomputer.org/network/provider/3oqw6-vmpk2-mlwlx-52z5x-e3p7u-fjlcw-yxc34-lf2zq-6ub2f-v63hk-lae) | y3nsb-fnmit-izacl-h6xxg-djjye-lgpll-hpsot-oztv7-ezzge-7w2ot-nqe | Estonia (EE) |
|  | [cpywp-n4j5f-ja44p-oykxm-umz7h-fk6v2-rowix-bkwc4-ly4fw-tvu6c-mae](https://dashboard.internetcomputer.org/network/nodes/cpywp-n4j5f-ja44p-oykxm-umz7h-fk6v2-rowix-bkwc4-ly4fw-tvu6c-mae) | [sg2](https://dashboard.internetcomputer.org/network/centers/sg2) | Telin | [6nbcy-kprg6-ax3db-kh3cz-7jllk-oceyh-jznhs-riguq-fvk6z-6tsds-rqe](https://dashboard.internetcomputer.org/network/provider/6nbcy-kprg6-ax3db-kh3cz-7jllk-oceyh-jznhs-riguq-fvk6z-6tsds-rqe) | qffmn-uqkl2-uuw6l-jo5i6-obdek-tix6f-u4odv-j3265-pcpcn-jy5le-lae | Singapore (SG) |
|  | [u6j47-wepye-qtjf3-vkvnv-q6nfc-a3wky-grxp6-wbjuy-xejgs-qalg4-4ae](https://dashboard.internetcomputer.org/network/nodes/u6j47-wepye-qtjf3-vkvnv-q6nfc-a3wky-grxp6-wbjuy-xejgs-qalg4-4ae) | [sh1](https://dashboard.internetcomputer.org/network/centers/sh1) | Digital Realty | [bvcsg-3od6r-jnydw-eysln-aql7w-td5zn-ay5m6-sibd2-jzojt-anwag-mqe](https://dashboard.internetcomputer.org/network/provider/bvcsg-3od6r-jnydw-eysln-aql7w-td5zn-ay5m6-sibd2-jzojt-anwag-mqe) | lgp6d-brhlv-35izu-khc6p-rfszo-zdwng-xbtkh-xyvjg-y3due-7ha7t-uae | Sweden (SE) |
|  | [uzy2p-nvzre-vqaov-qj7vj-bznwn-mllrr-t25mo-lbody-dgyf4-o5rj7-sqe](https://dashboard.internetcomputer.org/network/nodes/uzy2p-nvzre-vqaov-qj7vj-bznwn-mllrr-t25mo-lbody-dgyf4-o5rj7-sqe) | [lj1](https://dashboard.internetcomputer.org/network/centers/lj1) | Posita.si | [wdjjk-blh44-lxm74-ojj43-rvgf4-j5rie-nm6xs-xvnuv-j3ptn-25t4v-6ae](https://dashboard.internetcomputer.org/network/provider/wdjjk-blh44-lxm74-ojj43-rvgf4-j5rie-nm6xs-xvnuv-j3ptn-25t4v-6ae) | gl27f-y5srq-yy5ot-v4x5z-y2a2s-sgoor-l4gjg-qv4x4-v2olb-dz4dc-wae | Slovenia (SI) |
|  | [23kbh-5xqrz-2avco-tddeh-p6724-shtvz-rg3nq-d7rhu-ztedb-vki46-dqe](https://dashboard.internetcomputer.org/network/nodes/23kbh-5xqrz-2avco-tddeh-p6724-shtvz-rg3nq-d7rhu-ztedb-vki46-dqe) | [ty1](https://dashboard.internetcomputer.org/network/centers/ty1) | Equinix | [sixix-2nyqd-t2k2v-vlsyz-dssko-ls4hl-hyij4-y7mdp-ja6cj-nsmpf-yae](https://dashboard.internetcomputer.org/network/provider/sixix-2nyqd-t2k2v-vlsyz-dssko-ls4hl-hyij4-y7mdp-ja6cj-nsmpf-yae) | cqjev-4qb7l-xv373-jfmhi-73n3a-cxhst-p6okb-vywwc-a4zbi-6sf3u-bae | Japan (JP) |

</details>

## Decentralisation

Arrows show before → proposed. A single value is unchanged.

### Distinct entities represented

The number of distinct entities represented in the subnet.

| Continent | Country | Data center | Data center owner | Provider | Operator |
| --- | --- | --- | --- | --- | --- |
| 6 → 5 | 13 | 13 | 13 | 13 | 13 |

### Largest group size

The most subnet nodes sharing one value, such as one provider or one country label.

| Continent | Country | Data center | Data center owner | Provider | Operator |
| --- | --- | --- | --- | --- | --- |
| 5 | 1 | 1 | 1 | 1 | 1 |

### Nakamoto coefficients

How many of the largest registered groups together contain more than one-third of the subnet's nodes? Each state uses floor(N / 3) + 1. Recorded groups do not establish independent ownership, subnet safety, execution validity or Target Topology compliance.

Node threshold: 5.

| Continent | Country | Data center | Data center owner | Provider | Operator |
| --- | --- | --- | --- | --- | --- |
| 1 | 5 | 5 | 5 | 5 | 5 |

### Distances between registered node locations

Straight-line geographic distances calculated from registered data-center coordinates, counting each pair of nodes once. These are not measured network latency or health.

| Shortest | Average | Longest |
| --- | --- | --- |
| 376.0 km | 8,638.5 km → 8,129.0 km | 19,325.9 km → 16,449.5 km |

78 of 78 pairs before and proposed.

No current Target Topology thresholds, exceptions or applicability are assumed.

<details>
<summary>Recorded country membership</summary>

| Country (recorded token) | Subnet members |
| --- | --- |
| Australia (AU) | 1 |
| Canada (CA) | 0 → 1 |
| Switzerland (CH) | 1 |
| Colombia (CO) | 1 → 0 |
| Estonia (EE) | 1 |
| Hong Kong (HK) | 1 |
| India (IN) | 1 |
| Japan (JP) | 1 |
| Lithuania (LT) | 1 |
| Sweden (SE) | 1 |
| Singapore (SG) | 1 |
| Slovenia (SI) | 1 |
| United States (US) | 1 |
| South Africa (ZA) | 1 |

</details>

## Sources and calculation

Membership preview revision `6e35a194c80f1465aad45ba817d7d984399f6cbc5796e56dae3a37f776ee2a03`.

Calculation input SHA-256 `2609f67bb5a973831ea7555a643461609eba5c16bb0d6c970b2d218eeb7570b3` · analysis v5.

The replicated calculation digest identifies the exact submitted evidence and scope. Source receipts identify the separate Registry and Governance observations.

- #145052 executable payload SHA-256 bf29f45ead44cc05fd03cd711c287ab4bcbaf433c5f98171c1dd40b1ffda17ae

<details>
<summary>Exact distance evidence in metres</summary>

| Distance | Before | Proposed |
| --- | --- | --- |
| Shortest | 375993 | 375993 |
| Average | 8638482 | 8129027 |
| Longest | 19325937 | 16449469 |

</details>

<details>
<summary>Registered geography evidence</summary>

| Data center | Original Registry region | Country token |
| --- | --- | --- |
| [dl1](https://dashboard.internetcomputer.org/network/centers/dl1) | North America,US,Texas | US |
| [bg1](https://dashboard.internetcomputer.org/network/centers/bg1) | South America,CO,Bogota | CO |
| [aw1](https://dashboard.internetcomputer.org/network/centers/aw1) | North America,US,Pennsylvania | US |
| [bc1](https://dashboard.internetcomputer.org/network/centers/bc1) | North America,CA,British Columbia | CA |
| [vl2](https://dashboard.internetcomputer.org/network/centers/vl2) | Europe,LT,Vilnius | LT |
| [hk1](https://dashboard.internetcomputer.org/network/centers/hk1) | Asia,HK,HongKong | HK |
| [sc1](https://dashboard.internetcomputer.org/network/centers/sc1) | Oceania,AU,Queensland | AU |
| [jb2](https://dashboard.internetcomputer.org/network/centers/jb2) | Africa,ZA,Gauteng | ZA |
| [ge1](https://dashboard.internetcomputer.org/network/centers/ge1) | Europe,CH,Geneva | CH |
| [nm1](https://dashboard.internetcomputer.org/network/centers/nm1) | Asia,IN,Navi Mumbai | IN |
| [ta2](https://dashboard.internetcomputer.org/network/centers/ta2) | Europe,EE,Tallinn | EE |
| [sg2](https://dashboard.internetcomputer.org/network/centers/sg2) | Asia,SG,Singapore | SG |
| [sh1](https://dashboard.internetcomputer.org/network/centers/sh1) | Europe,SE,Stockholm | SE |
| [lj1](https://dashboard.internetcomputer.org/network/centers/lj1) | Europe,SI,Ljubljana | SI |
| [ty1](https://dashboard.internetcomputer.org/network/centers/ty1) | Asia,JP,Tokyo | JP |

</details>

<details>
<summary>Membership and Registry source receipts (60)</summary>

| Evidence stage | ID | Method | Item | Canister | Observed at | Argument SHA-256 | Reply SHA-256 | Bytes | Rejection |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Membership preview · Governance | 1 | get\_proposal\_info | 145052 | rrkah-fqaaa-aaaaa-aaaaq-cai | 2026-11-30 07:33:26.621 UTC | 9d690d7b919d2bb04a21edaf4f5be2dc2763bd9b1f44a8d0665535bf81fba2af | 772d78f6313eb380e6f8c5a7084f3967ae9240120982b1c95f8ab58d3d71f2cd | 8175 | — |
| Membership preview · Registry | 2 | get\_latest\_version | Registry head | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:29.215 UTC | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 | ce048495087282a26f444584866c0203429077b356561eed970a1f40765ef6a8 | 4 | — |
| Membership preview · Registry | 3 | get\_value (reused receipt) | subnet\_list | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:19.896 UTC | baee923243361f57d96c6a36ceeaf02a170299209885d02d50688f3c26475363 | e700ca41381ba571f790b439875b923b4845fc269cfdb27ba1cb7dff6643f2b1 | 3055 | — |
| Membership preview · Registry | 4 | get\_value | subnet\_record\_lhg73-sax6z-2zank-6oer2-575lz-zgbxx-ptudx-5korm-fy7we-kh4hl-pqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:32.684 UTC | 8919b802df16347c2849f1aa03437ed2eec0597d94252fdf976f25e184f46194 | b3502eeee230834478714f3cc605c90b79d7f0c97d08356797054e1ed7c41e9b | 499 | — |
| Membership preview · Registry | 5 | get\_value | node\_record\_l3uqp-kuy6u-q7og4-oibsy-aisla-vu46q-hh3jr-fkmcb-cwthd-hymfj-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:35.300 UTC | 04808be484fde71e2288b6a3ad4aae4dded3d83dd5a0c00357a13898c0e66e60 | ba72c7798e9900de02512adc6ed4590f368a08bbf11f47b7eb017751546239cd | 184 | — |
| Membership preview · Registry | 6 | get\_value | node\_record\_7cxax-hnjlw-qp45t-3k7y3-hlraz-bovyp-u2oyz-46ozt-x44dr-yhkb5-mqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:35.300 UTC | 7f6c4270f573d3cb06834443ea89037555ee9611dbc85beb971c69c3f9c5441c | 1c718b05124e43144394fcc951f0bfed26aefd36895ad7745ec579b5d08b9459 | 176 | — |
| Membership preview · Registry | 7 | get\_value | node\_record\_ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:35.300 UTC | 64f3b064af6372676af74d5cb99b9effbce35ad49e7a1a7a711bc7a71f2abed9 | 11a9dc1913a930569372269e0a0e600e4245152b282254012f01ee91bd1a941d | 174 | — |
| Membership preview · Registry | 8 | get\_value | node\_record\_hnjnm-p7kaw-pbp3a-i5osv-5sdcd-tutme-mmkcm-f3bax-jvkl3-cm5pe-5ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:35.300 UTC | 9fbd83463f1f2e32d4288c443c204884171b035a8e9f4d4649b4c397196e1ed1 | d70e7080d9aaa6d44c17bcd1d644a29991b158f24dcd25c186afbad6ba4df081 | 180 | — |
| Membership preview · Registry | 9 | get\_value | api\_boundary\_node\_l3uqp-kuy6u-q7og4-oibsy-aisla-vu46q-hh3jr-fkmcb-cwthd-hymfj-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:38.583 UTC | b0a57eaa5604f6656443bcfbc09b75a28fbfac446cc8c2921cd6740af4f68346 | 1de10c641f4863a968d06466c07a4c5fd94e6570d5d3d278b117f206bb9bcc3f | 91 | — |
| Membership preview · Registry | 10 | get\_value | api\_boundary\_node\_7cxax-hnjlw-qp45t-3k7y3-hlraz-bovyp-u2oyz-46ozt-x44dr-yhkb5-mqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:38.583 UTC | 830ca71dbcb499389f095beaf68c2165481f6e8818a85a1c996ff83678112437 | 4cac2e2925ebe159b4cdc6c5d313237131eb83ca1b9941151a7e37045f997853 | 91 | — |
| Membership preview · Registry | 11 | get\_value | api\_boundary\_node\_ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:38.583 UTC | 5d1b4cb60abd1739612dfa7aabd6ae4d6c066509df8c7b9af079a66118100996 | 22415f8dd7e08ff95e66908457a351d5c685e9336063f23687e32e173db0e845 | 91 | — |
| Membership preview · Registry | 12 | get\_value | api\_boundary\_node\_hnjnm-p7kaw-pbp3a-i5osv-5sdcd-tutme-mmkcm-f3bax-jvkl3-cm5pe-5ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:38.583 UTC | c299696e30b3421b1ba08e772e2d8dc15f09a7674ec6e3805b93bf17ef07723e | f3d5267dc65dc4a289f9cec2c3e193fed7470877c057e8e519645f2c626c3bcb | 91 | — |
| Membership preview · Governance | 13 | get\_proposal\_info | 145052 | rrkah-fqaaa-aaaaa-aaaaq-cai | 2026-11-30 07:33:41.435 UTC | 9d690d7b919d2bb04a21edaf4f5be2dc2763bd9b1f44a8d0665535bf81fba2af | 772d78f6313eb380e6f8c5a7084f3967ae9240120982b1c95f8ab58d3d71f2cd | 8175 | — |
| Registry enrichment · Selected comparison | 1 | get\_value (reused receipt) | node\_record\_l3uqp-kuy6u-q7og4-oibsy-aisla-vu46q-hh3jr-fkmcb-cwthd-hymfj-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:35.300 UTC | 04808be484fde71e2288b6a3ad4aae4dded3d83dd5a0c00357a13898c0e66e60 | ba72c7798e9900de02512adc6ed4590f368a08bbf11f47b7eb017751546239cd | 184 | — |
| Registry enrichment · Selected comparison | 2 | get\_value (reused receipt) | node\_record\_7cxax-hnjlw-qp45t-3k7y3-hlraz-bovyp-u2oyz-46ozt-x44dr-yhkb5-mqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:35.300 UTC | 7f6c4270f573d3cb06834443ea89037555ee9611dbc85beb971c69c3f9c5441c | 1c718b05124e43144394fcc951f0bfed26aefd36895ad7745ec579b5d08b9459 | 176 | — |
| Registry enrichment · Selected comparison | 3 | get\_value (reused receipt) | node\_record\_ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:35.300 UTC | 64f3b064af6372676af74d5cb99b9effbce35ad49e7a1a7a711bc7a71f2abed9 | 11a9dc1913a930569372269e0a0e600e4245152b282254012f01ee91bd1a941d | 174 | — |
| Registry enrichment · Selected comparison | 4 | get\_value (reused receipt) | node\_record\_hnjnm-p7kaw-pbp3a-i5osv-5sdcd-tutme-mmkcm-f3bax-jvkl3-cm5pe-5ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:35.300 UTC | 9fbd83463f1f2e32d4288c443c204884171b035a8e9f4d4649b4c397196e1ed1 | d70e7080d9aaa6d44c17bcd1d644a29991b158f24dcd25c186afbad6ba4df081 | 180 | — |
| Registry enrichment · Selected comparison | 5 | get\_value | node\_record\_um4so-2axl2-74745-lhyhn-afhgh-yog7e-pcsso-mxxho-7x5ev-x65uz-eqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:47.769 UTC | fe07ee6f72ff14a8c17e832af059cb7d5432e7e3a2be4b7605fd521f09e02c63 | 7ee1073c571a814425d9a3eaccc228e9f61d49869b840c91943b57666a46e259 | 168 | — |
| Registry enrichment · Selected comparison | 6 | get\_value | node\_record\_r4642-fjh73-ltnlt-qhdcr-kfujl-v3up4-5pnci-o7zqi-set7a-pvi3p-5qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:47.769 UTC | 3ef3bd1b28ee96787e9bec6f9c8cf1368bdf4fa89cbb361fe2cb16d674c9139b | 55333eaf157df7dfca7f9a8a9a2b8e72622fdac5125c2f3c9ad48dde7b152609 | 174 | — |
| Registry enrichment · Selected comparison | 7 | get\_value | node\_record\_56ovz-lrvyd-gggsl-qtenl-uuokx-p7t3t-rg6mc-6lc5l-usfqb-fygiv-aqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:47.769 UTC | c0b7b9bed77ff623ab2af3aab3fff0583f85504639f8f932e016b31fd9d885ba | 0b33bf5e215686a22a6a1bb23c23fe799ffe5955dc6dce3aa4c1cedbb4c42bd8 | 235 | — |
| Registry enrichment · Selected comparison | 8 | get\_value | node\_record\_5v4on-bsceg-rdgxe-zcqqf-l5wnq-fpxw7-x3ktj-3x4fs-o2cny-uzhor-vqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:47.769 UTC | f0cc02b62c502f13d55610f26af03e26cc74a5ea45420f8ac1316335ae7df336 | a06f38c0c566f30d69e4834b917a71c1f84d618dc17bbddb36b424a19a1cb287 | 180 | — |
| Registry enrichment · Selected comparison | 9 | get\_value | node\_record\_c3xxv-clwfo-3pfn3-srt75-3wxn7-twfzm-7o5g6-pfvhd-rvsuj-47d3c-2qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:47.769 UTC | 55b5e5cc11a4a19e4949f83f07fde6c7ec0f26df45b9ef0a36465331a8a503bd | 2c9b34981f72bbe521e6b79c8f97b97e26a7d32e3a5ce600bddccf0df27cbebd | 172 | — |
| Registry enrichment · Selected comparison | 10 | get\_value | node\_record\_pdo46-iehoo-x2gfu-t5qu5-y3e64-cdymo-eioop-h6f4a-zebwa-fenb4-xae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:47.769 UTC | 97e4729f914ab89cd573a78a490cfa235d370d624e1ab20d0bc376c471039630 | da72dddd0b698b717cdb309823cb9669ac070baa604099b7f07502c08886cf0d | 180 | — |
| Registry enrichment · Selected comparison | 11 | get\_value | node\_record\_bptaj-nejw4-osqqa-zwrej-ysl2o-5ffgj-hkjr6-2w6fi-jczex-vjutw-iae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:47.769 UTC | 537bcf859a8c86ecbd51741a0e22ac5a99321c54ec263538a3323b15f60d17e7 | 191799a13ebf7d817c3bfec60176125a95bacdd620401a45540036101cb568b8 | 174 | — |
| Registry enrichment · Selected comparison | 12 | get\_value | node\_record\_cpywp-n4j5f-ja44p-oykxm-umz7h-fk6v2-rowix-bkwc4-ly4fw-tvu6c-mae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:47.769 UTC | 5265db40e609261e86ca32e4e359fc48e8e522ea958e613a3719017558077b14 | bd189234d55eea75f0c0f84e6a2d68168ed3d62a15cb0786b713a83cb6bf68a1 | 182 | — |
| Registry enrichment · Selected comparison | 13 | get\_value | node\_record\_u6j47-wepye-qtjf3-vkvnv-q6nfc-a3wky-grxp6-wbjuy-xejgs-qalg4-4ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:53.953 UTC | eadaf380e4b2a815c7b387c64584ebe28d02d0ff64fb083785778fcd0ab6479c | ad39897d292411486f7071ed4e8a4315332beeb9d700c4516748398e1d1a815a | 184 | — |
| Registry enrichment · Selected comparison | 14 | get\_value | node\_record\_uzy2p-nvzre-vqaov-qj7vj-bznwn-mllrr-t25mo-lbody-dgyf4-o5rj7-sqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:53.953 UTC | 82e199c4b5aed16434466520dca77b0fdd3c6c1e6a8d65d63af312cd0c08aa2d | 108d5a1f9553ddc46d751b9077931e7c2965a49d2adb085285e0682e6944f9ea | 178 | — |
| Registry enrichment · Selected comparison | 15 | get\_value | node\_record\_23kbh-5xqrz-2avco-tddeh-p6724-shtvz-rg3nq-d7rhu-ztedb-vki46-dqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:53.953 UTC | fd787b8aab0ddf0aa2b397053124b4e09bd7785f0a74cc10ce35dd309d8f276e | 6bd20db413c2cd283ece9b7ac9ad79204893f45fd238a8ab25fbec64c3217581 | 180 | — |
| Registry enrichment · Selected comparison | 16 | get\_value | node\_operator\_record\_cqjev-4qb7l-xv373-jfmhi-73n3a-cxhst-p6okb-vywwc-a4zbi-6sf3u-bae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:57.047 UTC | f5879082110d5fa8559458ad426a3d71a3b4918410c70cec8d0b491b1d8ebde4 | a9774eaf2940ff011d989d5ad018cb6a3c9ee6c4ff556b759dfbbafcd31a2130 | 111 | — |
| Registry enrichment · Selected comparison | 17 | get\_value | node\_operator\_record\_3bohy-zygmq-6novb-wm65r-3k3y2-deh42-7emld-zhqo7-xl2oa-iextm-fae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:57.047 UTC | a75284f8e96e2949886455e3c10bf5a6bde75b67ed7b2577064107296455d417 | 55f1550a690609159b3bdbc1d34f5c1a122b5c43252024d19d08f8f461ff4185 | 111 | — |
| Registry enrichment · Selected comparison | 18 | get\_value | node\_operator\_record\_qffmn-uqkl2-uuw6l-jo5i6-obdek-tix6f-u4odv-j3265-pcpcn-jy5le-lae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:57.047 UTC | 3565f6c78bb8383488255a3929f75141ede5544ccfe286786dfe69bf7f40f905 | e53f77b016e39d1d0a758bda9b26af9a11d135e423d87c38b66b010e1d1a38b1 | 111 | — |
| Registry enrichment · Selected comparison | 19 | get\_value | node\_operator\_record\_mw64v-jynex-7tu52-5a3te-ifbop-nh7y7-w7lno-ymmht-b7fmy-wfhha-gqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:57.047 UTC | 435b831cfb21a0dc75d1a3e961b5565c589ab1007453c27bce33a469c0b5e26a | 9e807809b50c46f444d850166529b66e5d0d22c627909bae03e84e0cf4465284 | 111 | — |
| Registry enrichment · Selected comparison | 20 | get\_value | node\_operator\_record\_srrm2-zawrj-4euwg-w24k6-yiwlj-ln6r7-kxkgb-itaal-efw4m-fp36x-bqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:57.047 UTC | 1289b1a61051610235d670250bebcaa0d73cb116093f15acbedaeb03575c1526 | 3aea40e782647273540a97a57fd901e889f6feff88d8d0d75923e6c8739036c6 | 111 | — |
| Registry enrichment · Selected comparison | 21 | get\_value | node\_operator\_record\_lgp6d-brhlv-35izu-khc6p-rfszo-zdwng-xbtkh-xyvjg-y3due-7ha7t-uae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:57.047 UTC | 02d578575c838fbf892ee270b6d61e162552f43a164478e4b674525f5ee176d3 | 8b2fbe78cc4b1377882bb74555264106dd4c5970f199b579868fc3e5a41245fc | 111 | — |
| Registry enrichment · Selected comparison | 22 | get\_value | node\_operator\_record\_yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:57.047 UTC | d730489bd2e3e8cb1d72d4b082828fc4242d134737598b190bcc8320d135bb1f | ca9c6270a2eee12e05feddf03db98b6bf0b4a8fbf273f3fafd675530655505f2 | 111 | — |
| Registry enrichment · Selected comparison | 23 | get\_value | node\_operator\_record\_inluf-zswst-3owy3-xklsg-jnn6r-izoj7-pf3il-fo33d-ghbka-lc34p-zqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:57.047 UTC | db963d6b42b52fde37ec160d2f5c074f19ba05fd485dfb53682ac7b60a9b6bb7 | 6c29570765b5e28bde723db52d3434ac9135f3dd4bc530bf64fe796deedfc8c0 | 111 | — |
| Registry enrichment · Selected comparison | 24 | get\_value | node\_operator\_record\_vzsx4-ldpic-3zcoa-mfki2-gfsai-ok7ap-gb2sp-fxvaf-ckd7h-jluem-qqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:59.887 UTC | 126d760bde65d26db1c9e6a89494b17a44fae2769aa6bf3bac4a01f8c465bb70 | 44bc513d4b155b70e86714f0ee2c47539051d6ba62b09dcb59ce3fe14f54d003 | 133 | — |
| Registry enrichment · Selected comparison | 25 | get\_value | node\_operator\_record\_mpmyf-juliu-5qwcu-ofamg-es7ug-4mjt4-w5lht-dbrfb-ualjm-hcwmn-pae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:59.887 UTC | e8c55ef40d8134d226c496ba5db9728b527ff7b8c66ab85d5eac75c1491c7288 | 6a7dbb73f28bf7888c6b63b45b52abcd8bdaecd4663cec1e90dff9b30aeae692 | 107 | — |
| Registry enrichment · Selected comparison | 26 | get\_value | node\_operator\_record\_y3nsb-fnmit-izacl-h6xxg-djjye-lgpll-hpsot-oztv7-ezzge-7w2ot-nqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:59.887 UTC | 53fdfb08bc7a444bfe6805525cc0554b3a07238ea8c2b98c09bd4a85ae20291a | d74a8dbe03152bdf56919d32cdd0b0a01feefc013142cbe7e02bae6551a79863 | 109 | — |
| Registry enrichment · Selected comparison | 27 | get\_value | node\_operator\_record\_gl27f-y5srq-yy5ot-v4x5z-y2a2s-sgoor-l4gjg-qv4x4-v2olb-dz4dc-wae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:59.887 UTC | c5a6e52ff3a6370c1f633260809be033d121a32fe3fc1b5fbb5ed6bcb5b798ad | 1fa4d72537af8fbd1798916221dde161175a7fad9a85f05b40e303dc74d705c1 | 111 | — |
| Registry enrichment · Selected comparison | 28 | get\_value | node\_operator\_record\_feb2q-mgxwe-okz7r-juws2-mahg4-wflqu-oeflf-kvh4r-qaqit-hbqpg-uqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:59.887 UTC | 9f700368720ad6ea34429bdf81b4dcbda86361b57339ca138688f6c1125bb191 | 7e64a27610eb75b185bd42c8f4ee7e3dcb79dd3380076f7f4cc347a425bfa766 | 111 | — |
| Registry enrichment · Selected comparison | 29 | get\_value | node\_operator\_record\_gv77f-r7ahj-gkbd3-6il3n-lfgb5-3ojpt-uxydp-5rdls-4xqam-upxju-2ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:59.887 UTC | 71a1191f1966fa293580de83f81c4367a11e4dd53b06d629f2c140e8883d72d4 | e0828ab63c0c80dec7122041e3ce1984995a05e3497af07e0c18507d098e354a | 111 | — |
| Registry enrichment · Selected comparison | 30 | get\_value | node\_operator\_record\_74vhn-m7sov-ufexz-rjuzq-hgidx-jls6i-xufww-phun6-s4alk-mt3ha-5qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:33:59.887 UTC | 341d55dd27af2df81f3ee80c21465e7afd3a56b4f35c6fbe129cd0ce3ba091a5 | 7cc16fdeca19609bc25143e25feb9b2028e20b6270ec3cb61ff94675e080c589 | 109 | — |
| Registry enrichment · Selected comparison | 31 | get\_value | data\_center\_record\_aw1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:02.482 UTC | 18760514ce53a2e1e96dbac1c9bfaa7f9d4787839ba67a0cdf76a1335fa2073d | 3cd52213b7bc77e6139224f60af324ff592e82bec8650d916a3dc4274a1e821d | 65 | — |
| Registry enrichment · Selected comparison | 32 | get\_value | data\_center\_record\_bc1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:02.482 UTC | 10198f8f5d78330c5fd0d6f8490f3d9bf0076f516a6757785546348e19de2084 | 356705da5622503db0720e5fde5815a73e5511644f85d746124a5579b8c5f48c | 67 | — |
| Registry enrichment · Selected comparison | 33 | get\_value | data\_center\_record\_bg1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:02.482 UTC | 2658b69f5eec7e0ed2b84aa4251a15d15424f81b7be2c6c604b299dbf2bac910 | 41ef43fcfc58c21c6720fbf415a343bf3b0ab4c1816e5f633d48a310d11f69e1 | 57 | — |
| Registry enrichment · Selected comparison | 34 | get\_value | data\_center\_record\_dl1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:02.482 UTC | 7715cdfa89b71b08febb197eca1028b15d6506213e744cf2b8e1ff290c69406c | 570fa1dfc7c9ae7e05f1781a760e9c465be126482cc23cd77369d86b3b103dfe | 59 | — |
| Registry enrichment · Selected comparison | 35 | get\_value | data\_center\_record\_ge1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:02.482 UTC | a8ffe81e11e3207d2b55fe80a530d8f11ce395c5391dbe71166d5d8dc58cdb8b | cf19de915d1348d931b735f33a2ec23f23ef6e7aea7b95136c21521ae239a39c | 49 | — |
| Registry enrichment · Selected comparison | 36 | get\_value | data\_center\_record\_hk1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:02.482 UTC | ca62ec4a45461a77d154c336383814a9cd6ba455f45afbd1daf22c0f1d9b3a20 | a0623e80bc5fc3d5997b639dc9df02b6b416761e26f48d8a04c020945680943e | 49 | — |
| Registry enrichment · Selected comparison | 37 | get\_value | data\_center\_record\_jb2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:02.482 UTC | e02ba8e8168b6d9e2d1a28a2c45b0a76eb7830f2455bfefcd41da75a8c95d502 | c3de5004f3e0bab997fdb6a247ebeebcefdf8185b1d61f52ed5b634cf48f2fa9 | 63 | — |
| Registry enrichment · Selected comparison | 38 | get\_value | data\_center\_record\_lj1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:02.482 UTC | 17c35343b14ee5419ffcae0a5458bf73aa543bf93cd93a7c56af35def05f3f09 | 5f6dae6011b9f61e3f1c0a7710009816800e54292d1ffc313b541ab4b5d6e9db | 55 | — |
| Registry enrichment · Selected comparison | 39 | get\_value | data\_center\_record\_nm1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:06.118 UTC | 566cb3da6c2efe977741a315b13756730746878338039c1c27c7ca26558f10f6 | 9a733b9f0173f0ea07b5c547c98b810e13255a83f31f7be6fa6eb161ccd22e76 | 52 | — |
| Registry enrichment · Selected comparison | 40 | get\_value | data\_center\_record\_sc1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:06.118 UTC | f1bf35addd44f680144c4496c7310aa2fb3668e0594bd4a23ba94156d4be1a2f | f6eb434904757db5ba0765775edb48f20eabc6f2c54a2e87823351cff4d164d6 | 54 | — |
| Registry enrichment · Selected comparison | 41 | get\_value | data\_center\_record\_sg2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:06.118 UTC | a89477d9226f390d76aba8a64aa8b71e6411c219e451c251e8a7ec5636899d52 | 0d3290d1ccdb4c626e713c0792a49174ba2c9a5e6c26b497a6bf424caf4f7bc5 | 49 | — |
| Registry enrichment · Selected comparison | 42 | get\_value | data\_center\_record\_sh1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:06.118 UTC | 634af1449b40f634e8a64b2ec4b500925093fc897cf5f9e02ee617a52370efc9 | 5efaa12dbed1f6f6ec61857abab3f001b8e7c8193e92b72642dbe71707ae36c9 | 60 | — |
| Registry enrichment · Selected comparison | 43 | get\_value | data\_center\_record\_ta2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:06.118 UTC | 1bbe87b7f6c888b965ce664ed008636f807584e8513e8ab9de59cf7f26c1586e | 657ac5bb67a5a177a95839ecc47da108483804f91d73ab9d15795af35862975a | 52 | — |
| Registry enrichment · Selected comparison | 44 | get\_value | data\_center\_record\_ty1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:06.118 UTC | cd16dd058a6881ddc359708b0ca5b9c9672546428b33f1d8a8f77699c2739762 | 562ce9f18179c196651cb665a7ff23f21e4030b94edd71891bb896fd5ba3957e | 47 | — |
| Registry enrichment · Selected comparison | 45 | get\_value | data\_center\_record\_vl2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:06.118 UTC | 3f32c706badf7696fefe7bc9fed1ecd71ba3f7fad7710e0e3755ca8d0c825d18 | 7a1b478834c3448ddca33a5f3741b0fa644083d770e870406c686cca473cc2aa | 52 | — |
| Registry enrichment · Selected comparison | 46 | get\_value | nns\_subnet\_id | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 07:34:09.282 UTC | a1fdf3325bc846b961c0e0cff8a8f88a549269a2f3d0a1cf1f430e594e7224f9 | 74ca3bc2b0e0a7a0f6c02c9a4f286cbd1616ef3b3ce2cae7ecf2495d691d6154 | 37 | — |
| Final Governance verification | 47 | get\_proposal\_info | 145052 | rrkah-fqaaa-aaaaa-aaaaq-cai | 2026-11-30 07:34:12.459 UTC | 9d690d7b919d2bb04a21edaf4f5be2dc2763bd9b1f44a8d0665535bf81fba2af | 5defcd84cb7a0ccbaaba229432fa9ba3f45fda3e6b283c402b6924c29ad70370 | 8175 | — |

</details>
