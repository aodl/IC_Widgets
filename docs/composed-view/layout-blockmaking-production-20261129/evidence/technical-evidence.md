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

Pinned Registry version **66,288**. Governance checked after the selected comparisons.

- #145052 · Open observed 2026-11-29 21:18:50.186 UTC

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

Governance check incomplete · Cross-proposal search was still in progress when this report was prepared.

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

Membership preview revision `82057d8b8208f3e68924f4373b5bfea5f2c6e3bfecbb0a17a44a932f5087b6de`.

Calculation input SHA-256 `6bc2b7b89ec55e0fe38a862b5a80e91621b8178e646a9ba04d6f5a7b46ab43f2` · analysis v5.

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
| Membership preview · Governance | 1 | get\_proposal\_info | 145052 | rrkah-fqaaa-aaaaa-aaaaq-cai | 2026-11-29 21:18:09.152 UTC | 9d690d7b919d2bb04a21edaf4f5be2dc2763bd9b1f44a8d0665535bf81fba2af | f96d228339c60632891bd310f6fb74dd1765754e48a166604d8c2fa4e4562300 | 8175 | — |
| Membership preview · Registry | 2 | get\_latest\_version | Registry head | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:11.835 UTC | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 | cbfce960c273bfb8a29f747ec316e233dff26815fccbea12aa5ce50c6fb34ec6 | 4 | — |
| Membership preview · Registry | 3 | get\_value (reused receipt) | subnet\_list | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:17:57.736 UTC | 6da19ce4d5765834595ddb6fc0f8eecdd25602e8b938b2d66d7333bdcdd7a857 | e700ca41381ba571f790b439875b923b4845fc269cfdb27ba1cb7dff6643f2b1 | 3055 | — |
| Membership preview · Registry | 4 | get\_value | subnet\_record\_lhg73-sax6z-2zank-6oer2-575lz-zgbxx-ptudx-5korm-fy7we-kh4hl-pqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:14.456 UTC | ffa6196f52afb04d92af8a25cd3d001e3840449880cced4f86b9b0cf82ef01f4 | b3502eeee230834478714f3cc605c90b79d7f0c97d08356797054e1ed7c41e9b | 499 | — |
| Membership preview · Registry | 5 | get\_value | node\_record\_l3uqp-kuy6u-q7og4-oibsy-aisla-vu46q-hh3jr-fkmcb-cwthd-hymfj-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:17.085 UTC | 16808747108da15f14bf1e0727245399f329ae74518adc463f0cf67f498500a7 | ba72c7798e9900de02512adc6ed4590f368a08bbf11f47b7eb017751546239cd | 184 | — |
| Membership preview · Registry | 6 | get\_value | node\_record\_7cxax-hnjlw-qp45t-3k7y3-hlraz-bovyp-u2oyz-46ozt-x44dr-yhkb5-mqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:17.085 UTC | 7b1819f97f9dc00b582088be6682f5aaa8bf6eef788fb7c7af39de4cb62452d9 | 1c718b05124e43144394fcc951f0bfed26aefd36895ad7745ec579b5d08b9459 | 176 | — |
| Membership preview · Registry | 7 | get\_value | node\_record\_ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:17.085 UTC | d7c8f4cbdf6aab877485c23ae60447950b42ee1e4dd904953000e831ed17913b | 11a9dc1913a930569372269e0a0e600e4245152b282254012f01ee91bd1a941d | 174 | — |
| Membership preview · Registry | 8 | get\_value | node\_record\_hnjnm-p7kaw-pbp3a-i5osv-5sdcd-tutme-mmkcm-f3bax-jvkl3-cm5pe-5ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:17.085 UTC | c7a48d5e893da7282168dc7dc979985774cd285ae8abb29e70c1ec2da5d0f6b4 | d70e7080d9aaa6d44c17bcd1d644a29991b158f24dcd25c186afbad6ba4df081 | 180 | — |
| Membership preview · Registry | 9 | get\_value | api\_boundary\_node\_l3uqp-kuy6u-q7og4-oibsy-aisla-vu46q-hh3jr-fkmcb-cwthd-hymfj-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:19.647 UTC | 603a76a73744c883729e1886c5721af4d106cc128e7a833178d7555badbe474b | e7d000d498e89b851e53df6f8a8aa5c93abc21e99fca027f397b88f0ff18eaed | 91 | — |
| Membership preview · Registry | 10 | get\_value | api\_boundary\_node\_7cxax-hnjlw-qp45t-3k7y3-hlraz-bovyp-u2oyz-46ozt-x44dr-yhkb5-mqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:19.647 UTC | 6b5b01456ec3c595f840884aa017f6851724bf4900e81701f223e71d9f391eb4 | 4fa626193a021701e84cb1bd632740ba1920b3c6d9e8169c48d46463c67349d3 | 91 | — |
| Membership preview · Registry | 11 | get\_value | api\_boundary\_node\_ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:19.647 UTC | 860634cdf5dd7f68e527c31bcceeeadec8ccb67bc0bad633fa1aa3918a54da01 | e5c629cc5e5ee348301505a3b39c6a4d1946a594fdb664eafb40b7ac3d82a7c9 | 91 | — |
| Membership preview · Registry | 12 | get\_value | api\_boundary\_node\_hnjnm-p7kaw-pbp3a-i5osv-5sdcd-tutme-mmkcm-f3bax-jvkl3-cm5pe-5ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:19.647 UTC | 8974e61a9a7e95eb14951c975c0d652cd321a9e79a5bd59b4f3a0a5423d55391 | da8ceb697a0c2ed7f13ea3a2927b8bfbef026244556f0a19c07e88a40a55c252 | 91 | — |
| Membership preview · Governance | 13 | get\_proposal\_info | 145052 | rrkah-fqaaa-aaaaa-aaaaq-cai | 2026-11-29 21:18:23.130 UTC | 9d690d7b919d2bb04a21edaf4f5be2dc2763bd9b1f44a8d0665535bf81fba2af | eee5647dc9520ac809a64733ed4bea501a717388e37c5a33a78a330b6ec7ca81 | 8175 | — |
| Registry enrichment · Selected comparison | 1 | get\_value (reused receipt) | node\_record\_l3uqp-kuy6u-q7og4-oibsy-aisla-vu46q-hh3jr-fkmcb-cwthd-hymfj-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:17.085 UTC | 16808747108da15f14bf1e0727245399f329ae74518adc463f0cf67f498500a7 | ba72c7798e9900de02512adc6ed4590f368a08bbf11f47b7eb017751546239cd | 184 | — |
| Registry enrichment · Selected comparison | 2 | get\_value (reused receipt) | node\_record\_7cxax-hnjlw-qp45t-3k7y3-hlraz-bovyp-u2oyz-46ozt-x44dr-yhkb5-mqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:17.085 UTC | 7b1819f97f9dc00b582088be6682f5aaa8bf6eef788fb7c7af39de4cb62452d9 | 1c718b05124e43144394fcc951f0bfed26aefd36895ad7745ec579b5d08b9459 | 176 | — |
| Registry enrichment · Selected comparison | 3 | get\_value (reused receipt) | node\_record\_ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:17.085 UTC | d7c8f4cbdf6aab877485c23ae60447950b42ee1e4dd904953000e831ed17913b | 11a9dc1913a930569372269e0a0e600e4245152b282254012f01ee91bd1a941d | 174 | — |
| Registry enrichment · Selected comparison | 4 | get\_value (reused receipt) | node\_record\_hnjnm-p7kaw-pbp3a-i5osv-5sdcd-tutme-mmkcm-f3bax-jvkl3-cm5pe-5ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:17.085 UTC | c7a48d5e893da7282168dc7dc979985774cd285ae8abb29e70c1ec2da5d0f6b4 | d70e7080d9aaa6d44c17bcd1d644a29991b158f24dcd25c186afbad6ba4df081 | 180 | — |
| Registry enrichment · Selected comparison | 5 | get\_value | node\_record\_um4so-2axl2-74745-lhyhn-afhgh-yog7e-pcsso-mxxho-7x5ev-x65uz-eqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:29.119 UTC | eacebb49c52436ec3e7fc2fbd57f93fd42ede35f31314915d576d1bef42d3e7e | 7ee1073c571a814425d9a3eaccc228e9f61d49869b840c91943b57666a46e259 | 168 | — |
| Registry enrichment · Selected comparison | 6 | get\_value | node\_record\_r4642-fjh73-ltnlt-qhdcr-kfujl-v3up4-5pnci-o7zqi-set7a-pvi3p-5qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:29.119 UTC | 46ad04084d397104b343367f88df93c3883d87f0e04f288f2735cfd788a628b1 | 55333eaf157df7dfca7f9a8a9a2b8e72622fdac5125c2f3c9ad48dde7b152609 | 174 | — |
| Registry enrichment · Selected comparison | 7 | get\_value | node\_record\_56ovz-lrvyd-gggsl-qtenl-uuokx-p7t3t-rg6mc-6lc5l-usfqb-fygiv-aqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:29.119 UTC | 208b467e8ef1207f87a0d60903c4f25ecbd032f5e807ac8fdd7d282f6dc104d1 | 0b33bf5e215686a22a6a1bb23c23fe799ffe5955dc6dce3aa4c1cedbb4c42bd8 | 235 | — |
| Registry enrichment · Selected comparison | 8 | get\_value | node\_record\_5v4on-bsceg-rdgxe-zcqqf-l5wnq-fpxw7-x3ktj-3x4fs-o2cny-uzhor-vqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:29.119 UTC | 30dffd5309a7a3c49eb138efd64061d6732dd197a9fcd1c1c11d9097992b2ff6 | a06f38c0c566f30d69e4834b917a71c1f84d618dc17bbddb36b424a19a1cb287 | 180 | — |
| Registry enrichment · Selected comparison | 9 | get\_value | node\_record\_c3xxv-clwfo-3pfn3-srt75-3wxn7-twfzm-7o5g6-pfvhd-rvsuj-47d3c-2qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:29.119 UTC | 05705cc859b047a92f85763cc8a27175a0a35ab6d0ab46bed5f83b05d5b9c32a | 2c9b34981f72bbe521e6b79c8f97b97e26a7d32e3a5ce600bddccf0df27cbebd | 172 | — |
| Registry enrichment · Selected comparison | 10 | get\_value | node\_record\_pdo46-iehoo-x2gfu-t5qu5-y3e64-cdymo-eioop-h6f4a-zebwa-fenb4-xae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:29.119 UTC | 59b7187a7f25d85d08ad271e59380f7cc56c2a077fcb699687cb27b967514476 | da72dddd0b698b717cdb309823cb9669ac070baa604099b7f07502c08886cf0d | 180 | — |
| Registry enrichment · Selected comparison | 11 | get\_value | node\_record\_bptaj-nejw4-osqqa-zwrej-ysl2o-5ffgj-hkjr6-2w6fi-jczex-vjutw-iae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:29.119 UTC | c52d33801118fd54e2c43d3892e92b6f73842bff0f56c2e7b01d1e9cae35b019 | 191799a13ebf7d817c3bfec60176125a95bacdd620401a45540036101cb568b8 | 174 | — |
| Registry enrichment · Selected comparison | 12 | get\_value | node\_record\_cpywp-n4j5f-ja44p-oykxm-umz7h-fk6v2-rowix-bkwc4-ly4fw-tvu6c-mae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:29.119 UTC | d157bdf94050390d0c399ca4ab7bab2a860fabc388dc894a2f8ca0fe9294f23b | bd189234d55eea75f0c0f84e6a2d68168ed3d62a15cb0786b713a83cb6bf68a1 | 182 | — |
| Registry enrichment · Selected comparison | 13 | get\_value | node\_record\_u6j47-wepye-qtjf3-vkvnv-q6nfc-a3wky-grxp6-wbjuy-xejgs-qalg4-4ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:31.665 UTC | 86960d031ec66256501ad855c70597d124dfa7490e2e2208ee3231f7d13a3299 | ad39897d292411486f7071ed4e8a4315332beeb9d700c4516748398e1d1a815a | 184 | — |
| Registry enrichment · Selected comparison | 14 | get\_value | node\_record\_uzy2p-nvzre-vqaov-qj7vj-bznwn-mllrr-t25mo-lbody-dgyf4-o5rj7-sqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:31.665 UTC | 923d6ea9820c9dec955979d0aaea689f2d4f0c392910da0af9868ea444e6cab3 | 108d5a1f9553ddc46d751b9077931e7c2965a49d2adb085285e0682e6944f9ea | 178 | — |
| Registry enrichment · Selected comparison | 15 | get\_value | node\_record\_23kbh-5xqrz-2avco-tddeh-p6724-shtvz-rg3nq-d7rhu-ztedb-vki46-dqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:31.665 UTC | a56ea84515b881fcd4b4843be15254ea9a023ac9cd56f120e0b512e8459f4db8 | 6bd20db413c2cd283ece9b7ac9ad79204893f45fd238a8ab25fbec64c3217581 | 180 | — |
| Registry enrichment · Selected comparison | 16 | get\_value | node\_operator\_record\_cqjev-4qb7l-xv373-jfmhi-73n3a-cxhst-p6okb-vywwc-a4zbi-6sf3u-bae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:34.679 UTC | b32c307a1a32163cdc02dda9a33c38450aecf660154d145edd2321789558a5e5 | a9774eaf2940ff011d989d5ad018cb6a3c9ee6c4ff556b759dfbbafcd31a2130 | 111 | — |
| Registry enrichment · Selected comparison | 17 | get\_value | node\_operator\_record\_3bohy-zygmq-6novb-wm65r-3k3y2-deh42-7emld-zhqo7-xl2oa-iextm-fae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:34.679 UTC | 3e7282062c64b716577761e921dd9a2b01d33256576255b62f0a173980ab6086 | 55f1550a690609159b3bdbc1d34f5c1a122b5c43252024d19d08f8f461ff4185 | 111 | — |
| Registry enrichment · Selected comparison | 18 | get\_value | node\_operator\_record\_qffmn-uqkl2-uuw6l-jo5i6-obdek-tix6f-u4odv-j3265-pcpcn-jy5le-lae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:34.679 UTC | 56dfa2d77d94faa5702b74e21782c79c860729d261cf57844ffb8b355b10836e | e53f77b016e39d1d0a758bda9b26af9a11d135e423d87c38b66b010e1d1a38b1 | 111 | — |
| Registry enrichment · Selected comparison | 19 | get\_value | node\_operator\_record\_mw64v-jynex-7tu52-5a3te-ifbop-nh7y7-w7lno-ymmht-b7fmy-wfhha-gqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:34.679 UTC | 535b553717b32d7ac7d62a9fbac69a291efbe940c3414ec4e6d90c1c82f88577 | 9e807809b50c46f444d850166529b66e5d0d22c627909bae03e84e0cf4465284 | 111 | — |
| Registry enrichment · Selected comparison | 20 | get\_value | node\_operator\_record\_srrm2-zawrj-4euwg-w24k6-yiwlj-ln6r7-kxkgb-itaal-efw4m-fp36x-bqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:34.679 UTC | 1afdbeb1d13b803cc4756650ebd064075c688c5dcebedeb0f845a317f250badd | 3aea40e782647273540a97a57fd901e889f6feff88d8d0d75923e6c8739036c6 | 111 | — |
| Registry enrichment · Selected comparison | 21 | get\_value | node\_operator\_record\_lgp6d-brhlv-35izu-khc6p-rfszo-zdwng-xbtkh-xyvjg-y3due-7ha7t-uae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:34.679 UTC | feba2f00ccee764c6755bdef5592cc70c7292e0b0b3303f1faf030290a2c8f74 | 8b2fbe78cc4b1377882bb74555264106dd4c5970f199b579868fc3e5a41245fc | 111 | — |
| Registry enrichment · Selected comparison | 22 | get\_value | node\_operator\_record\_yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:34.679 UTC | 67a15b7db1b96e679727803bdd7153045714b2e5db2bb89e35f4619cf1cfd25e | ca9c6270a2eee12e05feddf03db98b6bf0b4a8fbf273f3fafd675530655505f2 | 111 | — |
| Registry enrichment · Selected comparison | 23 | get\_value | node\_operator\_record\_inluf-zswst-3owy3-xklsg-jnn6r-izoj7-pf3il-fo33d-ghbka-lc34p-zqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:34.679 UTC | da6e2ac77926fb47592f5fb76e40b5b8bd1c2713350fa21d9fd46bfe830e9e5c | 6c29570765b5e28bde723db52d3434ac9135f3dd4bc530bf64fe796deedfc8c0 | 111 | — |
| Registry enrichment · Selected comparison | 24 | get\_value | node\_operator\_record\_vzsx4-ldpic-3zcoa-mfki2-gfsai-ok7ap-gb2sp-fxvaf-ckd7h-jluem-qqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:39.045 UTC | 1cbde9048f172f72f2bb8f684d38e10c2230d6d8e61d104e57f2185c4aacb938 | 44bc513d4b155b70e86714f0ee2c47539051d6ba62b09dcb59ce3fe14f54d003 | 133 | — |
| Registry enrichment · Selected comparison | 25 | get\_value | node\_operator\_record\_mpmyf-juliu-5qwcu-ofamg-es7ug-4mjt4-w5lht-dbrfb-ualjm-hcwmn-pae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:39.045 UTC | ea9ba6d420c763482b4004c426339f6f81ebffc61c25af811d135e36d387793b | 6a7dbb73f28bf7888c6b63b45b52abcd8bdaecd4663cec1e90dff9b30aeae692 | 107 | — |
| Registry enrichment · Selected comparison | 26 | get\_value | node\_operator\_record\_y3nsb-fnmit-izacl-h6xxg-djjye-lgpll-hpsot-oztv7-ezzge-7w2ot-nqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:39.045 UTC | 54c111b6bdca617dfe7da5edaa0608d205219527a94d3ea10d388d3ef57ec043 | d74a8dbe03152bdf56919d32cdd0b0a01feefc013142cbe7e02bae6551a79863 | 109 | — |
| Registry enrichment · Selected comparison | 27 | get\_value | node\_operator\_record\_gl27f-y5srq-yy5ot-v4x5z-y2a2s-sgoor-l4gjg-qv4x4-v2olb-dz4dc-wae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:39.045 UTC | 116f03840a9fe581515a47c13b21a0dee4bd44a1851a7ca8bae0537d2d344486 | 1fa4d72537af8fbd1798916221dde161175a7fad9a85f05b40e303dc74d705c1 | 111 | — |
| Registry enrichment · Selected comparison | 28 | get\_value | node\_operator\_record\_feb2q-mgxwe-okz7r-juws2-mahg4-wflqu-oeflf-kvh4r-qaqit-hbqpg-uqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:39.045 UTC | c12b2ee6f70b48de6307d38cd7ecfc7526669cce22c1a964034c8a59765d16ba | 7e64a27610eb75b185bd42c8f4ee7e3dcb79dd3380076f7f4cc347a425bfa766 | 111 | — |
| Registry enrichment · Selected comparison | 29 | get\_value | node\_operator\_record\_gv77f-r7ahj-gkbd3-6il3n-lfgb5-3ojpt-uxydp-5rdls-4xqam-upxju-2ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:39.045 UTC | 95ae804781f931a985b0224cdec8cfc1abefc762ea6c31ebe669390514cea987 | e0828ab63c0c80dec7122041e3ce1984995a05e3497af07e0c18507d098e354a | 111 | — |
| Registry enrichment · Selected comparison | 30 | get\_value | node\_operator\_record\_74vhn-m7sov-ufexz-rjuzq-hgidx-jls6i-xufww-phun6-s4alk-mt3ha-5qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:39.045 UTC | f66811253b04f9efce94f7067ee44b48e911306831d431940c99558a8f20db70 | 7cc16fdeca19609bc25143e25feb9b2028e20b6270ec3cb61ff94675e080c589 | 109 | — |
| Registry enrichment · Selected comparison | 31 | get\_value | data\_center\_record\_aw1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:41.798 UTC | 3e29ae557cf04c430ef33a348d3234bb5c68d3002843938dea47032bdf0fe7de | 3cd52213b7bc77e6139224f60af324ff592e82bec8650d916a3dc4274a1e821d | 65 | — |
| Registry enrichment · Selected comparison | 32 | get\_value | data\_center\_record\_bc1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:41.798 UTC | 43a8e0bbebb8e39ee2690534f7cb04ad918ef79171c0b801918d636833c4b723 | 356705da5622503db0720e5fde5815a73e5511644f85d746124a5579b8c5f48c | 67 | — |
| Registry enrichment · Selected comparison | 33 | get\_value | data\_center\_record\_bg1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:41.798 UTC | 99ac5856a12d6ba92606edb8e084880396d87e8c2f96eee7b3d46744f3ccf465 | 41ef43fcfc58c21c6720fbf415a343bf3b0ab4c1816e5f633d48a310d11f69e1 | 57 | — |
| Registry enrichment · Selected comparison | 34 | get\_value | data\_center\_record\_dl1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:41.798 UTC | eecf55e1cdf27ce65e463fd6807e1306c6940e1cd0d05bf4435f71f626e9a6d1 | 570fa1dfc7c9ae7e05f1781a760e9c465be126482cc23cd77369d86b3b103dfe | 59 | — |
| Registry enrichment · Selected comparison | 35 | get\_value | data\_center\_record\_ge1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:41.798 UTC | 790fa62894a6cf82277500879ba3aa64130cda3ecf104bdefab7c46449c085f9 | cf19de915d1348d931b735f33a2ec23f23ef6e7aea7b95136c21521ae239a39c | 49 | — |
| Registry enrichment · Selected comparison | 36 | get\_value | data\_center\_record\_hk1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:41.798 UTC | 0b1e0363da9cc9829a780f27dbb15e41bf517d05edb28578539f35d65408f13e | a0623e80bc5fc3d5997b639dc9df02b6b416761e26f48d8a04c020945680943e | 49 | — |
| Registry enrichment · Selected comparison | 37 | get\_value | data\_center\_record\_jb2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:41.798 UTC | 7c50878f059a5931df6da4705cfcf3949ea6a052782dc0552b0865e25fc6509c | c3de5004f3e0bab997fdb6a247ebeebcefdf8185b1d61f52ed5b634cf48f2fa9 | 63 | — |
| Registry enrichment · Selected comparison | 38 | get\_value | data\_center\_record\_lj1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:41.798 UTC | 5aff7c30524c88c8d1b8399e02cb940b39d7ce673d67842c3a347e3042c83763 | 5f6dae6011b9f61e3f1c0a7710009816800e54292d1ffc313b541ab4b5d6e9db | 55 | — |
| Registry enrichment · Selected comparison | 39 | get\_value | data\_center\_record\_nm1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:44.283 UTC | 283ff3e3d7f73cef46d922f5fafea0dce40cef4e8aac96adf45de704424bf994 | 9a733b9f0173f0ea07b5c547c98b810e13255a83f31f7be6fa6eb161ccd22e76 | 52 | — |
| Registry enrichment · Selected comparison | 40 | get\_value | data\_center\_record\_sc1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:44.283 UTC | 54ecfa0b9aa7644aadae704f8e47747b30ecf0f5b476e30fd8b3aef42766a12f | f6eb434904757db5ba0765775edb48f20eabc6f2c54a2e87823351cff4d164d6 | 54 | — |
| Registry enrichment · Selected comparison | 41 | get\_value | data\_center\_record\_sg2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:44.283 UTC | 23e36c9aac19bc9048ef43a21250b57b2258d69d7751a0eef234044bc3d2a374 | 0d3290d1ccdb4c626e713c0792a49174ba2c9a5e6c26b497a6bf424caf4f7bc5 | 49 | — |
| Registry enrichment · Selected comparison | 42 | get\_value | data\_center\_record\_sh1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:44.283 UTC | 8c476c4a5a61f160bb967a6a4e4f2eae52b33880357c27eb1ebc52f5206a85e4 | 5efaa12dbed1f6f6ec61857abab3f001b8e7c8193e92b72642dbe71707ae36c9 | 60 | — |
| Registry enrichment · Selected comparison | 43 | get\_value | data\_center\_record\_ta2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:44.283 UTC | 4619f14ae5a206fcd63dbf0fa4a5b443aea19a475aeb8cca69dc7793d83c2c38 | 657ac5bb67a5a177a95839ecc47da108483804f91d73ab9d15795af35862975a | 52 | — |
| Registry enrichment · Selected comparison | 44 | get\_value | data\_center\_record\_ty1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:44.283 UTC | 9b054b50eb0509cf286ad5a47dea4efc2f26b3bef3d239d6a02d96840daa037e | 562ce9f18179c196651cb665a7ff23f21e4030b94edd71891bb896fd5ba3957e | 47 | — |
| Registry enrichment · Selected comparison | 45 | get\_value | data\_center\_record\_vl2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:44.283 UTC | d0c53da181c20385d71d76580a4e66e950edd9355ea6e067555aee026d94847b | 7a1b478834c3448ddca33a5f3741b0fa644083d770e870406c686cca473cc2aa | 52 | — |
| Registry enrichment · Selected comparison | 46 | get\_value | nns\_subnet\_id | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-29 21:18:47.112 UTC | 894536eeb5eca4163c99ffa99928458aa84dd78e4d01456ff402e0b92f298a78 | 74ca3bc2b0e0a7a0f6c02c9a4f286cbd1616ef3b3ce2cae7ecf2495d691d6154 | 37 | — |
| Final Governance verification | 47 | get\_proposal\_info | 145052 | rrkah-fqaaa-aaaaa-aaaaq-cai | 2026-11-29 21:18:50.186 UTC | 9d690d7b919d2bb04a21edaf4f5be2dc2763bd9b1f44a8d0665535bf81fba2af | 2dab3c732d5fa7928b2b71f9e80840b456f2059584881990495138f88328b33f | 8175 | — |

</details>
