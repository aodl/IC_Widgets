# Proposal review · [#145102](https://dashboard.internetcomputer.org/proposal/145102)

Subnet [tdb26-jop6k-aogll-7ltgs-eruif-6kk7m-qpktf-gdiqx-mxtrf-vb5e6-eqe](https://dashboard.internetcomputer.org/network/subnets/tdb26-jop6k-aogll-7ltgs-eruif-6kk7m-qpktf-gdiqx-mxtrf-vb5e6-eqe)

## Proposer’s stated purpose · #145102

Replace a node in subnet tdb26

Offboarding of the node providers 87m Neuron, LLC, Uvaca Labs LLC and Iancu Aurel, whose Gen1 remuneration schedules expire on December 14th 2026. Node \`ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae\` (Geeta Kalwani, bg1, Colombia) was freed from subnet \`lhg73\` for this by proposal 145052.

[Full proposer statement](https://dashboard.internetcomputer.org/proposal/145102)

## Summary

Replace one node at bu1 with one at bg1. The subnet remains at 40 nodes. bu1 loses its last subnet member. bg1 membership changes 0 → 1.

40 members · Add 1 · Remove 1 · Unchanged 39

Target subnet checked; assignments in the other 100 listed subnets were not checked.

## Evidence scope

Pinned Registry version **66,344**. Governance checked after the selected comparisons.

- #145102 · Open observed 2026-11-30 23:33:45.085 UTC

- Proposed membership is conditional on the pinned evidence. Full execution validity remains unverified.

## Review checks

Conservative availability model. The fault budget is floor((N − 1) / 3). Model departing nodes unavailable in the before-state and incoming nodes still synchronizing in the proposed state. The smaller margin applies. A margin below one triggers a warning. The cumulative case keeps all earlier arrivals unavailable while they remain in the subnet. These conditional margins do not establish global assignment, execution validity or actual liveness.

### Proposal #145102

Add and Remove are disjoint · Add duplicates 0 · Remove duplicates 0 · Membership preconditions · Incoming assignments could not be established across the Registry roster

Conditional margin · 12 additional faults tolerable · 13 would exceed the modeled budget

<details>
<summary>Instruction and margin arithmetic</summary>

- Duplicate Add principals · none
- Duplicate Remove principals · none
- Overlapping principals · none
- Individual proposal · tdb26-jop6k-aogll-7ltgs-eruif-6kk7m-qpktf-gdiqx-mxtrf-vb5e6-eqe · Before · 40 members, budget 13, modeled unavailable 1, remaining 12 · Proposed · 40 members, budget 13, modeled unavailable 1, remaining 12 · Limiting side: both states · Margin 12

</details>

undefined

- The preceding case export records discovery as unavailable.

## Map

![Map of registered node locations for the selected comparison](map.png)

Add (green) · Remove (red) · Unchanged (blue). 41 unique nodes across both states · 41/41 located. Positions use the registered data-center coordinates. The dotted halo indicates multiple node identities at the same coordinates.

Natural Earth map-unit boundaries are cartographic. Country shading uses recorded membership groups. Green shows increases and red shows decreases. A dashed border marks a country falling to zero. Small squares mark represented map units too small to see at the current zoom.

Changed sites · bg1 · 0 → 1 nodes · bu1 · 1 → 0 nodes

## Node changes

| Action | Node | Data center | Data center owner | Provider | Operator | Country |
| --- | --- | --- | --- | --- | --- | --- |
| Remove | [jyh32-azcnn-mwosu-urewl-m3pyx-6pmlq-lu5fu-vqjyl-gwx3j-zqrjr-gae](https://dashboard.internetcomputer.org/network/nodes/jyh32-azcnn-mwosu-urewl-m3pyx-6pmlq-lu5fu-vqjyl-gwx3j-zqrjr-gae) | [bu1](https://dashboard.internetcomputer.org/network/centers/bu1) | M247 | [i7dto-bgkj2-xo5dx-cyrb7-zkk5y-q46eh-gz6iq-qkgyc-w4qte-scgtb-6ae](https://dashboard.internetcomputer.org/network/provider/i7dto-bgkj2-xo5dx-cyrb7-zkk5y-q46eh-gz6iq-qkgyc-w4qte-scgtb-6ae) | c5ssg-eh22p-pmsn6-fpjzj-k5nql-mx5mc-7gb4a-4klco-c4f37-ydnfp-bae | Romania (RO) |
| Add | [ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae](https://dashboard.internetcomputer.org/network/nodes/ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae) | [bg1](https://dashboard.internetcomputer.org/network/centers/bg1) | EdgeUno | [otzuu-dldzs-avvu2-qwowd-hdj73-aocy7-lacgi-carzj-m6f2r-ffluy-fae](https://dashboard.internetcomputer.org/network/provider/otzuu-dldzs-avvu2-qwowd-hdj73-aocy7-lacgi-carzj-m6f2r-ffluy-fae) | 74vhn-m7sov-ufexz-rjuzq-hgidx-jls6i-xufww-phun6-s4alk-mt3ha-5qe | Colombia (CO) |

<details>
<summary>Other Nodes (39)</summary>

| Action | Node | Data center | Data center owner | Provider | Operator | Country |
| --- | --- | --- | --- | --- | --- | --- |
|  | [nuass-yihti-wszdr-r7qze-32dgz-osovf-pracd-hg5tt-mwlhf-rvuyq-4ae](https://dashboard.internetcomputer.org/network/nodes/nuass-yihti-wszdr-r7qze-32dgz-osovf-pracd-hg5tt-mwlhf-rvuyq-4ae) | [jb2](https://dashboard.internetcomputer.org/network/centers/jb2) | Africa Data Centres | [nmdd6-rouxw-55leh-wcbkn-kejit-njvje-p4s6e-v64d3-nlbjb-vipul-mae](https://dashboard.internetcomputer.org/network/provider/nmdd6-rouxw-55leh-wcbkn-kejit-njvje-p4s6e-v64d3-nlbjb-vipul-mae) | 3bohy-zygmq-6novb-wm65r-3k3y2-deh42-7emld-zhqo7-xl2oa-iextm-fae | South Africa (ZA) |
|  | [ncr4b-rasb7-tueb3-n4uos-5nxou-3wbxv-xmyt3-wfdsd-vu4b6-5x3cp-aqe](https://dashboard.internetcomputer.org/network/nodes/ncr4b-rasb7-tueb3-n4uos-5nxou-3wbxv-xmyt3-wfdsd-vu4b6-5x3cp-aqe) | [ld1](https://dashboard.internetcomputer.org/network/centers/ld1) | Latitude.sh | [i3cfo-s2tgu-qe5ym-wk7e6-y7ura-pptgu-kevuf-2feh7-z4enq-5hz4s-mqe](https://dashboard.internetcomputer.org/network/provider/i3cfo-s2tgu-qe5ym-wk7e6-y7ura-pptgu-kevuf-2feh7-z4enq-5hz4s-mqe) | raiov-7se2a-qvvut-fosrr-ewckg-wwvx5-yiyih-msga4-kibn2-tel4j-uae | United Kingdom (UK) |
|  | [yahq2-6rnmm-n7ubm-q76zd-256dl-5f7k6-jxx5l-njyo2-hl7tk-sqcet-6ae](https://dashboard.internetcomputer.org/network/nodes/yahq2-6rnmm-n7ubm-q76zd-256dl-5f7k6-jxx5l-njyo2-hl7tk-sqcet-6ae) | [ar1](https://dashboard.internetcomputer.org/network/centers/ar1) | SyT - Servicios y Telecomunicaciones S.A. | [s5nvr-ipdxf-xg6wd-ofacm-7tl4i-nwjzx-uulum-cugwb-kbpsa-wrsgs-cae](https://dashboard.internetcomputer.org/network/provider/s5nvr-ipdxf-xg6wd-ofacm-7tl4i-nwjzx-uulum-cugwb-kbpsa-wrsgs-cae) | 5p6xp-glfoz-fgh6d-4rx7e-hix7t-c4vcp-u2xhn-gv4mm-fkozw-6mntb-7qe | Argentina (AR) |
|  | [himck-kjpb3-eih7e-knfcr-tkz7f-qzx45-i6xwm-obvn7-fw2hv-2zuy7-aqe](https://dashboard.internetcomputer.org/network/nodes/himck-kjpb3-eih7e-knfcr-tkz7f-qzx45-i6xwm-obvn7-fw2hv-2zuy7-aqe) | [ge1](https://dashboard.internetcomputer.org/network/centers/ge1) | HighDC | [7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe](https://dashboard.internetcomputer.org/network/provider/7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe) | yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae | Switzerland (CH) |
|  | [gj6gc-mbslq-bt63y-72b7h-xs2xw-6vyuj-frvp3-tx375-dsqx5-wem6o-vqe](https://dashboard.internetcomputer.org/network/nodes/gj6gc-mbslq-bt63y-72b7h-xs2xw-6vyuj-frvp3-tx375-dsqx5-wem6o-vqe) | [lj2](https://dashboard.internetcomputer.org/network/centers/lj2) | Anonstake | [kos24-5xact-6aror-uofg2-tnvt6-dq3bk-c2c5z-jtptt-jbqvc-lmegy-qae](https://dashboard.internetcomputer.org/network/provider/kos24-5xact-6aror-uofg2-tnvt6-dq3bk-c2c5z-jtptt-jbqvc-lmegy-qae) | eu5wc-g7r7l-zzy2o-227af-hfvin-orflw-4vdlf-j7gks-n5wrj-zezt7-tqe | Slovenia (SI) |
|  | [jmuoq-7kbey-cbtmm-zlz6t-chwt6-dk7ly-d3jim-5nuu4-y5tou-l5egg-7qe](https://dashboard.internetcomputer.org/network/nodes/jmuoq-7kbey-cbtmm-zlz6t-chwt6-dk7ly-d3jim-5nuu4-y5tou-l5egg-7qe) | [bc1](https://dashboard.internetcomputer.org/network/centers/bc1) | Cyxtera | [7at4h-nhtvt-a4s55-jigss-wr2ha-ysxkn-e6w7x-7ggnm-qd3d5-ry66r-cae](https://dashboard.internetcomputer.org/network/provider/7at4h-nhtvt-a4s55-jigss-wr2ha-ysxkn-e6w7x-7ggnm-qd3d5-ry66r-cae) | feb2q-mgxwe-okz7r-juws2-mahg4-wflqu-oeflf-kvh4r-qaqit-hbqpg-uqe | Canada (CA) |
|  | [nf7qq-vkm72-lttne-dsnke-3x73z-ofybh-ogahy-vyvta-dgbny-s5dr7-qqe](https://dashboard.internetcomputer.org/network/nodes/nf7qq-vkm72-lttne-dsnke-3x73z-ofybh-ogahy-vyvta-dgbny-s5dr7-qqe) | [sj3](https://dashboard.internetcomputer.org/network/centers/sj3) | InfoObjects | [7ws2n-wqorv-vmo4m-5e222-n42c3-hk43s-ei3kp-4hpbn-xlkzo-jgv7i-tqe](https://dashboard.internetcomputer.org/network/provider/7ws2n-wqorv-vmo4m-5e222-n42c3-hk43s-ei3kp-4hpbn-xlkzo-jgv7i-tqe) | jtrpk-wokqg-aqmcn-esiq7-fip4e-dl7lv-iwdyj-cu5pm-wbg7i-4jl4t-wae | United States (US) |
|  | [5iihd-fkroy-ow5zp-hlvwz-bsgbl-mecta-kxubm-6adxr-ckcu6-prsus-fqe](https://dashboard.internetcomputer.org/network/nodes/5iihd-fkroy-ow5zp-hlvwz-bsgbl-mecta-kxubm-6adxr-ckcu6-prsus-fqe) | [hk4](https://dashboard.internetcomputer.org/network/centers/hk4) | hkntt | [cgmhq-c4zja-yov4u-zeyao-64ua5-idlhb-ezcgr-cultv-3vqjs-dhwo7-rqe](https://dashboard.internetcomputer.org/network/provider/cgmhq-c4zja-yov4u-zeyao-64ua5-idlhb-ezcgr-cultv-3vqjs-dhwo7-rqe) | aaxec-cijpz-vzdwe-546fi-vahtf-s2awa-ldn7q-mzl2j-gmvhz-56zlq-mqe | Hong Kong (HK) |
|  | [sekkk-e24lo-s2zu3-5ltyu-kbzqs-44bpv-klm7l-72g2n-z7zxu-2pqpu-pae](https://dashboard.internetcomputer.org/network/nodes/sekkk-e24lo-s2zu3-5ltyu-kbzqs-44bpv-klm7l-72g2n-z7zxu-2pqpu-pae) | [hk3](https://dashboard.internetcomputer.org/network/centers/hk3) | hkcolo | [4fedi-eu6ue-nd7ts-vnof5-hzg66-hgzl7-liy5n-3otyp-h7ipw-owycg-uae](https://dashboard.internetcomputer.org/network/provider/4fedi-eu6ue-nd7ts-vnof5-hzg66-hgzl7-liy5n-3otyp-h7ipw-owycg-uae) | 4lbqo-vgpoe-kemak-voout-777uo-kk74n-fnct3-pc4eg-3txi3-7cghf-rqe | Hong Kong (HK) |
|  | [gvm7l-ds4n6-vkyjn-gwalp-3vdo6-qfmq7-pxhu4-zvqcu-ozvb7-qz3gr-vqe](https://dashboard.internetcomputer.org/network/nodes/gvm7l-ds4n6-vkyjn-gwalp-3vdo6-qfmq7-pxhu4-zvqcu-ozvb7-qz3gr-vqe) | [tv1](https://dashboard.internetcomputer.org/network/centers/tv1) | Interhost | [6sq7t-knkul-fko6h-xzvnf-ktbvr-jhx7r-hapzr-kjlek-whugy-zt6ip-xqe](https://dashboard.internetcomputer.org/network/provider/6sq7t-knkul-fko6h-xzvnf-ktbvr-jhx7r-hapzr-kjlek-whugy-zt6ip-xqe) | lis4o-siuek-6zrm6-g5pkh-lswnt-ttsd4-henvb-d6mit-lgfpr-lynph-xae | Israel (IL) |
|  | [k2ovz-ptdmz-hzmkh-ntfqn-evhux-ktxz4-26jg6-qjjsa-rpgal-wkdjo-kqe](https://dashboard.internetcomputer.org/network/nodes/k2ovz-ptdmz-hzmkh-ntfqn-evhux-ktxz4-26jg6-qjjsa-rpgal-wkdjo-kqe) | [rg3](https://dashboard.internetcomputer.org/network/centers/rg3) | Nano | [diyay-s4rfq-xnx23-zczwi-nptra-5254n-e4zn6-p7tqe-vqhzr-sd4gd-bqe](https://dashboard.internetcomputer.org/network/provider/diyay-s4rfq-xnx23-zczwi-nptra-5254n-e4zn6-p7tqe-vqhzr-sd4gd-bqe) | bftbl-quva3-hsn2r-qsjde-goegh-rupku-gb7xx-utj6e-lswl4-hclva-bqe | Latvia (LV) |
|  | [ulhxy-qlokv-5iual-yizlo-dtlmi-aavz5-bi7ez-kjwqz-la64z-cxjuk-fae](https://dashboard.internetcomputer.org/network/nodes/ulhxy-qlokv-5iual-yizlo-dtlmi-aavz5-bi7ez-kjwqz-la64z-cxjuk-fae) | [br2](https://dashboard.internetcomputer.org/network/centers/br2) | AtlasEdge | [rbn2y-6vfsb-gv35j-4cyvy-pzbdu-e5aum-jzjg6-5b4n5-vuguf-ycubq-zae](https://dashboard.internetcomputer.org/network/provider/rbn2y-6vfsb-gv35j-4cyvy-pzbdu-e5aum-jzjg6-5b4n5-vuguf-ycubq-zae) | oorkg-ilned-36bwb-vyprm-56g55-hp6xq-gucq3-fmn2i-44a4e-txzlp-gqe | Belgium (BE) |
|  | [lxgqb-dlqzi-schn4-i2mha-qh6re-eq3c2-3k6cn-oqumg-jkmgk-d4gex-3qe](https://dashboard.internetcomputer.org/network/nodes/lxgqb-dlqzi-schn4-i2mha-qh6re-eq3c2-3k6cn-oqumg-jkmgk-d4gex-3qe) | [cm1](https://dashboard.internetcomputer.org/network/centers/cm1) | OrionStellar | [eybf4-6t6bb-unfb2-h2hhn-rrfi2-cd2vs-phksn-jdmbn-i463m-4lzds-vqe](https://dashboard.internetcomputer.org/network/provider/eybf4-6t6bb-unfb2-h2hhn-rrfi2-cd2vs-phksn-jdmbn-i463m-4lzds-vqe) | ywjtr-pq5wc-m6foq-tyxvk-2a3wc-dlg3k-aaebf-6rk2d-5yvn7-tf743-gqe | Sri Lanka (LK) |
|  | [4mfcc-d3te7-zk2in-n5hm2-tcquv-bgc2e-obpbh-xp5jc-7boqr-oidte-jqe](https://dashboard.internetcomputer.org/network/nodes/4mfcc-d3te7-zk2in-n5hm2-tcquv-bgc2e-obpbh-xp5jc-7boqr-oidte-jqe) | [hk1](https://dashboard.internetcomputer.org/network/centers/hk1) | Unicom | [g2ax6-jrkmb-3zuh3-jibtb-q5xoq-njrgo-5utbc-j2o7g-zfq2w-yyhky-dqe](https://dashboard.internetcomputer.org/network/provider/g2ax6-jrkmb-3zuh3-jibtb-q5xoq-njrgo-5utbc-j2o7g-zfq2w-yyhky-dqe) | z6cfb-dbya3-nh4pm-nyteq-76n7d-xzi27-tf3cg-t7sz7-244qt-6rnjy-3ae | Hong Kong (HK) |
|  | [w2sev-mtuls-aa7m5-cdjgi-5vipg-2jn7i-4awvf-o6suu-73ebs-sw5db-kqe](https://dashboard.internetcomputer.org/network/nodes/w2sev-mtuls-aa7m5-cdjgi-5vipg-2jn7i-4awvf-o6suu-73ebs-sw5db-kqe) | [pl2](https://dashboard.internetcomputer.org/network/centers/pl2) | Yotta | [zy4m7-z5mhs-zfkpl-zlsjl-blrbx-mvvmq-5z4zu-mf7eq-hhv7o-ezfro-3ae](https://dashboard.internetcomputer.org/network/provider/zy4m7-z5mhs-zfkpl-zlsjl-blrbx-mvvmq-5z4zu-mf7eq-hhv7o-ezfro-3ae) | 7rw6b-6r7qv-al3uk-rimg7-ifkjv-hettz-lhmly-t55g7-xrwac-25ayy-wae | India (IN) |
|  | [vysyd-tlwq5-f5vfi-kw2jc-ziylz-di2s5-sf4p3-iflm7-vyvjv-hz3b3-pae](https://dashboard.internetcomputer.org/network/nodes/vysyd-tlwq5-f5vfi-kw2jc-ziylz-di2s5-sf4p3-iflm7-vyvjv-hz3b3-pae) | [kr2](https://dashboard.internetcomputer.org/network/centers/kr2) | Gasan | [64xe5-tx2s3-4gjmj-pnozr-fejw2-77y5y-rhcjk-glnmx-62brf-qin5q-pqe](https://dashboard.internetcomputer.org/network/provider/64xe5-tx2s3-4gjmj-pnozr-fejw2-77y5y-rhcjk-glnmx-62brf-qin5q-pqe) | 5dwhe-vpbuf-zz5ml-ylu6k-7y2z2-36ywv-5e4wf-advxd-3endk-icvg4-cae | South Korea (KR) |
|  | [zatyv-4l26n-3lecc-xpeme-ul34o-yiye2-3d447-aiiz4-5pxtm-v44nh-cqe](https://dashboard.internetcomputer.org/network/nodes/zatyv-4l26n-3lecc-xpeme-ul34o-yiye2-3d447-aiiz4-5pxtm-v44nh-cqe) | [mb1](https://dashboard.internetcomputer.org/network/centers/mb1) | Posita.si | [wdjjk-blh44-lxm74-ojj43-rvgf4-j5rie-nm6xs-xvnuv-j3ptn-25t4v-6ae](https://dashboard.internetcomputer.org/network/provider/wdjjk-blh44-lxm74-ojj43-rvgf4-j5rie-nm6xs-xvnuv-j3ptn-25t4v-6ae) | 3xiew-2wo3x-tnbn2-o7kok-wwsnw-7koo2-gna5r-rlrt3-zotsh-dwpg6-kae | Slovenia (SI) |
|  | [isegs-i4akf-kb7st-hnqjn-4col7-qxpph-pncbs-25hiy-5pwsu-nyw3x-xae](https://dashboard.internetcomputer.org/network/nodes/isegs-i4akf-kb7st-hnqjn-4col7-qxpph-pncbs-25hiy-5pwsu-nyw3x-xae) | [kr1](https://dashboard.internetcomputer.org/network/centers/kr1) | KT | [r3yjn-kthmg-pfgmb-2fngg-5c7d7-t6kqg-wi37r-j7gy6-iee64-kjdja-jae](https://dashboard.internetcomputer.org/network/provider/r3yjn-kthmg-pfgmb-2fngg-5c7d7-t6kqg-wi37r-j7gy6-iee64-kjdja-jae) | iubpe-vrzpt-cdf5f-kkzhq-rgp63-dkbfo-fje7f-6aknf-jekzg-3s7tv-oae | South Korea (KR) |
|  | [6hvx2-ymemx-tmykh-vxyic-bgfhv-2lcmt-3oy4x-rysuf-rnerz-vqokw-sqe](https://dashboard.internetcomputer.org/network/nodes/6hvx2-ymemx-tmykh-vxyic-bgfhv-2lcmt-3oy4x-rysuf-rnerz-vqokw-sqe) | [nm1](https://dashboard.internetcomputer.org/network/centers/nm1) | Rivram | [ulyfm-vkxtj-o42dg-e4nam-l4tzf-37wci-ggntw-4ma7y-d267g-ywxi6-iae](https://dashboard.internetcomputer.org/network/provider/ulyfm-vkxtj-o42dg-e4nam-l4tzf-37wci-ggntw-4ma7y-d267g-ywxi6-iae) | mpmyf-juliu-5qwcu-ofamg-es7ug-4mjt4-w5lht-dbrfb-ualjm-hcwmn-pae | India (IN) |
|  | [5mpdi-v4qj2-64are-tbe6r-6335g-6tksh-c7uzq-w3xyz-o4p5g-rwnll-vqe](https://dashboard.internetcomputer.org/network/nodes/5mpdi-v4qj2-64are-tbe6r-6335g-6tksh-c7uzq-w3xyz-o4p5g-rwnll-vqe) | [ty3](https://dashboard.internetcomputer.org/network/centers/ty3) | Equinix | [sixix-2nyqd-t2k2v-vlsyz-dssko-ls4hl-hyij4-y7mdp-ja6cj-nsmpf-yae](https://dashboard.internetcomputer.org/network/provider/sixix-2nyqd-t2k2v-vlsyz-dssko-ls4hl-hyij4-y7mdp-ja6cj-nsmpf-yae) | a5glg-n6ul6-rkuc7-idthk-fb2fe-d5m75-4g4l7-22yko-h27pr-q3a7k-lae | Japan (JP) |
|  | [v6r7h-luxm5-nxusv-bvhek-sis7i-sitrx-ezprf-j2lp3-2tnlt-2m6yt-zae](https://dashboard.internetcomputer.org/network/nodes/v6r7h-luxm5-nxusv-bvhek-sis7i-sitrx-ezprf-j2lp3-2tnlt-2m6yt-zae) | [dr1](https://dashboard.internetcomputer.org/network/centers/dr1) | FiberState | [trxbq-wy5xi-3y27q-bkpaf-mhi2m-puexs-yatgt-nhwiy-dh6jy-rolw5-zqe](https://dashboard.internetcomputer.org/network/provider/trxbq-wy5xi-3y27q-bkpaf-mhi2m-puexs-yatgt-nhwiy-dh6jy-rolw5-zqe) | nhr3z-ekrj4-7usls-kmdbv-esy2j-3wvez-ck46k-qpdn6-i23c2-5xkgr-dae | United States (US) |
|  | [2nehn-z42p7-36s7j-qqcz6-sy5rb-euhte-necpl-egqsv-hdoph-gx7qd-6ae](https://dashboard.internetcomputer.org/network/nodes/2nehn-z42p7-36s7j-qqcz6-sy5rb-euhte-necpl-egqsv-hdoph-gx7qd-6ae) | [im1](https://dashboard.internetcomputer.org/network/centers/im1) | Manx Telecom | [rpfvr-s3kuw-xdqrr-pvuuj-hc7hl-olytw-yxlie-fmr74-sr572-6gdqx-iqe](https://dashboard.internetcomputer.org/network/provider/rpfvr-s3kuw-xdqrr-pvuuj-hc7hl-olytw-yxlie-fmr74-sr572-6gdqx-iqe) | 4isre-d3zxy-xpque-tagdf-xdzjp-hk7x3-szquu-kuwej-52cfy-f6jwc-zqe | Isle of Man (IM) |
|  | [3zfpk-du6xx-yg7j5-h7c5w-6rr7z-cmkbf-pfos7-lhu65-svdmj-co7nc-cae](https://dashboard.internetcomputer.org/network/nodes/3zfpk-du6xx-yg7j5-h7c5w-6rr7z-cmkbf-pfos7-lhu65-svdmj-co7nc-cae) | [sg3](https://dashboard.internetcomputer.org/network/centers/sg3) | Racks Central | [x7uok-pi537-itm37-unjn3-ewkze-kuetg-kptap-nuqak-auq7z-tn5ey-dqe](https://dashboard.internetcomputer.org/network/provider/x7uok-pi537-itm37-unjn3-ewkze-kuetg-kptap-nuqak-auq7z-tn5ey-dqe) | vicvb-nkzkt-tj2lz-yzzw4-gfcsj-3eggv-izdti-tarpt-fsojm-lgq22-wae | Singapore (SG) |
|  | [2ftux-ivgjc-t4i2d-lq5hs-myjdg-3h2pz-l2ddl-nsxfc-wlaq7-fkbc5-6ae](https://dashboard.internetcomputer.org/network/nodes/2ftux-ivgjc-t4i2d-lq5hs-myjdg-3h2pz-l2ddl-nsxfc-wlaq7-fkbc5-6ae) | [sl1](https://dashboard.internetcomputer.org/network/centers/sl1) | Megazone Cloud | [4dibr-2alzr-h6kva-bvwn2-yqgsl-o577t-od46o-v275p-a2zov-tcw4f-eae](https://dashboard.internetcomputer.org/network/provider/4dibr-2alzr-h6kva-bvwn2-yqgsl-o577t-od46o-v275p-a2zov-tcw4f-eae) | ukji3-ju5bx-ty5r7-qwk4p-eobil-isp26-fsomg-44kwf-j4ew7-ozkqy-wqe | South Korea (KR) |
|  | [nj7re-dvkal-yq25a-opp2g-5y3qy-3ena4-opd5j-22uir-eaakx-ljk7k-6ae](https://dashboard.internetcomputer.org/network/nodes/nj7re-dvkal-yq25a-opp2g-5y3qy-3ena4-opd5j-22uir-eaakx-ljk7k-6ae) | [nd1](https://dashboard.internetcomputer.org/network/centers/nd1) | Marvelous Web3 DC | [pa5mu-yxsey-b4yrk-bodka-dhjnm-a3nx4-w2grw-3b766-ddr6e-nupu4-pqe](https://dashboard.internetcomputer.org/network/provider/pa5mu-yxsey-b4yrk-bodka-dhjnm-a3nx4-w2grw-3b766-ddr6e-nupu4-pqe) | ihcmc-o45dd-elg2s-ntnhr-l4c35-datk6-gsyeb-m77as-yjzd2-4qyxz-xqe | India (IN) |
|  | [tbzjp-lv2kb-xhel7-36r77-rfa3z-6iox2-c4ttr-cppwv-naxob-n3arn-fae](https://dashboard.internetcomputer.org/network/nodes/tbzjp-lv2kb-xhel7-36r77-rfa3z-6iox2-c4ttr-cppwv-naxob-n3arn-fae) | [im2](https://dashboard.internetcomputer.org/network/centers/im2) | Continent8 | [glrjs-2dbzh-owbdd-fpp5e-eweoz-nsuto-e3jmk-tl42c-wem4f-qfpfa-qqe](https://dashboard.internetcomputer.org/network/provider/glrjs-2dbzh-owbdd-fpp5e-eweoz-nsuto-e3jmk-tl42c-wem4f-qfpfa-qqe) | ylbc3-d72nf-cv76h-era7m-zefob-r5kyw-kvdtp-xq4ep-nthfy-ml5ua-iae | Isle of Man (IM) |
|  | [5veru-kf3gn-vjdxg-drid6-qpl2s-ojbxd-i73zf-kded7-7e4q3-5vuni-3qe](https://dashboard.internetcomputer.org/network/nodes/5veru-kf3gn-vjdxg-drid6-qpl2s-ojbxd-i73zf-kded7-7e4q3-5vuni-3qe) | [es1](https://dashboard.internetcomputer.org/network/centers/es1) | Adam | [w4buy-lgwzr-pccs7-huzhh-qqnws-rns75-iaoox-jolrm-xs2ra-vdu3o-2qe](https://dashboard.internetcomputer.org/network/provider/w4buy-lgwzr-pccs7-huzhh-qqnws-rns75-iaoox-jolrm-xs2ra-vdu3o-2qe) | 6zkgt-w7agd-kpvte-mia3x-sxucz-u2r7k-vfphb-tyhvv-i6hsm-h2ueo-uqe | Spain (ES) |
|  | [dw2ac-qodm4-snxe5-bnat5-2nu2z-mmogu-7gps7-z4gon-zadqs-3dbqh-pae](https://dashboard.internetcomputer.org/network/nodes/dw2ac-qodm4-snxe5-bnat5-2nu2z-mmogu-7gps7-z4gon-zadqs-3dbqh-pae) | [fm1](https://dashboard.internetcomputer.org/network/centers/fm1) | Hurricane Electric | [hk7eo-22zam-kqmsx-dtfbj-k5i6f-jg65h-micpf-2cztc-t2eqk-efgvx-vqe](https://dashboard.internetcomputer.org/network/provider/hk7eo-22zam-kqmsx-dtfbj-k5i6f-jg65h-micpf-2cztc-t2eqk-efgvx-vqe) | hoqyg-qkf6b-ulmyi-zfk6z-fuvlo-pekr6-goigz-qweij-xhghd-vibjl-jqe | United States (US) |
|  | [kaoz3-4okcl-24amq-v5y4k-vim56-4njvo-fwvyk-v4grq-kuqum-7zm3p-4qe](https://dashboard.internetcomputer.org/network/nodes/kaoz3-4okcl-24amq-v5y4k-vim56-4njvo-fwvyk-v4grq-kuqum-7zm3p-4qe) | [sh1](https://dashboard.internetcomputer.org/network/centers/sh1) | Digital Realty | [bvcsg-3od6r-jnydw-eysln-aql7w-td5zn-ay5m6-sibd2-jzojt-anwag-mqe](https://dashboard.internetcomputer.org/network/provider/bvcsg-3od6r-jnydw-eysln-aql7w-td5zn-ay5m6-sibd2-jzojt-anwag-mqe) | lgp6d-brhlv-35izu-khc6p-rfszo-zdwng-xbtkh-xyvjg-y3due-7ha7t-uae | Sweden (SE) |
|  | [mae7q-ggnbj-xb52f-hvest-dgqoc-whvsq-yui5d-5cys2-zeold-l5ydx-oae](https://dashboard.internetcomputer.org/network/nodes/mae7q-ggnbj-xb52f-hvest-dgqoc-whvsq-yui5d-5cys2-zeold-l5ydx-oae) | [bn1](https://dashboard.internetcomputer.org/network/centers/bn1) | Master Internet | [efem5-kmwaw-xose7-zzhgg-6bfif-twmcw-csg7a-lmqvn-wrdou-mjwlb-vqe](https://dashboard.internetcomputer.org/network/provider/efem5-kmwaw-xose7-zzhgg-6bfif-twmcw-csg7a-lmqvn-wrdou-mjwlb-vqe) | zc635-ppr46-ap6eg-pghtn-wtnxz-6czvv-a4uxm-adjgb-wtoh4-2ddnl-uae | Czechia (CZ) |
|  | [24fcm-3onfs-cykax-al4jb-gvdd3-u76zl-ht6ef-hcsbc-xwf54-xbrym-xae](https://dashboard.internetcomputer.org/network/nodes/24fcm-3onfs-cykax-al4jb-gvdd3-u76zl-ht6ef-hcsbc-xwf54-xbrym-xae) | [bt1](https://dashboard.internetcomputer.org/network/centers/bt1) | Baltneta | [4jjya-hlyyc-s766p-fd6gr-d6tvv-vo3ah-j5ptx-i73gw-mwgyd-rw6w2-rae](https://dashboard.internetcomputer.org/network/provider/4jjya-hlyyc-s766p-fd6gr-d6tvv-vo3ah-j5ptx-i73gw-mwgyd-rw6w2-rae) | mbnsu-w4xfc-pmdok-r2lwo-wxfr4-gigu5-4idcm-5uuuy-znvby-biiny-jqe | Lithuania (LT) |
|  | [u4zo2-i6nsc-mowwj-lf6az-s6rdo-caskt-a6yx6-fke5w-qyezs-lyqvn-tqe](https://dashboard.internetcomputer.org/network/nodes/u4zo2-i6nsc-mowwj-lf6az-s6rdo-caskt-a6yx6-fke5w-qyezs-lyqvn-tqe) | [sc1](https://dashboard.internetcomputer.org/network/centers/sc1) | NEXTDC | [unqqg-no4b2-vbyad-ytik2-t3vly-3e57q-aje2t-sjb5l-bd4ke-chggn-uqe](https://dashboard.internetcomputer.org/network/provider/unqqg-no4b2-vbyad-ytik2-t3vly-3e57q-aje2t-sjb5l-bd4ke-chggn-uqe) | f3toa-2qbnz-67mnl-ws76t-asi36-oz7vd-w5xjx-u5n75-jchls-uhioe-6qe | Australia (AU) |
|  | [anudy-m6vfi-lphxb-sazpy-la4ti-2hriw-c67ny-butfn-axcel-otvuh-oqe](https://dashboard.internetcomputer.org/network/nodes/anudy-m6vfi-lphxb-sazpy-la4ti-2hriw-c67ny-butfn-axcel-otvuh-oqe) | [mtl1](https://dashboard.internetcomputer.org/network/centers/mtl1) | Leaseweb | [7uioy-xitfw-yqcko-5gpya-3lpsw-dw7zt-dyyyf-wfqif-jvi76-fdbkg-cqe](https://dashboard.internetcomputer.org/network/provider/7uioy-xitfw-yqcko-5gpya-3lpsw-dw7zt-dyyyf-wfqif-jvi76-fdbkg-cqe) | ueggl-7wvx2-2eezj-mgjrg-w6tmy-ngmye-xxbwu-gumli-hdf7u-zzpng-3ae | Canada (CA) |
|  | [lh2af-66zso-76kqu-d57ag-jca5d-yvmfo-rcabh-ptlvj-ltfdf-kyg6q-lqe](https://dashboard.internetcomputer.org/network/nodes/lh2af-66zso-76kqu-d57ag-jca5d-yvmfo-rcabh-ptlvj-ltfdf-kyg6q-lqe) | [li2](https://dashboard.internetcomputer.org/network/centers/li2) | Edgoo Networks | [mjnyf-lzqq6-s7fzb-62rqm-xzvge-5oa26-humwp-dvwxp-jxxkf-hoel7-fqe](https://dashboard.internetcomputer.org/network/provider/mjnyf-lzqq6-s7fzb-62rqm-xzvge-5oa26-humwp-dvwxp-jxxkf-hoel7-fqe) | nvocp-jlbys-d44wi-od3pv-iws4n-2nll3-73hqk-koh72-3obvg-kt5v3-fae | Portugal (PT) |
|  | [urnku-x7qn7-gt2mu-kueib-duqoz-xcdgj-hsnwl-5q32r-w3vqp-on6lq-gae](https://dashboard.internetcomputer.org/network/nodes/urnku-x7qn7-gt2mu-kueib-duqoz-xcdgj-hsnwl-5q32r-w3vqp-on6lq-gae) | [ct2](https://dashboard.internetcomputer.org/network/centers/ct2) | Teraco | [py2kr-ipr2p-ryh66-x3a3v-5ts6u-7rfhf-alkna-ueffh-hz5ox-lt6du-qqe](https://dashboard.internetcomputer.org/network/provider/py2kr-ipr2p-ryh66-x3a3v-5ts6u-7rfhf-alkna-ueffh-hz5ox-lt6du-qqe) | x7fjr-ngws7-jpjtq-e3c7s-735uk-gyusv-ppoeh-n4xhg-fwjck-um6pf-fae | South Africa (ZA) |
|  | [5gcqu-upr5b-ol3fj-vz273-3ov5j-s2dzp-d3n4o-c3rdz-rnhto-tovcx-zqe](https://dashboard.internetcomputer.org/network/nodes/5gcqu-upr5b-ol3fj-vz273-3ov5j-s2dzp-d3n4o-c3rdz-rnhto-tovcx-zqe) | [sh1](https://dashboard.internetcomputer.org/network/centers/sh1) | Digital Realty | [bvcsg-3od6r-jnydw-eysln-aql7w-td5zn-ay5m6-sibd2-jzojt-anwag-mqe](https://dashboard.internetcomputer.org/network/provider/bvcsg-3od6r-jnydw-eysln-aql7w-td5zn-ay5m6-sibd2-jzojt-anwag-mqe) | lgp6d-brhlv-35izu-khc6p-rfszo-zdwng-xbtkh-xyvjg-y3due-7ha7t-uae | Sweden (SE) |
|  | [oxevh-yptgl-yzu2p-w6dyn-lr6jc-b2xaq-aatz2-yyfot-hm4pr-ucvh6-gae](https://dashboard.internetcomputer.org/network/nodes/oxevh-yptgl-yzu2p-w6dyn-lr6jc-b2xaq-aatz2-yyfot-hm4pr-ucvh6-gae) | [zh5](https://dashboard.internetcomputer.org/network/centers/zh5) | Green.ch | [hzqcb-iiagd-4erjo-qn7rq-syqro-zztl6-cpble-atnkd-2c6bg-bxjoa-qae](https://dashboard.internetcomputer.org/network/provider/hzqcb-iiagd-4erjo-qn7rq-syqro-zztl6-cpble-atnkd-2c6bg-bxjoa-qae) | ap2qh-n5jrf-vpjj6-i5pap-qxnhr-4tnar-yodpw-kh6fy-c5w4z-gibij-5ae | Switzerland (CH) |
|  | [q4ksz-lpvfy-ikkem-wyuaa-abopq-nmu5k-ovh6h-xfoqk-hx3x3-g2bk6-4qe](https://dashboard.internetcomputer.org/network/nodes/q4ksz-lpvfy-ikkem-wyuaa-abopq-nmu5k-ovh6h-xfoqk-hx3x3-g2bk6-4qe) | [jb3](https://dashboard.internetcomputer.org/network/centers/jb3) | Xneelo | [mme7u-zxs3z-jq3un-fbaly-nllcz-toct2-l2kp3-larrb-gti4r-u2bmo-dae](https://dashboard.internetcomputer.org/network/provider/mme7u-zxs3z-jq3un-fbaly-nllcz-toct2-l2kp3-larrb-gti4r-u2bmo-dae) | ymenq-4sr5h-3imm6-kjjw6-2knuy-ntmlu-oqf5k-vdnzv-z427q-gqdot-sae | South Africa (ZA) |
|  | [uafcv-c76tx-jzddu-wxygw-4yzkm-nyr7u-iwk57-bwind-wmupb-2wos6-4qe](https://dashboard.internetcomputer.org/network/nodes/uafcv-c76tx-jzddu-wxygw-4yzkm-nyr7u-iwk57-bwind-wmupb-2wos6-4qe) | [sh1](https://dashboard.internetcomputer.org/network/centers/sh1) | Digital Realty | [bvcsg-3od6r-jnydw-eysln-aql7w-td5zn-ay5m6-sibd2-jzojt-anwag-mqe](https://dashboard.internetcomputer.org/network/provider/bvcsg-3od6r-jnydw-eysln-aql7w-td5zn-ay5m6-sibd2-jzojt-anwag-mqe) | lgp6d-brhlv-35izu-khc6p-rfszo-zdwng-xbtkh-xyvjg-y3due-7ha7t-uae | Sweden (SE) |

</details>

## Decentralisation

Arrows show before → proposed. A single value is unchanged.

### Distinct entities represented

The number of distinct entities represented in the subnet.

| Continent | Country | Data center | Data center owner | Provider | Operator |
| --- | --- | --- | --- | --- | --- |
| 6 | 24 | 38 | 38 | 38 | 38 |

### Largest group size

The most subnet nodes sharing one value, such as one provider or one country label.

| Continent | Country | Data center | Data center owner | Provider | Operator |
| --- | --- | --- | --- | --- | --- |
| 17 → 16 | 3 | 3 | 3 | 3 | 3 |

### Nakamoto coefficients

How many of the largest registered groups together contain more than one-third of the subnet's nodes? Each state uses floor(N / 3) + 1. Recorded groups do not establish independent ownership, subnet safety, execution validity or Target Topology compliance.

Node threshold: 14.

| Continent | Country | Data center | Data center owner | Provider | Operator |
| --- | --- | --- | --- | --- | --- |
| 1 | 5 | 12 | 12 | 12 | 12 |

### Distances between registered node locations

Straight-line geographic distances calculated from registered data-center coordinates, counting each pair of nodes once. These are not measured network latency or health.

| Shortest | Average | Longest |
| --- | --- | --- |
| 0 km | 7,361.8 km → 7,638.8 km | 19,461.4 km |

780 of 780 pairs before and proposed.

No current Target Topology thresholds, exceptions or applicability are assumed.

<details>
<summary>Recorded country membership</summary>

| Country (recorded token) | Subnet members |
| --- | --- |
| Argentina (AR) | 1 |
| Australia (AU) | 1 |
| Belgium (BE) | 1 |
| Canada (CA) | 2 |
| Switzerland (CH) | 2 |
| Colombia (CO) | 0 → 1 |
| Czechia (CZ) | 1 |
| Spain (ES) | 1 |
| Hong Kong (HK) | 3 |
| Israel (IL) | 1 |
| Isle of Man (IM) | 2 |
| India (IN) | 3 |
| Japan (JP) | 1 |
| South Korea (KR) | 3 |
| Sri Lanka (LK) | 1 |
| Lithuania (LT) | 1 |
| Latvia (LV) | 1 |
| Portugal (PT) | 1 |
| Romania (RO) | 1 → 0 |
| Sweden (SE) | 3 |
| Singapore (SG) | 1 |
| Slovenia (SI) | 2 |
| United Kingdom (UK) | 1 |
| United States (US) | 3 |
| South Africa (ZA) | 3 |

</details>

## Sources and calculation

Membership preview revision `f66e61c83cbbe677e35b5c936c5c190c21c4d5b253ab0cc01399dbd980fbdaf2`.

Calculation input SHA-256 `59ee3033976e597ca97dbb30968029d27bcce0c9e3d00d4e82d9ffd42cc660b3` · analysis v5.

The replicated calculation digest identifies the exact submitted evidence and scope. Source receipts identify the separate Registry and Governance observations.

- #145102 executable payload SHA-256 cb9a5316496bd7d45ad8bdc3065428ccc07c29b908921615aa8cc89f463f0f81

<details>
<summary>Exact distance evidence in metres</summary>

| Distance | Before | Proposed |
| --- | --- | --- |
| Shortest | 0 | 0 |
| Average | 7361847 | 7638833 |
| Longest | 19461421 | 19461421 |

</details>

<details>
<summary>Registered geography evidence</summary>

| Data center | Original Registry region | Country token |
| --- | --- | --- |
| [bu1](https://dashboard.internetcomputer.org/network/centers/bu1) | Europe,RO,Bucuresti | RO |
| [bg1](https://dashboard.internetcomputer.org/network/centers/bg1) | South America,CO,Bogota | CO |
| [jb2](https://dashboard.internetcomputer.org/network/centers/jb2) | Africa,ZA,Gauteng | ZA |
| [ld1](https://dashboard.internetcomputer.org/network/centers/ld1) | Europe,UK,London | UK |
| [ar1](https://dashboard.internetcomputer.org/network/centers/ar1) | South America,AR,CABA | AR |
| [ge1](https://dashboard.internetcomputer.org/network/centers/ge1) | Europe,CH,Geneva | CH |
| [lj2](https://dashboard.internetcomputer.org/network/centers/lj2) | Europe,SI,Ljubljana | SI |
| [bc1](https://dashboard.internetcomputer.org/network/centers/bc1) | North America,CA,British Columbia | CA |
| [sj3](https://dashboard.internetcomputer.org/network/centers/sj3) | North America,US,California | US |
| [hk4](https://dashboard.internetcomputer.org/network/centers/hk4) | Asia,HK,HongKong | HK |
| [hk3](https://dashboard.internetcomputer.org/network/centers/hk3) | Asia,HK,HongKong | HK |
| [tv1](https://dashboard.internetcomputer.org/network/centers/tv1) | Asia,IL,Tel Aviv | IL |
| [rg3](https://dashboard.internetcomputer.org/network/centers/rg3) | Europe,LV,Riga | LV |
| [br2](https://dashboard.internetcomputer.org/network/centers/br2) | Europe,BE,Brussels Capital | BE |
| [cm1](https://dashboard.internetcomputer.org/network/centers/cm1) | Asia,LK,Colombo | LK |
| [hk1](https://dashboard.internetcomputer.org/network/centers/hk1) | Asia,HK,HongKong | HK |
| [pl2](https://dashboard.internetcomputer.org/network/centers/pl2) | Asia,IN,Panvel | IN |
| [kr2](https://dashboard.internetcomputer.org/network/centers/kr2) | Asia,KR,Seoul | KR |
| [mb1](https://dashboard.internetcomputer.org/network/centers/mb1) | Europe,SI,Maribor | SI |
| [kr1](https://dashboard.internetcomputer.org/network/centers/kr1) | Asia,KR,Seoul | KR |
| [nm1](https://dashboard.internetcomputer.org/network/centers/nm1) | Asia,IN,Navi Mumbai | IN |
| [ty3](https://dashboard.internetcomputer.org/network/centers/ty3) | Asia,JP,Tokyo | JP |
| [dr1](https://dashboard.internetcomputer.org/network/centers/dr1) | North America,US,Utah | US |
| [im1](https://dashboard.internetcomputer.org/network/centers/im1) | Europe,IM,Douglas | IM |
| [sg3](https://dashboard.internetcomputer.org/network/centers/sg3) | Asia,SG,Singapore | SG |
| [sl1](https://dashboard.internetcomputer.org/network/centers/sl1) | Asia,KR,Seoul | KR |
| [nd1](https://dashboard.internetcomputer.org/network/centers/nd1) | Asia,IN,New Delhi | IN |
| [im2](https://dashboard.internetcomputer.org/network/centers/im2) | Europe,IM,Douglas | IM |
| [es1](https://dashboard.internetcomputer.org/network/centers/es1) | Europe,ES,Barcelona | ES |
| [fm1](https://dashboard.internetcomputer.org/network/centers/fm1) | North America,US,California | US |
| [sh1](https://dashboard.internetcomputer.org/network/centers/sh1) | Europe,SE,Stockholm | SE |
| [bn1](https://dashboard.internetcomputer.org/network/centers/bn1) | Europe,CZ,South Moravian Region | CZ |
| [bt1](https://dashboard.internetcomputer.org/network/centers/bt1) | Europe,LT,Vilnius | LT |
| [sc1](https://dashboard.internetcomputer.org/network/centers/sc1) | Oceania,AU,Queensland | AU |
| [mtl1](https://dashboard.internetcomputer.org/network/centers/mtl1) | North America,CA,Quebec | CA |
| [li2](https://dashboard.internetcomputer.org/network/centers/li2) | Europe,PT,Lisbon | PT |
| [ct2](https://dashboard.internetcomputer.org/network/centers/ct2) | Africa,ZA,Cape Town | ZA |
| [zh5](https://dashboard.internetcomputer.org/network/centers/zh5) | Europe,CH,Zurich | CH |
| [jb3](https://dashboard.internetcomputer.org/network/centers/jb3) | Africa,ZA,Gauteng | ZA |

</details>

<details>
<summary>Membership and Registry source receipts (129)</summary>

| Evidence stage | ID | Method | Item | Canister | Observed at | Argument SHA-256 | Reply SHA-256 | Bytes | Rejection |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Registry enrichment · Baseline | 1 | get\_proposal\_info | 145102 | rrkah-fqaaa-aaaaa-aaaaq-cai | 2026-11-30 23:33:32.736 UTC | 603bf5dd5ca215cb6bbefae2e937282f8f8fd6b203e8e0e0ae6ec5016e5f9c23 | cddfcd33ad38a3b70ff3578ca79d8eb03ec32b3f9ca52e9b76d67b0a8cd145fd | 12694 | — |
| Registry enrichment · Baseline | 2 | get\_latest\_version | Registry head | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:33:34.918 UTC | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 | b8ad6d420287e31edd3039718bd538c69724048ce2eb988db73960f6612b7ad5 | 4 | — |
| Registry enrichment · Baseline | 3 | get\_value (reused receipt) | subnet\_list | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 22:40:49.471 UTC | ac396745d84c8913a32b76fe24364d7d916dc3a2ef1743cccb1b0f35700ea68c | 18b73340b3945806ceec7230c926b37191901a3cfacf54a1f422d5a006cf68df | 3148 | — |
| Registry enrichment · Baseline | 4 | get\_value | subnet\_record\_tdb26-jop6k-aogll-7ltgs-eruif-6kk7m-qpktf-gdiqx-mxtrf-vb5e6-eqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:33:37.534 UTC | 6669952d6c7892125392a951215ed91e309fc972fc1b26d4f0fa56dc2adf656c | b543363e749edaa9575eb2754d1c4efb60580c86a8eda70184f04e2f1bd11397 | 1720 | — |
| Registry enrichment · Baseline | 5 | get\_value | node\_record\_jyh32-azcnn-mwosu-urewl-m3pyx-6pmlq-lu5fu-vqjyl-gwx3j-zqrjr-gae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:33:40.228 UTC | b343c7f811432c3a72c0d9dd43e3a2a85a7196c89508a76c2d23dfccb5b1135b | bf15b9a6e34c9ca55ea06258013eb4a9c79d84c14e45da9ec0f96555dae4e2bf | 178 | — |
| Registry enrichment · Baseline | 6 | get\_value | node\_record\_ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:33:40.228 UTC | 02e670ca4067700af257232a1200cf1c3c504432b8e5e3a22b08af73876d2b05 | 11a9dc1913a930569372269e0a0e600e4245152b282254012f01ee91bd1a941d | 174 | — |
| Registry enrichment · Baseline | 7 | get\_value | api\_boundary\_node\_jyh32-azcnn-mwosu-urewl-m3pyx-6pmlq-lu5fu-vqjyl-gwx3j-zqrjr-gae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:33:42.834 UTC | 3c703d8abe8c552173c1524f2f4783f370c12170977bce0ba6822632fbf7ad31 | 2ad8fe71391950bfdc809263d25735fc89c284d74379a5358346dc87dc167c8b | 91 | — |
| Registry enrichment · Baseline | 8 | get\_value | api\_boundary\_node\_ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:33:42.834 UTC | de61da71b9903ed004986f0cfe1498d461b41a05584746df75d8880a3666afa8 | 9af090f12f65ec6616d0527fc46202e3a345e643b2abff0558a26b2a005f860b | 91 | — |
| Registry enrichment · Baseline | 9 | get\_proposal\_info | 145102 | rrkah-fqaaa-aaaaa-aaaaq-cai | 2026-11-30 23:33:45.085 UTC | 603bf5dd5ca215cb6bbefae2e937282f8f8fd6b203e8e0e0ae6ec5016e5f9c23 | 094808634ca00d29b4f924f4ea0e21bbcb283bc0062ef4cb47b8ecaeadbb041d | 12694 | — |
| Registry enrichment · Selected comparison | 1 | get\_value (reused receipt) | node\_record\_nuass-yihti-wszdr-r7qze-32dgz-osovf-pracd-hg5tt-mwlhf-rvuyq-4ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:23.388 UTC | aabbc69d2ff0ed992cab501f9bcf760e5617baa231d052f1aa5c0fb2f9b0530a | 7148b1b7d92a60a9028bea9cd78b6ffae868606dc8782f56eabee843439e2044 | 180 | — |
| Registry enrichment · Selected comparison | 2 | get\_value (reused receipt) | node\_record\_ncr4b-rasb7-tueb3-n4uos-5nxou-3wbxv-xmyt3-wfdsd-vu4b6-5x3cp-aqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:23.388 UTC | 670a7f2ad535eba2fe6970b7140a435d52f71e90d3b917327380452240ead343 | 70c9cca5c6e03c843f57d4dd0dc062e66faca84be7e122e132b20ed04f15e15d | 242 | — |
| Registry enrichment · Selected comparison | 3 | get\_value (reused receipt) | node\_record\_jyh32-azcnn-mwosu-urewl-m3pyx-6pmlq-lu5fu-vqjyl-gwx3j-zqrjr-gae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:33:40.228 UTC | b343c7f811432c3a72c0d9dd43e3a2a85a7196c89508a76c2d23dfccb5b1135b | bf15b9a6e34c9ca55ea06258013eb4a9c79d84c14e45da9ec0f96555dae4e2bf | 178 | — |
| Registry enrichment · Selected comparison | 4 | get\_value (reused receipt) | node\_record\_yahq2-6rnmm-n7ubm-q76zd-256dl-5f7k6-jxx5l-njyo2-hl7tk-sqcet-6ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:23.388 UTC | 919e3a28b8c7194a66b5bb6417e7b8761ba9022d1edccfde451074803431efb5 | 3227731ab991b283e816f97b298fa7e716559678fed2a82b0e9f69c6f6ee2c54 | 186 | — |
| Registry enrichment · Selected comparison | 5 | get\_value (reused receipt) | node\_record\_himck-kjpb3-eih7e-knfcr-tkz7f-qzx45-i6xwm-obvn7-fw2hv-2zuy7-aqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:23.388 UTC | 1c58c99432e35aa6a44ea92b5c6eaac5d838d5be25deb32d4b2f0b033721b32e | 4a5354a55a96d2aa22ff6fbab737bc40fee212e342cc5aaa4aa6bdbffd2acf29 | 229 | — |
| Registry enrichment · Selected comparison | 6 | get\_value (reused receipt) | node\_record\_gj6gc-mbslq-bt63y-72b7h-xs2xw-6vyuj-frvp3-tx375-dsqx5-wem6o-vqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:23.388 UTC | 943937abd8401f45181b1c396e63a54a370a86b64908e009c07208556d30ad08 | 2b8bed7cd7f2c7f78d75b9996d7f77c9c160cbece4e9e15ed4000e623efb1aa2 | 178 | — |
| Registry enrichment · Selected comparison | 7 | get\_value (reused receipt) | node\_record\_jmuoq-7kbey-cbtmm-zlz6t-chwt6-dk7ly-d3jim-5nuu4-y5tou-l5egg-7qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:23.388 UTC | 44d220151c22c956b7b375771ad16f4c408fd557c0f0e8a6328b157561cdea8c | 4da5f76e8b130e187bb088191c38c23d36d30163312b8f8b6881a4ed1320d64b | 180 | — |
| Registry enrichment · Selected comparison | 8 | get\_value (reused receipt) | node\_record\_nf7qq-vkm72-lttne-dsnke-3x73z-ofybh-ogahy-vyvta-dgbny-s5dr7-qqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:23.388 UTC | 60c21d4b67a689d0cfa2aec037c12d7a3d764398b6a79bcb3e266be4ce4022a4 | a3223869f5113a5b02223c380955ff7da51c83aaaa82cb43a13e64fb1fd60bb1 | 178 | — |
| Registry enrichment · Selected comparison | 9 | get\_value (reused receipt) | node\_record\_5iihd-fkroy-ow5zp-hlvwz-bsgbl-mecta-kxubm-6adxr-ckcu6-prsus-fqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:23.388 UTC | 7a62ff32b48fb550126270cea012dbc9fbfa4c4cdb5f0db63f13b8418120914c | b1fc792d00e6422a5cec2f4e11b82e95f99548eb8f1465de06c98aecbf828416 | 172 | — |
| Registry enrichment · Selected comparison | 10 | get\_value (reused receipt) | node\_record\_sekkk-e24lo-s2zu3-5ltyu-kbzqs-44bpv-klm7l-72g2n-z7zxu-2pqpu-pae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:26.609 UTC | c70ae1996b0aa8b5b21b3a3e9fdd9fa0a7a410b828042ff76120cf542c920587 | db6f23b78638161f3602d2ea52104e98b6c256f589224e01cbe7a4ce37d6ce38 | 176 | — |
| Registry enrichment · Selected comparison | 11 | get\_value (reused receipt) | node\_record\_gvm7l-ds4n6-vkyjn-gwalp-3vdo6-qfmq7-pxhu4-zvqcu-ozvb7-qz3gr-vqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:26.609 UTC | 96ffe7270a7461601ee72684bdb22abbe9617f25b83cc973782e282b7a2067e9 | a2fcf6e45e81ca923f8eab342ab8124d8ad54582f5bcc4a3bc4cce7aa3cdae87 | 186 | — |
| Registry enrichment · Selected comparison | 12 | get\_value (reused receipt) | node\_record\_k2ovz-ptdmz-hzmkh-ntfqn-evhux-ktxz4-26jg6-qjjsa-rpgal-wkdjo-kqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:26.609 UTC | a0db7d8c0c5aea8dbf1f7cf39d87d069ff547e7b1a8fe400b372cad785ef090e | 55b306bcfc9abdeec86c0036058c33f28c173dfc05b7fdfd1a1d28d982d69c24 | 178 | — |
| Registry enrichment · Selected comparison | 13 | get\_value (reused receipt) | node\_record\_ulhxy-qlokv-5iual-yizlo-dtlmi-aavz5-bi7ez-kjwqz-la64z-cxjuk-fae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:26.609 UTC | 1fc40c50632b87b8e12dc3a1a0f3fab1049f7323e82b17370a6db21927207ac5 | 6ba6c8fd1e6c37e3e2836f9b8f5fcb643bc23160ea86a54379f11d4be10b3b02 | 249 | — |
| Registry enrichment · Selected comparison | 14 | get\_value (reused receipt) | node\_record\_lxgqb-dlqzi-schn4-i2mha-qh6re-eq3c2-3k6cn-oqumg-jkmgk-d4gex-3qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:26.609 UTC | 0f3c1de29fd44633ee8139a24a76745b4fefd5ea22aa83b1a6f404a6f000b451 | ea0c4047598314003fd03a361948af278190f38a0b99cf41e90abcd9648b10b7 | 182 | — |
| Registry enrichment · Selected comparison | 15 | get\_value (reused receipt) | node\_record\_4mfcc-d3te7-zk2in-n5hm2-tcquv-bgc2e-obpbh-xp5jc-7boqr-oidte-jqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:26.609 UTC | 8affb7a45de7c2b4c1d4b94f7222f9b2d753a5fd3a62fc44a51526726aeb96f8 | 7805f87ed8a5c9111cf34882b1883b2e56eff3a0fd6b5db76db2c9f1948de2f5 | 174 | — |
| Registry enrichment · Selected comparison | 16 | get\_value (reused receipt) | node\_record\_w2sev-mtuls-aa7m5-cdjgi-5vipg-2jn7i-4awvf-o6suu-73ebs-sw5db-kqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:26.609 UTC | a1902756ddba38d7f9873ac4aae710fecf73c60e709b12754843904cdf9c5ba3 | 95d140eea7ac8d4d6cac715c41af4af6d8721f86397b4d448d56a19bf7d0eaeb | 180 | — |
| Registry enrichment · Selected comparison | 17 | get\_value (reused receipt) | node\_record\_vysyd-tlwq5-f5vfi-kw2jc-ziylz-di2s5-sf4p3-iflm7-vyvjv-hz3b3-pae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:26.609 UTC | 63228db4c1bc42470212636ca70cdc034cf0b2b7c95189398766abf6e62f7861 | c82d8ac4a711a23263aef2a7b3a80c2734de9394fd18951323ee36527938a892 | 249 | — |
| Registry enrichment · Selected comparison | 18 | get\_value (reused receipt) | node\_record\_zatyv-4l26n-3lecc-xpeme-ul34o-yiye2-3d447-aiiz4-5pxtm-v44nh-cqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:29.670 UTC | d3f06f1aaf32db0d498d38cb3f2cce73a8f789058a637da5ca5c1109a3ffefa8 | 68410a1fa5f9a82b430fba33993f9b3873fa7d439a35c481f9d3b4f052d788a1 | 182 | — |
| Registry enrichment · Selected comparison | 19 | get\_value (reused receipt) | node\_record\_isegs-i4akf-kb7st-hnqjn-4col7-qxpph-pncbs-25hiy-5pwsu-nyw3x-xae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:29.670 UTC | 413580cda4ab5260edeefe0fb7bb1ee76f22ebd09c21b1ec1f72e259b4b84274 | 2fc0d2725eb69de30a49d509bdf4901375e01a397d6ba781a3d6c26642d18963 | 180 | — |
| Registry enrichment · Selected comparison | 20 | get\_value (reused receipt) | node\_record\_6hvx2-ymemx-tmykh-vxyic-bgfhv-2lcmt-3oy4x-rysuf-rnerz-vqokw-sqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:29.670 UTC | e8d04c817d117bf3352c3f42e10c94b3523d8b5cd8a83aff3b75d1ca86ea6eb0 | daac7a5b6a04b9f0ca4a7b60eae988a4e1dd83101f1f552388048b20c48716c4 | 178 | — |
| Registry enrichment · Selected comparison | 21 | get\_value (reused receipt) | node\_record\_5mpdi-v4qj2-64are-tbe6r-6335g-6tksh-c7uzq-w3xyz-o4p5g-rwnll-vqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:29.670 UTC | 5563a53e9959b3c67bc306005d1e584dd01b181ba2a4630213987b7ca790bc88 | de3aefd34289da838063c6a926eab9ed5c828339e2531bde56cabc5e10f4ef3a | 180 | — |
| Registry enrichment · Selected comparison | 22 | get\_value (reused receipt) | node\_record\_v6r7h-luxm5-nxusv-bvhek-sis7i-sitrx-ezprf-j2lp3-2tnlt-2m6yt-zae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:29.670 UTC | c6fe3c7fc9e5182d0d29991b252e58cfa3f34a9c80cd9b92d5c640e0527585ec | 02ef89ca2163b00bdafbf0eb516a4bcb88210707d475a376064180245e20e68f | 230 | — |
| Registry enrichment · Selected comparison | 23 | get\_value (reused receipt) | node\_record\_2nehn-z42p7-36s7j-qqcz6-sy5rb-euhte-necpl-egqsv-hdoph-gx7qd-6ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:29.670 UTC | c4ffb5e9449ceb82999a7b3350454ee29426373a8ff34ef0f9ed55e9b560be6d | a0c46407f5c7dab32b1d5990741c1918bd7d370aef9a98df3269968cf1006a8b | 236 | — |
| Registry enrichment · Selected comparison | 24 | get\_value (reused receipt) | node\_record\_3zfpk-du6xx-yg7j5-h7c5w-6rr7z-cmkbf-pfos7-lhu65-svdmj-co7nc-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:29.670 UTC | 16a67d66b859855db1e23e343fe7f3960017e12018e9982930c36f96c0e49531 | 44ed81f18a86c81dcdb7f24faa39daa4ad8e6269a9e66c73dc0b7de8789c9224 | 182 | — |
| Registry enrichment · Selected comparison | 25 | get\_value (reused receipt) | node\_record\_2ftux-ivgjc-t4i2d-lq5hs-myjdg-3h2pz-l2ddl-nsxfc-wlaq7-fkbc5-6ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:29.670 UTC | 741d77f34062d1aa092923b46f6c55e0e39e31d24eb7769cad9a7c665cde7cb3 | 13f7d9b1806a249ec31a7a2696b36dd8228dbfb0ae8dd5b6324858903ead06d7 | 176 | — |
| Registry enrichment · Selected comparison | 26 | get\_value (reused receipt) | node\_record\_nj7re-dvkal-yq25a-opp2g-5y3qy-3ena4-opd5j-22uir-eaakx-ljk7k-6ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:31.891 UTC | 2215a676d02561ab926d7e2d2e3e76f35d9605da17c8891379863562e8d04726 | 0a76d24f32e605f86b1e3e079087e0b20256d0f091af598f91102726b858d91c | 244 | — |
| Registry enrichment · Selected comparison | 27 | get\_value (reused receipt) | node\_record\_ihttm-45oz5-an5mg-i2jtb-fayst-s47j6-vmuwr-fqotf-mp2il-n5s5x-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:33:40.228 UTC | 02e670ca4067700af257232a1200cf1c3c504432b8e5e3a22b08af73876d2b05 | 11a9dc1913a930569372269e0a0e600e4245152b282254012f01ee91bd1a941d | 174 | — |
| Registry enrichment · Selected comparison | 28 | get\_value (reused receipt) | node\_record\_tbzjp-lv2kb-xhel7-36r77-rfa3z-6iox2-c4ttr-cppwv-naxob-n3arn-fae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:31.891 UTC | c3c5eef6644cf1c3effe32175cd6cb3a12ec463c461d653d6e93cdd977af6ab0 | 3f6862babab9c9758c7cde143669b9f8c6e0e1667b101900af1c50252e202b76 | 184 | — |
| Registry enrichment · Selected comparison | 29 | get\_value (reused receipt) | node\_record\_5veru-kf3gn-vjdxg-drid6-qpl2s-ojbxd-i73zf-kded7-7e4q3-5vuni-3qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:31.891 UTC | c3a78e077fee0c71db861f4c94f213079c91b8af02a9f833fef91bf35fb2989f | 7fc32d8c472532ee6292bfe30eca77b2361fb2f284b43ede7806994e3ff2e25c | 178 | — |
| Registry enrichment · Selected comparison | 30 | get\_value (reused receipt) | node\_record\_dw2ac-qodm4-snxe5-bnat5-2nu2z-mmogu-7gps7-z4gon-zadqs-3dbqh-pae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:31.891 UTC | 1244debc02e8c1a7e5bbde91ff18ed69be5e537f30690ac28ffb813b1f139629 | b2ed6444f420c18b1b374eceb243ffd426dc1d152afad7c193b21e20b32b9598 | 311 | — |
| Registry enrichment · Selected comparison | 31 | get\_value (reused receipt) | node\_record\_kaoz3-4okcl-24amq-v5y4k-vim56-4njvo-fwvyk-v4grq-kuqum-7zm3p-4qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:31.891 UTC | 2242576f1e4b8535af8adb748eaa52084ae5e7dd59641b211751be19d9e25757 | cebac6b382243c305722ff194f6b6978d4601f69ee7bd85d236b7ff4644a4d0a | 184 | — |
| Registry enrichment · Selected comparison | 32 | get\_value (reused receipt) | node\_record\_mae7q-ggnbj-xb52f-hvest-dgqoc-whvsq-yui5d-5cys2-zeold-l5ydx-oae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:31.891 UTC | 9d7dcae826f68c9995bd666e5c8c312b854191252df9bab2407de38fd0dd23b7 | 272965f4afdb13dc610df507fbadf66d0eb8b36d35a5c0838e38ef68f14ce06d | 174 | — |
| Registry enrichment · Selected comparison | 33 | get\_value (reused receipt) | node\_record\_24fcm-3onfs-cykax-al4jb-gvdd3-u76zl-ht6ef-hcsbc-xwf54-xbrym-xae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:31.891 UTC | e7e5646ed3cfd31ef743a24ac4f421072edac04e9aaf7654a8bcc20b426be2a1 | d803a8120f8a8fa2a2ea81078f5dce4e5f283c274f4931aab4b967c1db71f51d | 180 | — |
| Registry enrichment · Selected comparison | 34 | get\_value (reused receipt) | node\_record\_u4zo2-i6nsc-mowwj-lf6az-s6rdo-caskt-a6yx6-fke5w-qyezs-lyqvn-tqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:31.891 UTC | ef1f558b8fd4e2df5266e5f9506665d5e14c15d979356d8ba504bbe82a2fa430 | 1b7a7799f7088d1e29ab08fe47dcca663f2f8bf8e39315b3a12b1a569763f352 | 180 | — |
| Registry enrichment · Selected comparison | 35 | get\_value (reused receipt) | node\_record\_anudy-m6vfi-lphxb-sazpy-la4ti-2hriw-c67ny-butfn-axcel-otvuh-oqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:34.481 UTC | fcb0f85dc5015e0383e618a0d9c3bdca16ae18cdec1655a0bc43ced459715379 | f06eac5e322a894b67a8775a0407795c8c6803ae5d741c5a00890bbef7c326dd | 180 | — |
| Registry enrichment · Selected comparison | 36 | get\_value (reused receipt) | node\_record\_lh2af-66zso-76kqu-d57ag-jca5d-yvmfo-rcabh-ptlvj-ltfdf-kyg6q-lqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:34.481 UTC | 077fd9ef28d7cb24cc0db51130a52c38fb2b152ed77de64d52fca50b51ba8b43 | 39c2495f0ba24a5959c325bdcfd34163c1a10cf45e37f21ee67fef18fb855dad | 186 | — |
| Registry enrichment · Selected comparison | 37 | get\_value (reused receipt) | node\_record\_urnku-x7qn7-gt2mu-kueib-duqoz-xcdgj-hsnwl-5q32r-w3vqp-on6lq-gae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:34.481 UTC | 56f9ec11d7691e7a3f7412153c78344f2ebb033d9ad9c8b39859d4cec144988e | 3f885f8b984e1ab88631aac58bcee88a67a2442b923c9f9ed8a669aee00084d7 | 180 | — |
| Registry enrichment · Selected comparison | 38 | get\_value (reused receipt) | node\_record\_5gcqu-upr5b-ol3fj-vz273-3ov5j-s2dzp-d3n4o-c3rdz-rnhto-tovcx-zqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:34.481 UTC | bbf467613d1030d12eb19bdf55bfb11668e96bfa193c099afb115bcd997cccab | 0ef159818c57b363efb9dad357eab45899787175d09b8778bacc5d0823c4613f | 184 | — |
| Registry enrichment · Selected comparison | 39 | get\_value (reused receipt) | node\_record\_oxevh-yptgl-yzu2p-w6dyn-lr6jc-b2xaq-aatz2-yyfot-hm4pr-ucvh6-gae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:34.481 UTC | 6ea59c6143b946922b5d5d4da8c4c72f8361b4e4feb97e3c9dc6d1930a68f30b | 9e606e701558695a0d0c72b2729df9aa81ec7eab3aa57b9cae668d5eddf7dcb2 | 184 | — |
| Registry enrichment · Selected comparison | 40 | get\_value (reused receipt) | node\_record\_q4ksz-lpvfy-ikkem-wyuaa-abopq-nmu5k-ovh6h-xfoqk-hx3x3-g2bk6-4qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:34.481 UTC | 4f1736490405fe383c900e27714428b8f44e995806f2d800372844184da1b77f | 78f67ffeb348c30ddf03074bbf420fb87882ce7599ce2c38f15bf9e93e384ece | 180 | — |
| Registry enrichment · Selected comparison | 41 | get\_value (reused receipt) | node\_record\_uafcv-c76tx-jzddu-wxygw-4yzkm-nyr7u-iwk57-bwind-wmupb-2wos6-4qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:34.481 UTC | fd5081c594fb73cb79353b7c027f2485c24c58564c4b03af221801a711d3c2a4 | ae18085ac8a0842c869a7268e0ba751a8b228094d33366291f72699428ff0a84 | 184 | — |
| Registry enrichment · Selected comparison | 42 | get\_value (reused receipt) | node\_operator\_record\_f3toa-2qbnz-67mnl-ws76t-asi36-oz7vd-w5xjx-u5n75-jchls-uhioe-6qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:37.152 UTC | c2848f4dc6a7f7d24039df33d2c9a3084e2e2b06d7bcf5f77413ee3ff78793c9 | b1433f5d41c0dcab106b86e81b1d36f582a49b44fd568b2cacafe9ab2b26e497 | 111 | — |
| Registry enrichment · Selected comparison | 43 | get\_value (reused receipt) | node\_operator\_record\_3bohy-zygmq-6novb-wm65r-3k3y2-deh42-7emld-zhqo7-xl2oa-iextm-fae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:37.105 UTC | ec17c300360d82c6f82b31217a809e700e090ff0c2dee07ff3bcfa4fcf47c2c9 | 55f1550a690609159b3bdbc1d34f5c1a122b5c43252024d19d08f8f461ff4185 | 111 | — |
| Registry enrichment · Selected comparison | 44 | get\_value (reused receipt) | node\_operator\_record\_aaxec-cijpz-vzdwe-546fi-vahtf-s2awa-ldn7q-mzl2j-gmvhz-56zlq-mqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:13.566 UTC | c3f4fb7ae09e373cf6eed6a9935f778430542ab5311de5018b2139b20fa22278 | f87eb33f44dcad38eab6fc156784ad8de9d1e262c856df52cd28183736dc7c06 | 111 | — |
| Registry enrichment · Selected comparison | 45 | get\_value (reused receipt) | node\_operator\_record\_lis4o-siuek-6zrm6-g5pkh-lswnt-ttsd4-henvb-d6mit-lgfpr-lynph-xae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:37.105 UTC | 113bbd6380dec8914082faa5c414290ff818283d19d8da9092c577f976e00fbf | 036b7beaecdc2bb0d0bc38cfaebea5cbf1f03ea34d1337fabd1ed4f0278bca68 | 111 | — |
| Registry enrichment · Selected comparison | 46 | get\_value (reused receipt) | node\_operator\_record\_ywjtr-pq5wc-m6foq-tyxvk-2a3wc-dlg3k-aaebf-6rk2d-5yvn7-tf743-gqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:37.105 UTC | 8ccde95ef300d8036644dabf4736c6633465d5f7b5ef487a0dd8953c43290d03 | dadc426c4ed0ad70fdbe19e6abdb69b967d337e2199bf225dd0762b55e88d766 | 111 | — |
| Registry enrichment · Selected comparison | 47 | get\_value (reused receipt) | node\_operator\_record\_lgp6d-brhlv-35izu-khc6p-rfszo-zdwng-xbtkh-xyvjg-y3due-7ha7t-uae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:52.935 UTC | 4f6ddaeb945167c76e1f745a3c7c50e2a79b98e1bfda28cc53905951668e325b | 8b2fbe78cc4b1377882bb74555264106dd4c5970f199b579868fc3e5a41245fc | 111 | — |
| Registry enrichment · Selected comparison | 48 | get\_value (reused receipt) | node\_operator\_record\_z6cfb-dbya3-nh4pm-nyteq-76n7d-xzi27-tf3cg-t7sz7-244qt-6rnjy-3ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:37.105 UTC | 466d72fbd4f17d69e8a349a0d3ee7ffd3a936ce8819b12fd1cc153d73e13e695 | 5e37a3d63b22bf305a4390e8157306363a2ee4941c9f7b94ba021e04e98e4b39 | 111 | — |
| Registry enrichment · Selected comparison | 49 | get\_value (reused receipt) | node\_operator\_record\_iubpe-vrzpt-cdf5f-kkzhq-rgp63-dkbfo-fje7f-6aknf-jekzg-3s7tv-oae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:37.105 UTC | 200b9478825f84108f6cc5c6bb22d829187ced08dbd7b87a489b32f5aaae7ef5 | d8d67c14feb40862f4fcb65744b2813b5b778e4036f680f3475f689256e0dad4 | 111 | — |
| Registry enrichment · Selected comparison | 50 | get\_value (reused receipt) | node\_operator\_record\_7rw6b-6r7qv-al3uk-rimg7-ifkjv-hettz-lhmly-t55g7-xrwac-25ayy-wae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:16.219 UTC | 3be1d7c7504fb9ad8524ddb39894b98ab0251fd092fa0c05d8497d6443285e48 | c3be55698ca63e14b767c582e6e52ca7d62e43a2839332ec503ae7aa9217b0dc | 111 | — |
| Registry enrichment · Selected comparison | 51 | get\_value (reused receipt) | node\_operator\_record\_raiov-7se2a-qvvut-fosrr-ewckg-wwvx5-yiyih-msga4-kibn2-tel4j-uae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:37.105 UTC | e05939e226e57408dbb4aafb3bb34a382c6d6f3986b5115b68bac9a69e5df6b6 | b2710ec2be87717d6d16218438359d17bfcbc330253840d99106754c535ea89f | 109 | — |
| Registry enrichment · Selected comparison | 52 | get\_value (reused receipt) | node\_operator\_record\_hoqyg-qkf6b-ulmyi-zfk6z-fuvlo-pekr6-goigz-qweij-xhghd-vibjl-jqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:37.105 UTC | e2b64c82f1942bc9f8f3fe7e1d87753036e9e44a58dcf0c7ac6302fc85dcccc3 | 8a65500d77482cb7333b999e77d12d4c8f37c9bfdd5d4c902d431593db784280 | 111 | — |
| Registry enrichment · Selected comparison | 53 | get\_value (reused receipt) | node\_operator\_record\_yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:37.152 UTC | 8d2fe30427dfe092ea0d77719190d391670c3315d8e2829bb091b032be365319 | ca9c6270a2eee12e05feddf03db98b6bf0b4a8fbf273f3fafd675530655505f2 | 111 | — |
| Registry enrichment · Selected comparison | 54 | get\_value (reused receipt) | node\_operator\_record\_nhr3z-ekrj4-7usls-kmdbv-esy2j-3wvez-ck46k-qpdn6-i23c2-5xkgr-dae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:37.105 UTC | 1635c8254842f5a07b841f799c9970a89bdda1544d05b05b5b213bcd62a2d5cc | 72d3462750c6e49cc4bac5e25306f966e454a361dbae4ddbae63332329dba2b6 | 111 | — |
| Registry enrichment · Selected comparison | 55 | get\_value (reused receipt) | node\_operator\_record\_ymenq-4sr5h-3imm6-kjjw6-2knuy-ntmlu-oqf5k-vdnzv-z427q-gqdot-sae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:52.935 UTC | 8bf6014d860bf1d2654d0b1fb2f44d07dd9b1e721eaeb36d60c3e8aa3a57de94 | 3412de73c6ecd72851df860d5d7ecd752ee33709ce6b98d92fd1b7263acdb272 | 109 | — |
| Registry enrichment · Selected comparison | 56 | get\_value (reused receipt) | node\_operator\_record\_vicvb-nkzkt-tj2lz-yzzw4-gfcsj-3eggv-izdti-tarpt-fsojm-lgq22-wae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:52.935 UTC | 3376f718ddc6c16f8741195af9af9fb8ecd965670ad12fde2b48ff1abad61d3e | 74524f4e0d2dfeb212e54508286e6ba4655c127fb7df49e27ec65e3b94a430df | 109 | — |
| Registry enrichment · Selected comparison | 57 | get\_value (reused receipt) | node\_operator\_record\_nvocp-jlbys-d44wi-od3pv-iws4n-2nll3-73hqk-koh72-3obvg-kt5v3-fae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:39.713 UTC | 2adc83a2a306a77d207860897cfd271e191bfd6835b33985fb8ba31ac9aa4996 | 98581a50073d44e00317fc56a6e4a4a16f592a52acc99d0761a9cc5c2d58f7d3 | 109 | — |
| Registry enrichment · Selected comparison | 58 | get\_value (reused receipt) | node\_operator\_record\_5p6xp-glfoz-fgh6d-4rx7e-hix7t-c4vcp-u2xhn-gv4mm-fkozw-6mntb-7qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:39.713 UTC | 1f1449b2a5c74bad91b4b7cfa49378bbde00e60917cb540b954f3d8954851162 | b28ddc3259e06ca686eea192a9eeadef94c1706fad4453b444509d561ac705b6 | 111 | — |
| Registry enrichment · Selected comparison | 59 | get\_value (reused receipt) | node\_operator\_record\_oorkg-ilned-36bwb-vyprm-56g55-hp6xq-gucq3-fmn2i-44a4e-txzlp-gqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:13.566 UTC | 846116969f4ea4e597f5889d15166b50c5ab71b90b07ca0c16291b6113ed4938 | 135e9b11f53ad9ff4d8f740454628af01e7565249eb52e96b5775a573ff3b14b | 109 | — |
| Registry enrichment · Selected comparison | 60 | get\_value (reused receipt) | node\_operator\_record\_4isre-d3zxy-xpque-tagdf-xdzjp-hk7x3-szquu-kuwej-52cfy-f6jwc-zqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:16.219 UTC | 1c28c19c53092c9971ff01e791122cfd6a5c3e48d46d214a9b77ba146cbe0b04 | 72cfb5bbe4e6b957a5caa451bb14ba955120e616ab2f8d2ca9c32b7a38f8d914 | 111 | — |
| Registry enrichment · Selected comparison | 61 | get\_value (reused receipt) | node\_operator\_record\_mpmyf-juliu-5qwcu-ofamg-es7ug-4mjt4-w5lht-dbrfb-ualjm-hcwmn-pae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:39.713 UTC | 312211bde06e6c254b1a60246da497b635ca3bc9a1193c7b7d7e446f22a05605 | 6a7dbb73f28bf7888c6b63b45b52abcd8bdaecd4663cec1e90dff9b30aeae692 | 107 | — |
| Registry enrichment · Selected comparison | 62 | get\_value (reused receipt) | node\_operator\_record\_bftbl-quva3-hsn2r-qsjde-goegh-rupku-gb7xx-utj6e-lswl4-hclva-bqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:39.713 UTC | dbaf602f4cd27b981c8e0ef3b0c1d6626bd2c91a50a73da7b61f22b8b6836a38 | f9bc5f223da4ec775474ad99c2ed041b10b99a8b48d0c261f64a9b79ca7a0364 | 109 | — |
| Registry enrichment · Selected comparison | 63 | get\_value (reused receipt) | node\_operator\_record\_mbnsu-w4xfc-pmdok-r2lwo-wxfr4-gigu5-4idcm-5uuuy-znvby-biiny-jqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:39.713 UTC | 0d66e6a961f4b15013f8f5ace2841acf42f8537ac805cd3c07f4d7fa0e286896 | 36484f2a914dd47d16c1e60527838bb9c29696c4fc80f3cc7d80e652499f7d3d | 111 | — |
| Registry enrichment · Selected comparison | 64 | get\_value (reused receipt) | node\_operator\_record\_ukji3-ju5bx-ty5r7-qwk4p-eobil-isp26-fsomg-44kwf-j4ew7-ozkqy-wqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:16.219 UTC | f0803e21b3d458c16b7e245e95e028365aceabdc36285a580fec3ec6e8af8f10 | 18f34b2457963b69a7a90ffed70bd83d896a84247f4360ac5e397269e4225839 | 133 | — |
| Registry enrichment · Selected comparison | 65 | get\_value (reused receipt) | node\_operator\_record\_ihcmc-o45dd-elg2s-ntnhr-l4c35-datk6-gsyeb-m77as-yjzd2-4qyxz-xqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:39.713 UTC | 5472c8e9587b882740afeb3899bc87b2cf7688ab9102e399e113ce239a615ba1 | fdd676075bff66edb538b21b595af0db66770ef0b44a8ee599b8ba759318f407 | 109 | — |
| Registry enrichment · Selected comparison | 66 | get\_value (reused receipt) | node\_operator\_record\_ap2qh-n5jrf-vpjj6-i5pap-qxnhr-4tnar-yodpw-kh6fy-c5w4z-gibij-5ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:39.713 UTC | 6f7c597ff1ce63b44c95d0b2fb7dcdcba2c1c0a2cee3c0f7e4679787ae4bc5d4 | 85e57f88f7fa918603e3bb726b6ce289c0a6dc39a27d1910ecaf3ae9bdf7a678 | 105 | — |
| Registry enrichment · Selected comparison | 67 | get\_value (reused receipt) | node\_operator\_record\_jtrpk-wokqg-aqmcn-esiq7-fip4e-dl7lv-iwdyj-cu5pm-wbg7i-4jl4t-wae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:39.713 UTC | 32d425ad2a4b5a5f42b298cefac23d59f836bb319545a39feb602d22907c4bc8 | 062f7237a6310b21827142faa3d7003ae741febab3f65467e676bec3944e1d38 | 111 | — |
| Registry enrichment · Selected comparison | 68 | get\_value (reused receipt) | node\_operator\_record\_3xiew-2wo3x-tnbn2-o7kok-wwsnw-7koo2-gna5r-rlrt3-zotsh-dwpg6-kae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:18.791 UTC | b21221778de9906fe9065c65fcf60bf2eb2bb2b96297b49f3bbaaf9fc4faabac | 4fda33a5a801a2a77b279e64936a4bf7a946eaa864d8183da822c71cf2b35bbd | 111 | — |
| Registry enrichment · Selected comparison | 69 | get\_value (reused receipt) | node\_operator\_record\_4lbqo-vgpoe-kemak-voout-777uo-kk74n-fnct3-pc4eg-3txi3-7cghf-rqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:42.522 UTC | 304d0910727542fd7b95e228c03dfcd029d73f599ffd540ceb8b020a59abd3d1 | 511f93491b3d951d199c0f81bdf188aac7f736db4740062d81a925dcacf95438 | 109 | — |
| Registry enrichment · Selected comparison | 70 | get\_value (reused receipt) | node\_operator\_record\_a5glg-n6ul6-rkuc7-idthk-fb2fe-d5m75-4g4l7-22yko-h27pr-q3a7k-lae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:37.152 UTC | dd71c906025855f4f9165288f12db3c7f452ed62e260c4284207832e13edace3 | ca3dc094aa5bf974475b42b231448e3809b20828259d66d6528e1dd3c05ca456 | 111 | — |
| Registry enrichment · Selected comparison | 71 | get\_value (reused receipt) | node\_operator\_record\_ueggl-7wvx2-2eezj-mgjrg-w6tmy-ngmye-xxbwu-gumli-hdf7u-zzpng-3ae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:42.522 UTC | 1efd3a7df60921fd0881ff1dbb5793b3413b29558897e7774acf91587d3838ad | 4d3f35a5ce9bed15129510edbb22ad3f6fd972a1f183ff0f01ac2563e5b8535f | 112 | — |
| Registry enrichment · Selected comparison | 72 | get\_value (reused receipt) | node\_operator\_record\_x7fjr-ngws7-jpjtq-e3c7s-735uk-gyusv-ppoeh-n4xhg-fwjck-um6pf-fae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:37.152 UTC | 66ade23b1e668288a8f5569f82aa741df0b69aaf81f26bc1aedab3c5b3d05683 | 21934e80f70a0c1e9f887e813b4acc79e9f6834c0f542ea4c986a203df2e7fa1 | 111 | — |
| Registry enrichment · Selected comparison | 73 | get\_value (reused receipt) | node\_operator\_record\_feb2q-mgxwe-okz7r-juws2-mahg4-wflqu-oeflf-kvh4r-qaqit-hbqpg-uqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:42.522 UTC | 83ed9e897df26d04c557f16119ab750d9679991078c4f6f6b1f9b1d10dbb1e57 | 7e64a27610eb75b185bd42c8f4ee7e3dcb79dd3380076f7f4cc347a425bfa766 | 111 | — |
| Registry enrichment · Selected comparison | 74 | get\_value (reused receipt) | node\_operator\_record\_6zkgt-w7agd-kpvte-mia3x-sxucz-u2r7k-vfphb-tyhvv-i6hsm-h2ueo-uqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:42.522 UTC | 2d2427e1529452bdef732b701348d90e1f30f3e564d9260bd3da7f4fe7a37648 | c20e6288234b2e6b24d9a05d0d6ca5a17bbe55d9e2e3ced21b7ec0a15448b73d | 111 | — |
| Registry enrichment · Selected comparison | 75 | get\_value (reused receipt) | node\_operator\_record\_5dwhe-vpbuf-zz5ml-ylu6k-7y2z2-36ywv-5e4wf-advxd-3endk-icvg4-cae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:42.522 UTC | 2b8b4e2f27a754f6337658cb6f1216c042c9215845e4651e00032c835dc39201 | 4cc5f6d9165cdb5591c42e77c5d853080915003c4a3e8ba987d74bab09397a77 | 111 | — |
| Registry enrichment · Selected comparison | 76 | get\_value (reused receipt) | node\_operator\_record\_zc635-ppr46-ap6eg-pghtn-wtnxz-6czvv-a4uxm-adjgb-wtoh4-2ddnl-uae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:42.522 UTC | 264f06ba40a355cf4e4a9bfcb1db4fd9b46960550f2017ade1f9e50d3f32dcda | 475dda67ab01538d9c01d21c9555272280daf405e8f3755807a46aaa5e6cc99a | 109 | — |
| Registry enrichment · Selected comparison | 77 | get\_value (reused receipt) | node\_operator\_record\_eu5wc-g7r7l-zzy2o-227af-hfvin-orflw-4vdlf-j7gks-n5wrj-zezt7-tqe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:18.791 UTC | ff4794b26dd80cd84060969a4788761c5693f30332296f8f9b87504466011ba6 | 2a3d6e4269931c35145bb89744a4dbe5d821650788676da30525cf73bf6b8651 | 107 | — |
| Registry enrichment · Selected comparison | 78 | get\_value (reused receipt) | node\_operator\_record\_74vhn-m7sov-ufexz-rjuzq-hgidx-jls6i-xufww-phun6-s4alk-mt3ha-5qe | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:42.522 UTC | 7987deda1286105e94d94ad4a4d769320055d31c1a418e762bd70b43a9ec9aee | 7cc16fdeca19609bc25143e25feb9b2028e20b6270ec3cb61ff94675e080c589 | 109 | — |
| Registry enrichment · Selected comparison | 79 | get\_value (reused receipt) | node\_operator\_record\_ylbc3-d72nf-cv76h-era7m-zefob-r5kyw-kvdtp-xq4ep-nthfy-ml5ua-iae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:55.111 UTC | bdb4b9ac2ebe76ffba825fae5e4032b884918b3b9ff8eb3496e823a8831eb8f1 | 09d96901f2fdeef8c1268f1f40488620f22760ac23f423bcff9a478a640c6ac6 | 111 | — |
| Registry enrichment · Selected comparison | 80 | get\_value (reused receipt) | node\_operator\_record\_c5ssg-eh22p-pmsn6-fpjzj-k5nql-mx5mc-7gb4a-4klco-c4f37-ydnfp-bae | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:18.791 UTC | dbeb417ef51ebf206c6d8705242fe6a58c337406f420271030c7082956d784ae | 128462328aa19548d24a54eaba4828106e7356c0fa51840aadbfe457f95f79bb | 111 | — |
| Registry enrichment · Selected comparison | 81 | get\_value (reused receipt) | data\_center\_record\_ar1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:45.183 UTC | 89cd03af53612e7a9303ed456a144df5b6c6991649939c5298869edb33737630 | c0839cbc5c8c5f99cd558494bc95a297de911ff44a94599483d8f1eede96a3ff | 89 | — |
| Registry enrichment · Selected comparison | 82 | get\_value (reused receipt) | data\_center\_record\_bc1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:45.183 UTC | 56adf56fc33526399ce1b8de5de070f06caa2c5667af862eeb91979fb2c171a5 | 356705da5622503db0720e5fde5815a73e5511644f85d746124a5579b8c5f48c | 67 | — |
| Registry enrichment · Selected comparison | 83 | get\_value (reused receipt) | data\_center\_record\_bg1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:45.183 UTC | 7066d8943cbfd02be979c69d8aa0e8baa7fbbc2b3b5a7842fb14d83a94ecf072 | 41ef43fcfc58c21c6720fbf415a343bf3b0ab4c1816e5f633d48a310d11f69e1 | 57 | — |
| Registry enrichment · Selected comparison | 84 | get\_value (reused receipt) | data\_center\_record\_bn1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:45.183 UTC | a275a2bf6765ba8f6613e8c593819e13ff16e9992d29de02f5ac6f87a382f56a | 79e1aaa1b284af487ba718d57c30b8b3c967a5c442dd873de43c420ea1a463cd | 73 | — |
| Registry enrichment · Selected comparison | 85 | get\_value (reused receipt) | data\_center\_record\_br2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:16.188 UTC | ceede128191612dfb48343fb265ef60c1ed8410dd1427c892735842e97f00384 | 4700170a4bf4480762729c9482fd3d2b34901e7d826742f90aa419604c463d98 | 62 | — |
| Registry enrichment · Selected comparison | 86 | get\_value (reused receipt) | data\_center\_record\_bt1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:45.183 UTC | 30f0b25f3fb6ba05402ff615617da168d6182954f017224dc9f33a719ad8fc43 | 938e30a1df74b250b88697cb55743087aaccd468e1246398014e05275d9ce39e | 52 | — |
| Registry enrichment · Selected comparison | 87 | get\_value (reused receipt) | data\_center\_record\_bu1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:21.585 UTC | db3b36fd6c6e620ba9bcb1a5c7fd522a0e50d3e3036273726663f7c9b9d5931c | 10a377d477c585d54013f0b053ef7a8772021450ce81f964d8822fde1c2975f0 | 51 | — |
| Registry enrichment · Selected comparison | 88 | get\_value (reused receipt) | data\_center\_record\_cm1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:45.183 UTC | 201b81959833dc31ea04dc2e7d0582c72052314d45a7c6b678ee1493629d84c7 | 196a9e101c271c668cb422d44200eb74f22a2236e8b7b94ad613749e3542bdf6 | 54 | — |
| Registry enrichment · Selected comparison | 89 | get\_value (reused receipt) | data\_center\_record\_ct2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:39.349 UTC | c36b300a9e681e461251dfe5175d7be1ef74317241a1b39a4bb2196b765983b8 | 05978248f855294ec52e7c98f5c316db09439ff76c4b281117e08426be66018f | 52 | — |
| Registry enrichment · Selected comparison | 90 | get\_value (reused receipt) | data\_center\_record\_dr1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:45.183 UTC | 784596794f534310eebde014fe722def3f1fba387e719470c8621fcc7c4ea53a | a6d4495d574de8fd7d573e50e66fbed814a2f01fd3b71af081b6215c4fd8d6a3 | 58 | — |
| Registry enrichment · Selected comparison | 91 | get\_value (reused receipt) | data\_center\_record\_es1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:45.183 UTC | f5c0a3fdd60091b9651b0fbe258bde7794f340335b79522ed2c0b662748e8570 | b6a83b7fbad389bbb2e3229826901dada23ba235f27b2b44c35764cdda612027 | 50 | — |
| Registry enrichment · Selected comparison | 92 | get\_value (reused receipt) | data\_center\_record\_fm1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:47.786 UTC | be5b33b842b0bdf21c225997ba742cdf5525300052631ef9ea0c6cd1474a7ee4 | 4d3405b1a64b9dd506c5a6d2736a9196341d6561259aecd13244c73097d3b562 | 72 | — |
| Registry enrichment · Selected comparison | 93 | get\_value (reused receipt) | data\_center\_record\_ge1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:39.349 UTC | 91fa0523e6e78f51aca4808258d5e8939a2ec4c56531c0d5db00061de5a74d35 | cf19de915d1348d931b735f33a2ec23f23ef6e7aea7b95136c21521ae239a39c | 49 | — |
| Registry enrichment · Selected comparison | 94 | get\_value (reused receipt) | data\_center\_record\_hk1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:21.585 UTC | d2c9f69da7d6ae00addac01b7f7aa907f322124b83d7f66c1c7095e3f70691a0 | a0623e80bc5fc3d5997b639dc9df02b6b416761e26f48d8a04c020945680943e | 49 | — |
| Registry enrichment · Selected comparison | 95 | get\_value (reused receipt) | data\_center\_record\_hk3 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:47.786 UTC | 93cd1dbf52a4f216c676d1cc4d50e5d74094da04a082781fc23304b89aaa8f22 | 703e7654239492219f6ef1ec0b2ff335f86680a4f28a73c19c3a2ac32fde5f98 | 49 | — |
| Registry enrichment · Selected comparison | 96 | get\_value (reused receipt) | data\_center\_record\_hk4 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:16.188 UTC | 90dcbcba192fe92cf3b868d90b9cfa875cffda7ea87fc123c5019ed2d6d39a5a | ef55f61f9e75cbc5b03f6084221cd013af6bf61d45018e1ea249f3ffb8684921 | 48 | — |
| Registry enrichment · Selected comparison | 97 | get\_value (reused receipt) | data\_center\_record\_im1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:21.585 UTC | 8171a42e3946342fdf0a9576dcd2bd1d75d8c831091cea055ca25d910977e647 | 1f5097695d5bfa4382a41a7d4be6e2f4d43b1fb1254eebf83cea6feb374f64c9 | 56 | — |
| Registry enrichment · Selected comparison | 98 | get\_value (reused receipt) | data\_center\_record\_im2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:57.909 UTC | ede32e1cfddf45b4203887d4b0128e072c97a75dcc6984680821196ae721d68c | b6342cf5bae017509ffdab3a2097920ca6217207bb9b2723f282a329bb05c628 | 54 | — |
| Registry enrichment · Selected comparison | 99 | get\_value (reused receipt) | data\_center\_record\_jb2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:21.585 UTC | 41211a063a9c22b4b4d0245313bfe47e929475aec6fe8336fd4656e5622d28ea | c3de5004f3e0bab997fdb6a247ebeebcefdf8185b1d61f52ed5b634cf48f2fa9 | 63 | — |
| Registry enrichment · Selected comparison | 100 | get\_value (reused receipt) | data\_center\_record\_jb3 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:57.909 UTC | 36315a9183e2f1b02ecc2c04084d59d1823327e92bd59c28275e2dad5bead5a4 | 9257d1cdb4c0a85b98da1b4316509b65097acb58160e1f273dd84f67e32b9dd8 | 50 | — |
| Registry enrichment · Selected comparison | 101 | get\_value (reused receipt) | data\_center\_record\_kr1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:47.786 UTC | 6ccc9e741fb3050cb9643f661e40b65cffc6be0d5a67d624553528e8c2fe7293 | e9f8c63be7e127b33d1150cfd70776bd3c884fe2a511906e8e413e57ae11c531 | 42 | — |
| Registry enrichment · Selected comparison | 102 | get\_value (reused receipt) | data\_center\_record\_kr2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:47.786 UTC | 33904270a5aa799875c3555fb714b8bf698f1acad225ec206ac16680d41326e0 | db8915b061b89414bd5d72c79c882d410d26ad5074cc0001e3609d77d6b68e26 | 45 | — |
| Registry enrichment · Selected comparison | 103 | get\_value (reused receipt) | data\_center\_record\_ld1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:47.786 UTC | 7f56fdd37cfab8571d0bde640f9e3c65665347ff089253893ad59fae0a39ffea | 4c0bb1f7dcebc8ae7dbb2812648d148e705148f027766daa0f4a73f9307f03ef | 54 | — |
| Registry enrichment · Selected comparison | 104 | get\_value (reused receipt) | data\_center\_record\_li2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:47.786 UTC | d94eff0beaf0761243bb5fd9cae1a987a0315f5d2405c2516b72d9da98b31bb9 | 0c9b5ffa0c8395d4c7ae8dfd2b4cbc5fb2b338d690e60c8de44f8dce69dd9036 | 57 | — |
| Registry enrichment · Selected comparison | 105 | get\_value (reused receipt) | data\_center\_record\_lj2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:21.585 UTC | 2a5356f67154b4ce5ead05ec4fbd59d3856c5fe22a4701ee3347511030e51330 | ce255c8a6ab1ef92f40f537c193b09158abe7744a6b680a0dc6fe49365d13ad6 | 55 | — |
| Registry enrichment · Selected comparison | 106 | get\_value (reused receipt) | data\_center\_record\_mb1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:21.585 UTC | 6df17ad7dbb702f89ad42cecf413b608783d8bed3f9dedf46a5bdbef0a2c29b8 | 0f2f0864280c7194e987163feee911fd7190935a417cdc1cd8ce7d418ae53df2 | 53 | — |
| Registry enrichment · Selected comparison | 107 | get\_value (reused receipt) | data\_center\_record\_mtl1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:47.786 UTC | e98c1bfe50a63b4b6108a06d9c572538914eb4551329a079bc7b73240e54537d | 058df8cad602f7e2ad115f25fb5b943f0a0f4a81947180ea385fc09cfaf04f99 | 59 | — |
| Registry enrichment · Selected comparison | 108 | get\_value (reused receipt) | data\_center\_record\_nd1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:39.349 UTC | 6362de1b693d3f6406e2534e361c3dcf5e8c72a05e4a69c7482ba4675abe545c | f82211b477eab656aacf2a8dd2c122b1ab365cac8118616e034961d55f1f8e08 | 61 | — |
| Registry enrichment · Selected comparison | 109 | get\_value (reused receipt) | data\_center\_record\_nm1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:47.786 UTC | aca3ce5f3a64546a3aca4a17c07f18d34f91ec1692e70a8ea9c140f4c219aff2 | 9a733b9f0173f0ea07b5c547c98b810e13255a83f31f7be6fa6eb161ccd22e76 | 52 | — |
| Registry enrichment · Selected comparison | 110 | get\_value (reused receipt) | data\_center\_record\_pl2 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:23.788 UTC | c627961a5ebc9c496c2bd5e01e0bbf25b87c6b9b00157ef9469cc9b541aeb0af | 7e0739d8f49ab5e841be5444a4bf280c278bf3fc5b6c1a29c3c7178cd235bc97 | 46 | — |
| Registry enrichment · Selected comparison | 111 | get\_value (reused receipt) | data\_center\_record\_rg3 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:23.788 UTC | 77995d73fb77ed05efc751bd672ba01565dcfd44931aca545200efa5b47870f8 | 40b84b11a4767306abfad18b475d88cc410c9c6e601fc9abef4c309e037a3716 | 45 | — |
| Registry enrichment · Selected comparison | 112 | get\_value (reused receipt) | data\_center\_record\_sc1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:39.349 UTC | 7cefd0c4c9ff0e8968f89cb09476075572f62e8f14572451912e6cafdf07b6d8 | f6eb434904757db5ba0765775edb48f20eabc6f2c54a2e87823351cff4d164d6 | 54 | — |
| Registry enrichment · Selected comparison | 113 | get\_value (reused receipt) | data\_center\_record\_sg3 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:57.909 UTC | 89b8134b623a3114b1d33b839fae6690516917c45ccf6df9bb2c1b2825e6e4d6 | 90929f77df0b87158be9d169b7a4530d3702cdbcf5a548deaf9d1c9a98d34e66 | 57 | — |
| Registry enrichment · Selected comparison | 114 | get\_value (reused receipt) | data\_center\_record\_sh1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:57.909 UTC | 0759253834ae2136511afd16b374e7f05b410b0c5fd13d80deba60d7c915f6ef | 5efaa12dbed1f6f6ec61857abab3f001b8e7c8193e92b72642dbe71707ae36c9 | 60 | — |
| Registry enrichment · Selected comparison | 115 | get\_value (reused receipt) | data\_center\_record\_sj3 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:50.373 UTC | 83e0f8bc97069243eb5390f1d3a3bbf94894db2b989fbd4b9f9f9512da315f82 | 544c70ff00ec165e5dfa5984b2a8948e18198a318a237fc98acd1b278d5b748f | 65 | — |
| Registry enrichment · Selected comparison | 116 | get\_value (reused receipt) | data\_center\_record\_sl1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:23.788 UTC | fa14de7e179b7a3e3c01a59e28b0174010c44782aada8a5d3c4f9b0e201ffdf2 | 8db4a62cd24fdfc1c6ac20dd26e04d6c22fbb2d0a0c5a69fb6a6843fea4b60ad | 54 | — |
| Registry enrichment · Selected comparison | 117 | get\_value (reused receipt) | data\_center\_record\_tv1 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:50.373 UTC | c343ae18887b6fae979e172ee20ef3a3c5afcd9df3e16f6fd98590521e2afea6 | bd8ff141cd5a9befe51d3d4aa19e92f2b84c2665d6f08b6c0dc8f9a4d26f5f2a | 52 | — |
| Registry enrichment · Selected comparison | 118 | get\_value (reused receipt) | data\_center\_record\_ty3 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:34:39.349 UTC | 45ed12732a79777a2ced3fc290d62fc577271696076af0b2afff0e100ca6b315 | 9b914fd2c10cfb81862c10844447af01e280a5af3008521561e21955cbc5c0c3 | 47 | — |
| Registry enrichment · Selected comparison | 119 | get\_value (reused receipt) | data\_center\_record\_zh5 | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-11-30 23:35:50.373 UTC | e07445d20df5922e6b11ae473f450e70e674f2d16ffac61f2d570717b897c8d4 | 89951e82b567e469034ad419a60ac364a932c43ec312dae86274a1c1094a31bc | 51 | — |
| Registry enrichment · Selected comparison | 120 | get\_value | nns\_subnet\_id | rwlgt-iiaaa-aaaaa-aaaaa-cai | 2026-12-01 09:06:08.547 UTC | de47edd8afc35c77fe12ffc942e217fd0c62f4be32522ce42aa98c5eb9de8eae | 74ca3bc2b0e0a7a0f6c02c9a4f286cbd1616ef3b3ce2cae7ecf2495d691d6154 | 37 | — |

</details>
