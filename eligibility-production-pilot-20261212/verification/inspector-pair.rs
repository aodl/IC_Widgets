use candid::{Principal, encode_args};
use pocket_ic::PocketIcBuilder;
use nexus_domain::sha256;
use std::{path::PathBuf, process::Command, time::SystemTime};

#[test]
fn inspector_exact_frozen_upgrade_and_reverse_rollback() {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let evidence = root.join("../IC_Widgets_Pilot_Production_Evidence/prepared-eligible-admission-20261212");
    let package = |folder: &str, expected: &str| {
        let bytes = std::fs::read(evidence.join(folder).join("inspector.wasm.gz")).unwrap();
        assert_eq!(sha256(&bytes).iter().map(|byte| format!("{byte:02x}")).collect::<String>(), expected);
        bytes
    };
    let predecessor = package("predecessor", "7a249a9422299e1359290ec60493f6439e9493bda477bde81e1a8536da756436");
    let candidate = package("candidate", "39748e61cc59a9ee2e0560fbba5d61aee7f2231765ae5cd5e5cfcc7f2f539f24");
    let mut pic = PocketIcBuilder::new().with_application_subnet().with_initial_time(SystemTime::now().into()).build();
    let controller = Principal::self_authenticating(b"pilot-third-disposable");
    let inspector = pic.create_canister_with_settings(Some(controller), None);
    pic.add_cycles(inspector, 4_000_000_000_000);
    pic.install_canister(inspector, predecessor.clone(), encode_args(()).unwrap(), Some(controller));
    let settings = pic.canister_status(inspector, Some(controller)).unwrap().settings;
    for (phase, bytes) in [("predecessor", &predecessor), ("candidate", &candidate), ("rollback", &predecessor)] {
        if phase != "predecessor" {
            pic.advance_time(std::time::Duration::from_secs(15));
            for _ in 0..8 { pic.tick(); }
            pic.upgrade_canister(inspector, bytes.clone(), encode_args(()).unwrap(), Some(controller)).unwrap();
        }
        let s = pic.canister_status(inspector, Some(controller)).unwrap();
        assert_eq!(s.module_hash, Some(sha256(bytes).to_vec()));
        assert_eq!(candid::encode_one(s.settings).unwrap(), candid::encode_one(settings.clone()).unwrap());
        let gateway = pic.make_live(None);
        let result = Command::new("node").arg(root.join(".local/pilot-third/inspector-pair.mjs"))
            .args([gateway.as_str(), &inspector.to_text(), &pic.get_time().as_nanos_since_unix_epoch().to_string(), phase]).status().unwrap();
        pic.stop_live();
        assert!(result.success(), "{phase}");
    }
}
