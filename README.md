# IC Widgets

IC Widgets reviews NNS Subnet Membership, API Boundary membership and Firewall changes. Its specialist widgets read IC sources, verify evidence and prepare review outputs. The independent Map displays a resolved scene. Performance reads the given finite scope. [Network Nexus](https://github.com/aodl/Network_Nexus) owns the workspace, widget layout and connections.

| Goal | Start here |
| --- | --- |
| Review a proposal, retain evidence or prepare an export | [Review guide](docs/REVIEW_GUIDE.md) |
| See production, accepted candidates and deferred work | [Implementation status](docs/IMPLEMENTATION_STATUS.md) |
| Understand evidence, IC source interfaces and component ownership | [Architecture](docs/ARCHITECTURE.md) and [source manifest](docs/SOURCES.md) |
| Work with a historical case or reproduce in a disposable environment | [Review fixtures](docs/review-fixtures/README.md) and [local web build](web/README.md) |
| Verify packages and plan a qualified release | [Operations](docs/OPERATIONS.md) |
| Follow Governance leads, review drafts and release progress | [Current development queue](https://github.com/aodl/IC_Widgets/blob/codex/governance-development-monitor/docs/GOVERNANCE_DEVELOPMENT.md#current-queue) and [Proposal review archive](https://github.com/aodl/IC_Widgets/blob/codex/governance-development-monitor/docs/proposal-reviews/README.md) |

Use the pinned Rust, Wasm and Protobuf toolchain. `cargo test --locked --workspace` runs the Rust tests. `npm --prefix web test` runs the frontend tests. `./scripts/test-m0.sh` runs the local integration suite with its PocketIC and Candid tooling. Existing crate names, deployment aliases and original release material support reproducibility.
