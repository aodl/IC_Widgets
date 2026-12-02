# IC Widgets architecture

The application has a Rust reviewer and a Rust frontend canister built with DFX. The backend reads NNS Governance, Registry and the management canister using typed, replicated inter-canister calls. Production serves certified assets directly through the IC HTTP gateway. The IC protocol carries calls to the reviewer. The application requires no Azure VM, Cloudflare tunnel, custom proxy, external application API or continuously running off-chain process. Build on any environment with the pinned toolchain and use disposable loopback replicas for development and acceptance.

| Path | Responsibility |
|---|---|
| `crates/domain` | Source-independent identities, hashes and membership action contracts |
| `crates/ic-sources` | Governance Candid, Registry protobuf and chunk Candid, management bindings |
| `crates/review-engine` | Deterministic membership simulation, validated review evidence, topology, scopes and blockmaking contracts |
| `canisters/reviewer` | On-demand evidence resolution and analysis, on-demand blockmaking, and legacy evidence APIs |
| `tests/source-fixture` | Synthetic canister for controlled wire cases |
| `canisters/frontend` | Immutable embedded assets and HTTP certification |
| `web` | IC Node Map, proposal review and subnet overview producers, and the Node Performance consumer |

## Self-contained deployed application

This requirement applies to the complete application and every widget. IC Widgets serves its own runtime assets and calls IC sources through its reviewer. Network Nexus may host the independently certified widgets. The application uses system fonts, browser cryptography, `Intl.DisplayNames`, Canvas, clipboard, Blob and local file downloads. Maps and flags are bundled into JavaScript. The production HTML, JavaScript and CSS are embedded in the frontend Wasm, so the installed module hash identifies the complete build. Generated review Markdown and PNG are created locally and share a relative reference inside the ZIP. Licensed third-party assets may be prepared during development when their version, source, licence and transformation are recorded and the shipped inputs are committed. Ordinary builds use prepared dependencies and committed inputs. [Bundled cartography and flags](../web/src/data/README.md)

The frontend loads its own HTML, CSS and JavaScript. The pinned `@icp-sdk/core` and its transitive code are bundled. The active agent uses browser fetch, an explicit `https://icp-api.io` gateway and the pinned mainnet trust root for production. Signed update submissions and certified result polling through that gateway are IC protocol transport to the configured reviewer principal. The gateway supplies no separate application data or functionality. Both Membership and Performance use this client. The reviewer obtains evidence through replicated calls to Governance, Registry and the management canister. The disposable local replay uses loopback and a local replica trust root. The temporary scoped HTTPS acceptance preview uses that same local trust root. [Frontend network regression](../web/README.md#production-network-regression)

The runtime audit excludes external scripts, stylesheets, remote fonts, flag CDNs, map tiles, reverse geocoders, country APIs, analytics, telemetry and external image hosting. The production regression denies other requests with browser interception and DNS disabled. It loads the exact embedded assets from the IC HTTP gateway, independently verifies their v2 certification and restricts requests to that frontend and its reviewer protocol routes. The embedded local profile uses the replica trust root via the local IC status endpoint. Production builds use the pinned mainnet trust root. Embedded builds reject development replay manifests. The permanent test-case catalogue uses separately certified, checked-in Candid captures and an isolated browser client. [Catalogue design and verification](test-cases/README.md) Cartographic render keys and browser country names never change recorded grouping identities, counts or calculations.

Official Dashboard entity links are optional navigation. Widgets never retrieve or preload Dashboard content. Each link uses an already recorded identity, and absent or unsupported routes leave that identity available locally.

## Embedded frontend releases

Install and upgrade build the HTTP v2 certification tree from the immutable assets. Only the `http_request` query is public. HTML uses no-store and content-hashed JavaScript and CSS use immutable caching. The deployable artifact is the deterministic gzip package. Compare its SHA-256 with the module hash when those exact compressed bytes are installed. [Build and migration evidence](EMBEDDED_FRONTEND.md)

## View inputs and resolved evidence

The proposal view declares one or two proposal IDs. The overview view declares one subnet principal. Each producer resolves its input into a finite membership and linked evidence. The proposal path uses the existing caller-bound review and publishes a selection only after the replicated computation and final Governance check. The existing-subnet path uses one replicated request to pin the Registry head and read one subnet record, its member records and unique dependent operators and data centers. It reports missing or rejected metadata while preserving the exact finite roster.

The same IC Node Map consumes a scope key, resolved member display evidence and country groups in both views. It can inspect any member without a source call. Existing membership uses neutral country fills and counts the exact observed roster or a labeled lower bound when country evidence is missing. Before/proposed shading still uses the accepted replicated distributions. Neither the map nor Performance interprets NNS proposal payloads.

The versioned node-selection value supplies the selected subnet, Registry version, finite node filters, revision, source receipts, observation clocks and coverage. Proposal provenance carries the selected order/step and exact accepted input digest. Performance uses node IDs as a filter for an independent management-canister read. Empty or superseded finite inputs never become an unfiltered read. Live snapshots and caller-bound context handles are transient. Accepted comparisons can be retained in the specialist review library.

Network Nexus is the separate host product. A reusable view template can declare anchors, typed ports, bindings, layout and opaque presentation settings. Domain producers supply evidence and the host routes the typed values by declared profile. The host has no proposal, subnet or Registry logic. Save the composition and intentional inputs only. Embed/origin and persistence boundaries are evaluated separately from this IC Widgets extraction.

## Review contract

A preview takes one or two NNS proposal IDs. One replicated update fetches the full Governance responses, pins the Registry head and reads the subnet roster and the target memberships at that version. An untargeted removal requires every listed subnet membership so the preview can identify all affected subnets. Ordered scenarios share the resolved inputs. A final Governance read checks for lifecycle or payload changes before analysis. Executed proposals can show their observed status without reconstructing their historical baseline.

The result reports the number of checked memberships and the total listed subnet count. The preview resolves node registration, hardware eligibility and API-boundary records for the proposal candidates. Assignments outside checked subnets and full proposal validity remain unverified. Missing or conflicting required membership evidence stops the affected simulation. The Membership widget renders the requested changes, observations, scenarios and hypothetical before/after memberships. The preview passes an explicitly incomplete Registry baseline to `ReviewInput::build_membership`, whose evidence requirements are scoped to the proposed actions. The full `ReviewInput::build` contract rejects incomplete baselines and retains the topology and concentration calculations used by archived reviews. Proposal lifecycle, Registry version and metrics sample time retain their own clocks.

Function 31 uses removal precedence for overlapping additions and removals after applying the upstream preconditions. Function 2 models addition to an explicit subnet. Function 13 can affect several subnets and carries no target subnet. Function 18 deletes node records and has its own semantics. Separate proposals produce both independent reviews and both execution orders with intermediate states, where applicable.

A linked Node Performance widget can adopt the selected Membership scenario's subnet and resolved node IDs as filters. It also accepts a subnet independently. It fetches management canister samples only when requested, preserves their timestamps, and displays sparse omissions explicitly. Metrics availability has no effect on the membership result.

The clear review starts with a contextual preview. The browser reuses pinned records across the requested orders and steps, acquires the pinned NNS role, and submits each supported state for replicated factual calculation. The reviewer binds observed metadata to the caller and preview in one transient context. A final bounded Governance recheck occurs after the comparisons. Scope and evidence coverage remain visible alongside the completed work status. [Clear review](clear-review/README.md) · [Source manifest](clear-review/SOURCES.md)

## Evidence and request limits

Both widgets are public and share one active on-demand request slot. A request dispatches up to eight calls per batch and checks the liquid balance against the batch reservation and safety margin. It admits at most 384 calls, stops processing at 4 MiB of aggregate source replies and has a 120-second deadline. Already dispatched replies can arrive at the byte limit. The review is bounded to 128 proposal candidates and 1 MiB of encoded result data. Request-local source receipts identify the source, method, argument hash, observation time and reply hash. Source bytes and analysis results are transient.

The reviewer allows up to 32 concurrent review contexts. Each page generates its own key in memory and can replace only its own context. Contexts expire after 30 minutes or on upgrade. A shared ingress budget admits bursts of up to 96 updates and refills by one update per 30 seconds. Per-request source limits and cycle protections apply to every physical read. Administrative updates still require a controller.

The standard IC agent verifies update-call certificates. A capture-first workflow retains a bounded set of verified pre-execution baselines for original-pin enrichment. The specialist workspace stores complete review cases, drafts, packages and publication records in IndexedDB. Portable case integrity checks verify internal evidence relationships. Original source authenticity is a separate property. See the [capture-first release gate](composed-view/durable-review-cases-completion/README.md).

Network Nexus already composes the independently hosted Jupiter Memo Tracker alongside the specialist review views. The host retains deliberate configuration and bindings. Current lifecycle observations and associated enrichment stay distinct from the original case. A revised report preserves the earlier package as a separate immutable artifact. Global proposal archiving remains deferred.

The earlier diagnostic, collector and archive APIs remain available for compatibility and inspection of historical evidence. The new request path does not call them. See [legacy evidence contracts](EVIDENCE.md) and [operations history](OPERATIONS.md) for their stable layout. See [implementation status](IMPLEMENTATION_STATUS.md) for the current production records and accepted candidates.
