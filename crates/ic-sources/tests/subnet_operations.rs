use candid::{CandidType, Principal, encode_one, idl_hash};
use nexus_ic_sources::{
    decode_candid,
    governance::{ExecuteNnsFunction, ProposalInfo},
    registry::{ValueContent, decode_value_for_name},
    subnet_operations::{self, SubnetOperation},
};

const PIN: u64 = 67_096;
const SHARDS: &[(&str, &[u8])] = &[
    (
        "canister_ranges_00000000000000000101",
        include_bytes!(
            "fixtures/subnet-operations-67096/canister_ranges_00000000000000000101.reply"
        ),
    ),
    (
        "canister_ranges_0000000000301c340101",
        include_bytes!(
            "fixtures/subnet-operations-67096/canister_ranges_0000000000301c340101.reply"
        ),
    ),
    (
        "canister_ranges_000000000030399c0101",
        include_bytes!(
            "fixtures/subnet-operations-67096/canister_ranges_000000000030399c0101.reply"
        ),
    ),
    (
        "canister_ranges_0000000008d000000101",
        include_bytes!(
            "fixtures/subnet-operations-67096/canister_ranges_0000000008d000000101.reply"
        ),
    ),
    (
        "canister_ranges_000000000d5000000101",
        include_bytes!(
            "fixtures/subnet-operations-67096/canister_ranges_000000000d5000000101.reply"
        ),
    ),
];

fn value(key: &str, reply: &[u8]) -> Vec<u8> {
    let row = decode_value_for_name(reply, key, PIN).unwrap().unwrap();
    let ValueContent::Inline(value) = row.content else {
        panic!("expected inline evidence")
    };
    value
}

#[test]
fn observed_config_distinguishes_cooling_down_and_halt_at_cup_height() {
    assert_eq!(idl_hash("cooling_down"), 600_129_512);
    for (payload, cooling, halt) in [
        (
            include_bytes!("fixtures/subnet-operations-67096/initial-proposal-145483.payload")
                .as_slice(),
            Some(true),
            None,
        ),
        (
            include_bytes!("fixtures/subnet-operations-67096/initial-proposal-145484.payload")
                .as_slice(),
            None,
            Some(true),
        ),
        (
            include_bytes!("fixtures/subnet-operations-67096/initial-proposal-145485.payload")
                .as_slice(),
            None,
            Some(true),
        ),
    ] {
        let action = ExecuteNnsFunction {
            nns_function: 7,
            payload: payload.to_vec(),
        };
        let Some(SubnetOperation::Configure(config)) =
            subnet_operations::subnet_operation(&action).unwrap()
        else {
            panic!("expected configuration")
        };
        assert_eq!(
            (
                config.cooling_down,
                config.halt_at_cup_height,
                config.is_halted
            ),
            (cooling, halt, None)
        );
        assert!(
            config.unreviewed_fields.is_empty(),
            "{:?}",
            config.unreviewed_fields
        );
    }
}

#[test]
fn supplied_additional_fields_remain_visible_and_wrong_flag_type_is_rejected() {
    #[derive(CandidType)]
    struct Config {
        subnet_id: Principal,
        cooling_down: Option<bool>,
        max_number_of_canisters: Option<u64>,
    }
    let fields = Config {
        subnet_id: Principal::from_slice(&[1, 2]),
        cooling_down: Some(false),
        max_number_of_canisters: Some(32),
    };
    let action = ExecuteNnsFunction {
        nns_function: 7,
        payload: encode_one(fields).unwrap(),
    };
    let Some(SubnetOperation::Configure(config)) =
        subnet_operations::subnet_operation(&action).unwrap()
    else {
        panic!("expected configuration")
    };
    assert_eq!(config.cooling_down, Some(false));
    assert_eq!(config.unreviewed_fields[0].0, "max_number_of_canisters");
    #[derive(CandidType)]
    struct WrongFlag {
        subnet_id: Principal,
        cooling_down: bool,
    }
    let invalid = ExecuteNnsFunction {
        nns_function: 7,
        payload: encode_one(WrongFlag {
            subnet_id: Principal::from_slice(&[1, 2]),
            cooling_down: true,
        })
        .unwrap(),
    };
    assert!(subnet_operations::subnet_operation(&invalid).is_err());
}

#[test]
fn recorded_shards_establish_eleven_source_ranges_and_ten_migration_overlaps() {
    let initial = include_bytes!("fixtures/subnet-operations-67096/initial-proposal-145487.reply");
    let final_reply =
        include_bytes!("fixtures/subnet-operations-67096/final-proposal-145487.reply");
    assert_eq!(initial, final_reply);
    let initial: ProposalInfo = decode_candid::<Option<_>>(initial).unwrap().unwrap();
    assert_eq!(initial.status, 1);
    let Some(SubnetOperation::Merge(merge)) =
        subnet_operations::subnet_operation(initial.executable().unwrap()).unwrap()
    else {
        panic!("expected merge")
    };
    let keys = subnet_operations::routing_keys(
        include_bytes!("fixtures/subnet-operations-67096/registry-changes-after-67046.reply"),
        67046,
        PIN,
    )
    .unwrap();
    assert_eq!(keys, SHARDS.iter().map(|(key, _)| *key).collect::<Vec<_>>());
    let shards = SHARDS
        .iter()
        .map(|(key, reply)| (*key, value(key, reply)))
        .collect::<Vec<_>>();
    let table = subnet_operations::routed_ranges(
        &shards
            .iter()
            .map(|(key, bytes)| (*key, bytes.as_slice()))
            .collect::<Vec<_>>(),
    )
    .unwrap();
    let source = table
        .iter()
        .filter(|row| row.subnet == merge.source_subnet)
        .collect::<Vec<_>>();
    assert_eq!(source.len(), 11);
    let active = subnet_operations::migrations(&value(
        "canister_migrations",
        include_bytes!("fixtures/subnet-operations-67096/canister_migrations.reply"),
    ))
    .unwrap();
    let intersecting = active
        .iter()
        .filter(|row| {
            source
                .iter()
                .any(|route| subnet_operations::ranges_overlap(route.range, row.range))
        })
        .collect::<Vec<_>>();
    assert_eq!(intersecting.len(), 10);
    assert!(
        intersecting
            .iter()
            .all(|entry| entry.trace == [merge.destination_subnet, merge.source_subnet])
    );
}
