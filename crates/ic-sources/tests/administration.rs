use candid::Principal;
use nexus_ic_sources::{
    administration::{AdministrationAction, AdministrationIdentity, NodeProviders, instruction},
    decode_candid,
    governance::{Action, ExecuteNnsFunction, ProposalInfo},
};

const INITIAL: &[u8] = include_bytes!("fixtures/administration-145280/proposal.didbin");
const FINAL: &[u8] = include_bytes!("fixtures/administration-145280/proposal-final.didbin");
const PROVIDERS: &[u8] = include_bytes!("fixtures/administration-145280/providers.didbin");

fn authentic() -> ProposalInfo {
    decode_candid::<Option<ProposalInfo>>(INITIAL)
        .unwrap()
        .unwrap()
}

#[test]
fn authentic_extragone_binding_and_provider_presence() {
    let original = authentic();
    assert_eq!(original.id.unwrap().id, 145280);
    assert_eq!(
        (original.status, original.executed_timestamp_seconds),
        (1, 0)
    );
    let (
        identity,
        AdministrationAction::AddProvider {
            provider,
            reward_account,
        },
    ) = instruction(&original).unwrap().unwrap()
    else {
        panic!("the authentic instruction registers a provider");
    };
    assert!(matches!(
        identity,
        AdministrationIdentity::AddOrRemoveNodeProvider(_)
    ));
    assert_eq!(
        provider.to_text(),
        "hyv6d-zudsu-67zna-edlv2-xe4cf-aeuwi-6jbk3-56zdc-zuudi-5cy3t-7qe"
    );
    assert_eq!(reward_account.as_ref().unwrap().len(), 32);
    let providers = decode_candid::<NodeProviders>(PROVIDERS)
        .unwrap()
        .node_providers;
    assert!(providers.iter().all(|row| row.id != Some(provider)));
    let old =
        Principal::from_text("7ryes-jnj73-bsyu4-lo6h7-lbxk5-x4ien-lylws-5qwzl-hxd5f-xjh3w-mqe")
            .unwrap();
    assert_eq!(
        providers
            .into_iter()
            .find(|row| row.id == Some(old))
            .unwrap()
            .reward_account
            .unwrap()
            .hash,
        reward_account.unwrap()
    );
    let end = decode_candid::<Option<ProposalInfo>>(FINAL)
        .unwrap()
        .unwrap();
    assert_eq!(end.status, 1);
    assert_eq!(instruction(&end).unwrap().unwrap().0, identity);
}

#[test]
fn action_identity_tracks_instruction_instead_of_lifecycle_or_text() {
    let mut proposal = authentic();
    let initial = instruction(&proposal).unwrap().unwrap().0;
    proposal.status = 4;
    proposal.executed_timestamp_seconds = 123;
    proposal.proposal.as_mut().unwrap().summary = "Edited observation".into();
    assert_eq!(instruction(&proposal).unwrap().unwrap().0, initial);
    let Some(Action::AddOrRemoveNodeProvider(native)) =
        proposal.proposal.as_mut().unwrap().action.as_mut()
    else {
        panic!()
    };
    let Some(nexus_ic_sources::administration::ProviderChange::ToAdd(provider)) =
        &mut native.change
    else {
        panic!()
    };
    provider.reward_account.as_mut().unwrap().hash.remove(0);
    assert_ne!(instruction(&proposal).unwrap().unwrap().0, initial);
    proposal.proposal.as_mut().unwrap().action =
        Some(Action::ExecuteNnsFunction(ExecuteNnsFunction {
            nns_function: 1,
            payload: vec![],
        }));
    assert!(instruction(&proposal).unwrap().is_none());
}
