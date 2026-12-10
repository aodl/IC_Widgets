# Proposal review · [#145276](https://dashboard.internetcomputer.org/proposal/145276)

**VOTE**: Pending

**TLDR**: I recommend rejection until the required preparation order and synchronisation between stages can be verified.

Split [pae4o-o6dxf-xki7q-ezclx-znyd6-fnk6w-vkv5z-5lfwh-xym2i-otrrw-fqe](https://dashboard.internetcomputer.org/network/subnets/pae4o-o6dxf-xki7q-ezclx-znyd6-fnk6w-vkv5z-5lfwh-xym2i-otrrw-fqe) · Registry 66969.

Governance observations 2026-12-07 07:19:36.064 UTC and 2026-12-07 07:20:44.654 UTC.

Observed parent · 13 nodes · membership requirements for this split were not met.

The comparison uses the projected 26-node parent after [#145273](https://dashboard.internetcomputer.org/proposal/145273) → [#145274](https://dashboard.internetcomputer.org/proposal/145274) → [#145275](https://dashboard.internetcomputer.org/proposal/145275) (13 → 16 → 20 → 26).

The two results have 13 and 13 nodes. Together they account for each member of the same 26-node parent exactly once.

Registered membership does not establish that additions have synchronised between stages.

The recorded source is a verified application subnet. Its replica version is eb8309488f14e1415ff6567bd706d514a5167b94, with 0 configured chain-key signing keys.

Under the inspected split implementation, the new subnet inherits the replica version, subnet type and applicable execution settings. It starts with fresh cryptographic state and cleared chain-key configuration.

The comparison verifies the membership partition on the stated basis. Execution readiness requires the other prerequisites to be satisfied.

<details>
<summary>Observed parent findings</summary>

- At least one proposed destination node is absent from this parent roster.
- The destination list does not divide this parent into two equal memberships.

</details>

The pinned migration record contained no active migrations.

Split execution requires the feature to be enabled. The retained evidence does not establish whether it is enabled.

The split requires the proposed ranges to belong to the source and leave it with at least one range. The routing records retained here could not establish both conditions.

The proposal specifies 10 destination canister ranges. Range size does not measure installed canisters or workload.

<details>
<summary>Proposed destination ranges</summary>

- `eksib-hyaaa-aaaab-qaaea-cai` to `je4qa-5yaaa-aaaab-qb3oq-cai`
- `lbuh6-fqaaa-aaaab-qctrq-cai` to `nhifd-4iaaa-aaaab-qcu2q-cai`
- `cunhi-taaaa-aaaab-qdq2a-cai` to `cz3k6-zaaaa-aaaab-qedhq-cai`
- `utklq-liaaa-aaaab-qelmq-cai` to `kgzi7-maaaa-aaaab-qe2lq-cai`
- `o6p5i-6iaaa-aaaab-qe2sa-cai` to `muxty-cyaaa-aaaab-qftxa-cai`
- `wntag-iyaaa-aaaab-qgzrq-cai` to `dvrou-paaaa-aaaab-qg56q-cai`
- `vfgpk-xyaaa-aaaab-qhegq-cai` to `qcyjk-giaaa-aaaab-qhe3q-cai`
- `kwosp-gaaaa-aaaab-qhgoa-cai` to `kwosp-gaaaa-aaaab-qhgoa-cai`
- `hxb3t-xyaaa-aaaab-qhmua-cai` to `hqa5h-2aaaa-aaaab-qhmuq-cai`
- `wuczu-2qaaa-aaaab-qhp7q-cai` to `w2wa6-haaaa-aaaab-qhq3a-cai`

</details>

The descriptive one-third and consensus coefficients coincide for these rosters. The coefficient is the smallest number of registered groups that reach the node threshold, shown alongside the maximum for that roster.

## Remaining subnet · [pae4o-o6dxf-xki7q-ezclx-znyd6-fnk6w-vkv5z-5lfwh-xym2i-otrrw-fqe](https://dashboard.internetcomputer.org/network/subnets/pae4o-o6dxf-xki7q-ezclx-znyd6-fnk6w-vkv5z-5lfwh-xym2i-otrrw-fqe)

Nodes: <del>26</del> → <ins>13</ins>.

![Remaining subnet, projected basis](proposal-145276-remaining-registry-66969-projected.png)

| Registered group | Distinct groups | Largest group | Unknown nodes | Coefficient / maximum |
| --- | --- | --- | --- | --- |
| Continent | <del>5</del> → <ins>5</ins> | <del>9</del> → <ins>4</ins> | <del>0</del> → <ins>0</ins> | <del>1 / 9</del> → <ins>2 / 5</ins> |
| Country | <del>15</del> → <ins>12</ins> | <del>3</del> → <ins>2</ins> | <del>0</del> → <ins>0</ins> | <del>4 / 9</del> → <ins>4 / 5</ins> |
| Data center | <del>21</del> → <ins>13</ins> | <del>2</del> → <ins>1</ins> | <del>0</del> → <ins>0</ins> | <del>5 / 9</del> → <ins>5 / 5</ins> |
| Data center owner | <del>20</del> → <ins>13</ins> | <del>2</del> → <ins>1</ins> | <del>0</del> → <ins>0</ins> | <del>5 / 9</del> → <ins>5 / 5</ins> |
| Provider | <del>20</del> → <ins>13</ins> | <del>2</del> → <ins>1</ins> | <del>0</del> → <ins>0</ins> | <del>5 / 9</del> → <ins>5 / 5</ins> |
| Operator | <del>21</del> → <ins>13</ins> | <del>2</del> → <ins>1</ins> | <del>0</del> → <ins>0</ins> | <del>5 / 9</del> → <ins>5 / 5</ins> |

Registered coordinates cover <del>26/26</del> → <ins>13/13</ins> nodes. Mean pairwise distance <del>8016 km</del> → <ins>8822 km</ins>, with minimum <del>0 km</del> → <ins>475 km</ins> and maximum <del>17077 km</del> → <ins>17077 km</ins>.

<details>
<summary>Remaining subnet roster (13 nodes)</summary>

| Node | Data center |
| --- | --- |
| [fqxyo-ua4oa-73v6o-gwpwj-pd4vt-eb276-bjjab-4vfhi-7izzl-yhqod-2qe](https://dashboard.internetcomputer.org/network/nodes/fqxyo-ua4oa-73v6o-gwpwj-pd4vt-eb276-bjjab-4vfhi-7izzl-yhqod-2qe) | ge2 |
| [qfzgd-yz3fi-2fzre-km42i-ssgnl-fub7k-o5mbk-gsypk-eoh34-dhjvp-xqe](https://dashboard.internetcomputer.org/network/nodes/qfzgd-yz3fi-2fzre-km42i-ssgnl-fub7k-o5mbk-gsypk-eoh34-dhjvp-xqe) | se1 |
| [bg6ol-uul6n-2bl4u-ayztf-drnzz-4eczv-lff6m-34scy-adxb4-ewhhi-eqe](https://dashboard.internetcomputer.org/network/nodes/bg6ol-uul6n-2bl4u-ayztf-drnzz-4eczv-lff6m-34scy-adxb4-ewhhi-eqe) | im2 |
| [klluj-vrtrp-k27jr-cb2fm-oyw2o-hrksz-lbojt-xv3ts-off62-cdcbz-iae](https://dashboard.internetcomputer.org/network/nodes/klluj-vrtrp-k27jr-cb2fm-oyw2o-hrksz-lbojt-xv3ts-off62-cdcbz-iae) | sg1 |
| [3pjo5-pzanu-lcywl-mybke-dymuw-qfx63-i5tss-4lotj-nfx4j-dniyi-7qe](https://dashboard.internetcomputer.org/network/nodes/3pjo5-pzanu-lcywl-mybke-dymuw-qfx63-i5tss-4lotj-nfx4j-dniyi-7qe) | pl2 |
| [q6bkk-dqhlg-orvwk-4lfjk-3fbpu-y3s4e-v4ivs-5ys2a-v6ok7-yqolr-iqe](https://dashboard.internetcomputer.org/network/nodes/q6bkk-dqhlg-orvwk-4lfjk-3fbpu-y3s4e-v4ivs-5ys2a-v6ok7-yqolr-iqe) | fr2 |
| [ieaic-obdck-f2vgl-nouey-jjh4k-oy7tm-3g6yo-l6uuc-y2oot-nytkj-hae](https://dashboard.internetcomputer.org/network/nodes/ieaic-obdck-f2vgl-nouey-jjh4k-oy7tm-3g6yo-l6uuc-y2oot-nytkj-hae) | to2 |
| [xs5iy-nxwwp-pf2br-3544d-el6uf-xu2kf-qxqzm-sizvd-vgwfm-iqifv-jae](https://dashboard.internetcomputer.org/network/nodes/xs5iy-nxwwp-pf2br-3544d-el6uf-xu2kf-qxqzm-sizvd-vgwfm-iqifv-jae) | mn2 |
| [trupz-4o3zm-6itr3-6fjf3-ipbci-r2scy-pvycg-xlh4x-vtokf-avpr6-oqe](https://dashboard.internetcomputer.org/network/nodes/trupz-4o3zm-6itr3-6fjf3-ipbci-r2scy-pvycg-xlh4x-vtokf-avpr6-oqe) | jb1 |
| [kax7o-5oyag-q7xbn-lpm4d-wkngc-dhbig-ca4sz-kdzkk-kgkln-khtsk-dqe](https://dashboard.internetcomputer.org/network/nodes/kax7o-5oyag-q7xbn-lpm4d-wkngc-dhbig-ca4sz-kdzkk-kgkln-khtsk-dqe) | sl1 |
| [hcjwo-3h7be-ds4ff-dasid-xbp6i-4uxxq-s4dmi-kwf5g-yzvyy-wakil-hqe](https://dashboard.internetcomputer.org/network/nodes/hcjwo-3h7be-ds4ff-dasid-xbp6i-4uxxq-s4dmi-kwf5g-yzvyy-wakil-hqe) | hk1 |
| [y6xdi-6nbil-4w6ju-4vqux-wdl5m-uofuq-2hbv4-dels3-knu42-xievh-hae](https://dashboard.internetcomputer.org/network/nodes/y6xdi-6nbil-4w6ju-4vqux-wdl5m-uofuq-2hbv4-dels3-knu42-xievh-hae) | lj2 |
| [td5qx-fiwi4-mssne-56n7d-2fx6t-ccol7-t2ubd-3djlf-owwus-jgnoe-nqe](https://dashboard.internetcomputer.org/network/nodes/td5qx-fiwi4-mssne-56n7d-2fx6t-ccol7-t2ubd-3djlf-owwus-jgnoe-nqe) | or1 |

</details>

## New subnet · ID assigned on execution

Nodes: <del>26</del> → <ins>13</ins>.

![New subnet, projected basis](proposal-145276-destination-registry-66969-projected.png)

| Registered group | Distinct groups | Largest group | Unknown nodes | Coefficient / maximum |
| --- | --- | --- | --- | --- |
| Continent | <del>5</del> → <ins>4</ins> | <del>9</del> → <ins>5</ins> | <del>0</del> → <ins>0</ins> | <del>1 / 9</del> → <ins>1 / 5</ins> |
| Country | <del>15</del> → <ins>13</ins> | <del>3</del> → <ins>1</ins> | <del>0</del> → <ins>0</ins> | <del>4 / 9</del> → <ins>5 / 5</ins> |
| Data center | <del>21</del> → <ins>13</ins> | <del>2</del> → <ins>1</ins> | <del>0</del> → <ins>0</ins> | <del>5 / 9</del> → <ins>5 / 5</ins> |
| Data center owner | <del>20</del> → <ins>13</ins> | <del>2</del> → <ins>1</ins> | <del>0</del> → <ins>0</ins> | <del>5 / 9</del> → <ins>5 / 5</ins> |
| Provider | <del>20</del> → <ins>13</ins> | <del>2</del> → <ins>1</ins> | <del>0</del> → <ins>0</ins> | <del>5 / 9</del> → <ins>5 / 5</ins> |
| Operator | <del>21</del> → <ins>13</ins> | <del>2</del> → <ins>1</ins> | <del>0</del> → <ins>0</ins> | <del>5 / 9</del> → <ins>5 / 5</ins> |

Registered coordinates cover <del>26/26</del> → <ins>13/13</ins> nodes. Mean pairwise distance <del>8016 km</del> → <ins>7722 km</ins>, with minimum <del>0 km</del> → <ins>533 km</ins> and maximum <del>17077 km</del> → <ins>17077 km</ins>.

<details>
<summary>New subnet roster (13 nodes)</summary>

| Node | Data center |
| --- | --- |
| [x766n-gnzao-y5q7i-4truy-tzh26-lt3a7-nobwi-4zjjy-a73af-utbwa-wqe](https://dashboard.internetcomputer.org/network/nodes/x766n-gnzao-y5q7i-4truy-tzh26-lt3a7-nobwi-4zjjy-a73af-utbwa-wqe) | se1 |
| [u3mog-24sa6-xaxdz-wsoeu-4snjf-weiig-robvj-q5wcp-g6qdr-d4qio-eqe](https://dashboard.internetcomputer.org/network/nodes/u3mog-24sa6-xaxdz-wsoeu-4snjf-weiig-robvj-q5wcp-g6qdr-d4qio-eqe) | ge2 |
| [chcww-h4keq-lv3sn-kly6y-g3msn-tfy4p-kvlnm-fjurq-5mrw3-i73x5-sqe](https://dashboard.internetcomputer.org/network/nodes/chcww-h4keq-lv3sn-kly6y-g3msn-tfy4p-kvlnm-fjurq-5mrw3-i73x5-sqe) | to2 |
| [fxdqu-epq5z-kmnok-ch46f-jxujv-of7ws-3ec4b-gszap-gtklj-sxfiv-wae](https://dashboard.internetcomputer.org/network/nodes/fxdqu-epq5z-kmnok-ch46f-jxujv-of7ws-3ec4b-gszap-gtklj-sxfiv-wae) | br1 |
| [t7buf-aofjg-auefd-h6pqw-usvot-6cynt-ck65w-eppso-wfhha-xlrfz-pae](https://dashboard.internetcomputer.org/network/nodes/t7buf-aofjg-auefd-h6pqw-usvot-6cynt-ck65w-eppso-wfhha-xlrfz-pae) | vl2 |
| [yzemk-6b2rp-oacic-mfwgt-ktwl7-u2wx3-ue4ma-wafwx-lp4oc-q3dgv-uqe](https://dashboard.internetcomputer.org/network/nodes/yzemk-6b2rp-oacic-mfwgt-ktwl7-u2wx3-ue4ma-wafwx-lp4oc-q3dgv-uqe) | hk4 |
| [lyoi5-7tcda-dcurx-alvkd-o6hpb-yrx6d-penu2-mlzpo-evntg-zwiji-nae](https://dashboard.internetcomputer.org/network/nodes/lyoi5-7tcda-dcurx-alvkd-o6hpb-yrx6d-penu2-mlzpo-evntg-zwiji-nae) | kr1 |
| [23jbm-6z6mi-ki2ut-fkz5x-yy4uy-6llls-yyodh-xv537-2qonk-2iod3-jae](https://dashboard.internetcomputer.org/network/nodes/23jbm-6z6mi-ki2ut-fkz5x-yy4uy-6llls-yyodh-xv537-2qonk-2iod3-jae) | mn2 |
| [6bp3h-ds5qd-6o7ae-6nmnu-brwpj-2c5iw-yjfnk-4drxh-vxa2o-qcchx-6qe](https://dashboard.internetcomputer.org/network/nodes/6bp3h-ds5qd-6o7ae-6nmnu-brwpj-2c5iw-yjfnk-4drxh-vxa2o-qcchx-6qe) | nd1 |
| [dv3v2-2mdnd-4ftxk-pahkk-ljuoj-jxafe-6acsz-c4xds-plvg7-635u6-uqe](https://dashboard.internetcomputer.org/network/nodes/dv3v2-2mdnd-4ftxk-pahkk-ljuoj-jxafe-6acsz-c4xds-plvg7-635u6-uqe) | im2 |
| [5zldm-3rijx-6pp6q-twp65-b34xz-6iitk-kqzov-flbdh-ekkx3-3an4a-eqe](https://dashboard.internetcomputer.org/network/nodes/5zldm-3rijx-6pp6q-twp65-b34xz-6iitk-kqzov-flbdh-ekkx3-3an4a-eqe) | sg3 |
| [7n3h7-npgiy-wqi2a-3mlzv-rq6os-ifjbp-tqqox-qhqjf-cgxci-zpzxj-qqe](https://dashboard.internetcomputer.org/network/nodes/7n3h7-npgiy-wqi2a-3mlzv-rq6os-ifjbp-tqqox-qhqjf-cgxci-zpzxj-qqe) | ty3 |
| [rvizw-rkeqq-2z72o-ppdql-zs3s2-nu3nb-agb2s-tmeld-phy5m-prebd-kae](https://dashboard.internetcomputer.org/network/nodes/rvizw-rkeqq-2z72o-ppdql-zs3s2-nu3nb-agb2s-tmeld-phy5m-prebd-kae) | mb1 |

</details>
