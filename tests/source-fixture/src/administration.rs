//! Authentic administration evidence with explicitly synthetic follow-up proposals.
use std::cell::Cell;

use candid::{Principal, encode_one};
use nexus_domain::administration::OperatorUpdate;
use nexus_ic_sources::{
    administration::{AddOrRemoveNodeProvider, NodeProvider, NodeProviders, ProviderChange},
    decode_candid,
    governance::{
        Action, ExecuteNnsFunction, ListRequest, ListResponse, Proposal, ProposalId, ProposalInfo,
    },
    registry::{
        Key,
        transport::{
            HighCapacityRegistryGetValueResponse, RegistryGetValueRequest,
            high_capacity_registry_get_value_response::Content,
        },
        wire::registry::{
            dc::v1::DataCenterRecord,
            node::v1::NodeRecord,
            subnet::v1::{SubnetListRecord, SubnetRecord},
        },
    },
};

use prost::Message;

const PROPOSAL: &[u8] = include_bytes!(
    "../../../crates/ic-sources/tests/fixtures/administration-145280/proposal.didbin"
);
const PROVIDERS: &[u8] = include_bytes!(
    "../../../crates/ic-sources/tests/fixtures/administration-145280/providers.didbin"
);
const HEAD: &[u8] = include_bytes!(
    "../../../crates/ic-sources/tests/fixtures/administration-145280/registry-head.pb"
);
const PIN: u64 = 67059;
const OPERATORS: [(&[u8], &[u8]); 2] = [
    (
        b"node_operator_record_yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae",
        include_bytes!(
            "../../../crates/ic-sources/tests/fixtures/administration-145280/operator-1.reply.pb"
        ),
    ),
    (
        b"node_operator_record_5atxd-q4jom-dtpxr-awd3p-e562x-hpavj-godtj-g6vmz-of2c6-ildhh-fae",
        include_bytes!(
            "../../../crates/ic-sources/tests/fixtures/administration-145280/operator-2.reply.pb"
        ),
    ),
];
const OPERATOR: &str = "yngfj-akg4s-nectt-whzgk-5zqbw-z3e5u-zuycn-zqygi-xz4vt-244v6-zae";
const PREDECESSOR: &str = "7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe";
const PROVIDER: &str = "hyv6d-zudsu-67zna-edlv2-xe4cf-aeuwi-6jbk3-56zdc-zuudi-5cy3t-7qe";

thread_local! {
    static MODE: Cell<u8> = const { Cell::new(0) };
    static PREPARED_DEADLINE: Cell<Option<u64>> = const { Cell::new(None) };
}

#[ic_cdk::update(hidden = true)]
fn set_administration_fixture(mode: u8) {
    MODE.set(mode);
    PREPARED_DEADLINE.set(None);
}

#[ic_cdk::update(hidden = true)]
fn prepare_administration_catalogue(deadline: u64) {
    MODE.set(1);
    PREPARED_DEADLINE.set(Some(deadline));
}

fn prepared_proposal(id: u64, deadline: u64) -> Option<ProposalInfo> {
    let mut row = match id {
        145280 => authentic(),
        145284 | 145285 => synthetic(id),
        _ => return None,
    };
    // The bytes are historical or synthetic; only the disposable voting
    // window is refreshed to exercise preparation before closure.
    row.status = 1;
    row.reward_status = Some(1);
    row.deadline_timestamp_seconds = Some(deadline);
    Some(row)
}

#[ic_cdk::query(manual_reply = true, hidden = true)]
fn list_node_providers() {
    assert!(MODE.get() != 0, "provider fixture is disabled");
    ic_cdk::api::msg_reply(PROVIDERS);
}

pub fn head() -> Option<&'static [u8]> {
    (MODE.get() != 0).then_some(HEAD)
}

pub fn value(request: &RegistryGetValueRequest) -> Option<Vec<u8>> {
    if MODE.get() == 0 || request.version != Some(PIN) {
        return None;
    }
    if let Some(bytes) = OPERATORS
        .into_iter()
        .find_map(|(key, bytes)| (request.key == key).then_some(bytes))
    {
        return Some(bytes.to_vec());
    }
    // Synthetic assignment edges exercise function 16, whose payload contains no node IDs.
    let node = super::node();
    let subnet = super::subnet();
    let key = std::str::from_utf8(&request.key).ok()?;
    let bytes = if key == Key::Node(node).registry_name() {
        NodeRecord {
            node_operator_id: Principal::from_text(OPERATOR).unwrap().as_slice().to_vec(),
            ..Default::default()
        }
        .encode_to_vec()
    } else if key == Key::DataCenter("fixture-dc".into()).registry_name() {
        DataCenterRecord {
            id: "fixture-dc".into(),
            ..Default::default()
        }
        .encode_to_vec()
    } else if key == Key::SubnetList.registry_name() {
        SubnetListRecord {
            subnets: vec![subnet.as_slice().to_vec()],
        }
        .encode_to_vec()
    } else if key == Key::Subnet(subnet).registry_name() {
        SubnetRecord {
            membership: vec![node.as_slice().to_vec()],
            ..Default::default()
        }
        .encode_to_vec()
    } else {
        return None;
    };
    Some(
        HighCapacityRegistryGetValueResponse {
            error: None,
            version: PIN,
            timestamp_nanoseconds: 0,
            content: Some(Content::Value(bytes)),
        }
        .encode_to_vec(),
    )
}

fn authentic() -> ProposalInfo {
    decode_candid::<Option<ProposalInfo>>(PROPOSAL)
        .unwrap()
        .unwrap()
}

fn synthetic(id: u64) -> ProposalInfo {
    let providers: NodeProviders = decode_candid(PROVIDERS).unwrap();
    let provider = match id {
        145281 => providers.node_providers[0].id.unwrap(),
        145286 => Principal::from_text(OPERATOR).unwrap(),
        _ => Principal::from_text(PROVIDER).unwrap(),
    };
    let operator = Principal::from_text(OPERATOR).unwrap();
    let mut info = authentic();
    info.id = Some(ProposalId { id });
    info.status = if id == 145281 { 3 } else { 1 };
    let update = OperatorUpdate {
        node_operator_id: Some(operator),
        node_provider_id: Some(provider),
        node_allowance: (id == 145284).then_some(17),
        dc_id: (id == 145284).then(|| "fixture-dc".into()),
        ..Default::default()
    };
    let action = match id {
        145281 | 145284 | 145286 => Action::ExecuteNnsFunction(ExecuteNnsFunction {
            nns_function: 16,
            payload: encode_one(update).unwrap(),
        }),
        145285 => Action::AddOrRemoveNodeProvider(AddOrRemoveNodeProvider {
            change: Some(ProviderChange::ToRemove(NodeProvider {
                id: Some(Principal::from_text(PREDECESSOR).unwrap()),
                reward_account: None,
            })),
        }),
        145282 => Action::Motion {
            motion_text: String::new(),
        },
        _ => Action::ExecuteNnsFunction(ExecuteNnsFunction {
            nns_function: 1,
            payload: encode_one(update).unwrap(),
        }),
    };
    info.proposal = Some(Proposal {
        title: Some("Synthetic operator change scenario".into()),
        summary: format!("Synthetic references to {operator}, {operator} and {provider}."),
        action: Some(action),
    });
    info
}

pub fn individual(id: u64) -> Option<Vec<u8>> {
    if let Some(deadline) = PREPARED_DEADLINE.get() {
        return prepared_proposal(id, deadline).map(|row| encode_one(Some(row)).unwrap());
    }
    if MODE.get() == 0 {
        return None;
    }
    match id {
        145280 if MODE.get() == 1 => Some(PROPOSAL.to_vec()),
        145280 => {
            let mut info = authentic();
            if MODE.get() == 2 {
                info.status = 4;
                info.executed_timestamp_seconds = info.proposal_timestamp_seconds + 1;
            }
            if MODE.get() == 3 {
                use nexus_ic_sources::administration::ProviderChange;
                if let Some(Action::AddOrRemoveNodeProvider(native)) =
                    info.proposal.as_mut().and_then(|p| p.action.as_mut())
                    && let Some(ProviderChange::ToAdd(record)) = &mut native.change
                {
                    record.reward_account = None;
                }
            }
            Some(encode_one(Some(info)).unwrap())
        }
        145281..=145286 => Some(encode_one(Some(synthetic(id))).unwrap()),
        _ => None,
    }
}

pub fn list(request: &ListRequest) -> Option<ListResponse> {
    if MODE.get() == 0 {
        return None;
    }
    let before = request.before_proposal.map_or(u64::MAX, |id| id.id);
    if let Some(deadline) = PREPARED_DEADLINE.get() {
        return Some(ListResponse {
            proposal_info: [145285, 145284, 145280]
                .into_iter()
                .filter(|&id| id < before)
                .take(request.limit as usize)
                .filter_map(|id| prepared_proposal(id, deadline))
                .collect(),
        });
    }
    Some(ListResponse {
        proposal_info: (145280..=145286)
            .rev()
            .filter(|id| *id < before)
            .take(request.limit as usize)
            .map(|id| {
                if id == 145280 {
                    authentic()
                } else {
                    synthetic(id)
                }
            })
            .collect(),
    })
}
