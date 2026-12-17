use std::{env, fs, path::PathBuf, process::Command};

fn main() {
    for name in [
        "CANISTER_ID_REVIEWER",
        "DFX_NETWORK",
        "NEXUS_REPLAY_MANIFEST",
        "NEXUS_REPLAY_OUTPUT",
        "IC_WIDGET_EMBED_VIEW",
        "IC_WIDGET_HOST_ORIGIN",
        "IC_WIDGET_FIREWALL_HOST_ORIGIN",
        "IC_WIDGET_PREPARED_OVERVIEW",
    ] {
        println!("cargo:rerun-if-env-changed={name}");
    }
    let web = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").unwrap()).join("../../web");
    for input in [
        "src",
        "index.html",
        "node-map.html",
        "node-details.html",
        "activity.html",
        "firewall.html",
        "prepared-overview.html",
        "prepared-lifecycle.mjs",
        "prepared-result-summary.mjs",
        "prepared-spike-catalogue.mjs",
        "prepared-spike-client.mjs",
        "prepared-spike-page.mjs",
        "prepared-spike-proof.mjs",
        "prepared-spike-publication.mjs",
        "prepared-spike-review.mjs",
        "prepared-spike-view.mjs",
        "../prototypes/proposal-overview/committee.js",
        "../prototypes/proposal-overview/style.css",
        "reviewer-experience.css",
        "review-library.css",
        "styles.css",
        "build.mjs",
        "widget-build.mjs",
        "test-cases",
        "package.json",
        "package-lock.json",
    ] {
        println!("cargo:rerun-if-changed={}", web.join(input).display());
    }
    println!("cargo:rerun-if-changed=../../tests/source-fixture/data");
    if env::var("CARGO_CFG_TARGET_ARCH").as_deref() != Ok("wasm32") {
        return;
    }

    let output = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("frontend-assets");
    // This directory belongs exclusively to this Cargo build. The web build also refuses existing output.
    if output.exists() {
        fs::remove_dir_all(&output).expect("remove previous embedded assets");
    }
    let status = Command::new("node")
        .current_dir(web)
        .arg("build.mjs")
        .arg("--embed")
        .arg(&output)
        .status()
        .expect("run prepared Node frontend build");
    assert!(status.success(), "embedded frontend build failed");
    println!("cargo:rustc-env=NEXUS_EMBEDDED_ASSETS={}", output.display());
}
