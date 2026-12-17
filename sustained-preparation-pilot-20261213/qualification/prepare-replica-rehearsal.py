"""Adapt the archived delayed fixture to the current monitor and accepted-pin policy."""
from pathlib import Path
import sys


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Fixture no longer has exactly one expected anchor: {old[:70]}")
    return source.replace(old, new, 1)


probe = Path(sys.argv[1]).read_text()
probe = replace_once(probe, 'fn fifth_attended_exact_pipeline()', 'fn sustained_aligned_exact_pipeline()')
probe = replace_once(probe, '        .env("PYTHONPATH", "scripts:.local/pilot-fifth")\n        .arg(".local/pilot-fifth/bridge.py")',
                     '        .arg(std::env::var_os("ATTENDED_REPLICA_BRIDGE").unwrap())')

start = probe.index('    let exchange = RefCell::new(')
end = probe.index('    let monitoring =', start)
probe = probe[:start] + '''    let authenticated_status = || {
        let status = pilot.pic.canister_status(pilot.reviewer, Some(pilot.controller)).unwrap();
        assert_eq!(format!("{:?}", status.status), "Running");
        serde_json::json!({"module_hash":[status.module_hash.unwrap()], "status":{"running":null},
            "settings":{"freezing_threshold":status.settings.freezing_threshold.0.to_string()},
            "memory_metrics":{"stable_memory_size":status.memory_metrics.stable_memory_size.0.to_string().parse::<u64>().unwrap()},
            "cycles":status.cycles.0.to_string().parse::<u128>().unwrap(),
            "idle_cycles_burned_per_day":status.idle_cycles_burned_per_day.0.to_string(),
            "reserved_cycles":status.reserved_cycles.0.to_string()})
    };
    let live = &pilot;
    let get_status = &authenticated_status;
    let exchange = RefCell::new(move |obs: serde_json::Value| {
        writeln!(input, "{obs}").unwrap();
        if obs.get("deadline").is_some() && obs.get("status").is_some() {
            return String::new();
        }
        loop {
            let mut request = String::new();
            assert!(output.read_line(&mut request).unwrap() > 0);
            let reply = match request.trim() {
                "catalogue" => {
                    let catalogue = live.catalogue();
                    let service = catalogue.service.unwrap();
                    let window = service.pilot.unwrap();
                    serde_json::json!({"at":live.now() as f64/1e9, "trust":"IC root",
                        "entries":vec![(); catalogue.rows.len()], "scheduler":{"enabled":service.enabled,
                        "lastSettledAtNs":service.last_settled_at, "dailyAllowanceCycles":service.daily_allowance,
                        "pilot":{"deadlineNs":window.deadline_ns, "accountedCycles":window.accounted_cycles,
                                  "allowanceCycles":window.cycle_allowance}}})
                }
                "management" => {
                    // Let an actual replica round land between reads. The
                    // monitor must discard a pair that straddles turnover.
                    live.pic.tick();
                    let status = get_status();
                    serde_json::json!({"at":live.now() as f64/1e9, "status":status})
                }
                verdict => return verdict.to_owned(),
            };
            writeln!(input, "{reply}").unwrap();
        }
    });
''' + probe[end:]

probe = replace_once(probe, '    monitoring.set(true);', '''    let opening = authenticated_status();
    let opening_window = pilot.catalogue().service.unwrap().pilot.unwrap();
    exchange.borrow_mut()(serde_json::json!({"at":pilot.now() as f64/1e9,
        "module":opening["module_hash"][0].as_array().unwrap().iter()
            .map(|byte| format!("{:02x}", byte.as_u64().unwrap())).collect::<String>(),
        "deadline":opening_window.deadline_ns, "status":opening}));
    monitoring.set(true);''')
probe = replace_once(probe, '''    let settled = wait("the next admitted reservation settles", 30, &|state| {
        state.service.as_ref().unwrap().state != "Checking proposal sources"
    });''', '''    let settled = wait("the next admitted reservation settles", 120, &|state| {
        state.service.as_ref().unwrap().pilot.as_ref().unwrap().accounted_cycles < 250_000_000_000
            && previous.borrow().as_str() == "funded"
    });''')

start = probe.index('    let prior = pilot.now();')
end = probe.index('    pilot.proposal(small.0', start)
probe = probe[:start] + '''    let mut recent = pilot.catalogue().scanned_at_ns;
    pilot.schedule(false);
    observe(true);
    put("prepared_readiness_fixture_change".into(), vec![1]);
    let head_message = pilot.pic.submit_call(pilot.sources.registry, pilot.viewer, "get_latest_version", vec![]).unwrap();
    let head_reply = (0..80).find_map(|_| {
        step();
        pilot.pic.ingress_status(head_message.clone())
    }).expect("delayed Registry head within its bound").unwrap();
    let newer_head = nexus_ic_sources::registry::head(&head_reply).unwrap();
    assert!(newer_head > small.2 && newer_head > large.2);
    pilot.pic.advance_time(Duration::from_secs(900));
    pilot.schedule(true);
    for _ in 0..2 {
        let retained = wait("discovery refresh at newer head with original results", 180, &|c| {
            c.scanned_at_ns > recent && c.complete_discovery && c.rows.iter().any(|row| row.id == large.0)
        });
        recent = retained.scanned_at_ns;
        for (id, revision, pin, _) in &bases {
            let row = retained.rows.iter().find(|row| row.id == *id).unwrap();
            assert_eq!(row.result_sha256, Some(*revision));
            assert_eq!(row.evidence_basis.as_ref().unwrap().registry_version, Some(*pin));
            let proof = read_result(&pilot.pic, pilot.reviewer, pilot.viewer, *id, *revision).unwrap();
            assert!(proof.certificate.is_some());
        }
        println!("PIPELINE_MAINTENANCE discovery={recent:?} registry_head={newer_head} pins=[{},{}]", small.2, large.2);
    }
    pilot.schedule(false);
    observe(true);
    let end = pilot.now() / 1_000_000_000;
''' + probe[end:]

probe = replace_once(probe, '    let foreground = foreground.unwrap();', '''    let foreground = foreground.unwrap();
    assert_eq!(exchange.borrow_mut()(serde_json::json!({"event":"foreground-complete"})), "settled");''')
probe = replace_once(probe, '''    assert!(!pilot.catalogue().service.unwrap().enabled);
    drop(exchange);''', '''    let (paused_proof, paused) = catalogue(&pilot.pic, pilot.reviewer, pilot.viewer);
    assert!(!paused.service.unwrap().enabled);
    let hex = |bytes: Vec<u8>| bytes.iter().map(|byte| format!("{byte:02x}")).collect::<String>();
    let proof = std::process::Command::new("node")
        .current_dir(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../web"))
        .args(["--input-type=module", "-e", r#"
          import assert from 'node:assert/strict';
          import { IDL } from '@icp-sdk/core/candid';
          import { Principal } from '@icp-sdk/core/principal';
          import { verifyPreparedSnapshot } from './prepared-spike-proof.mjs';
          const [id, root, encoded, proof, deadline] = process.argv.slice(1);
          const bytes = Buffer.from(encoded, 'hex');
          // The test advanced the replica clock to exercise the on-chain deadline.
          await verifyPreparedSnapshot({ bytes, certificate: Uint8Array.from(Buffer.from(proof, 'hex')),
            canister: Principal.fromText(id), rootKey: Buffer.from(root, 'hex'), historical: true });
          const [catalogue] = IDL.decode([IDL.Record({ service: IDL.Opt(IDL.Record({ enabled: IDL.Bool,
            state: IDL.Text, pilot: IDL.Opt(IDL.Record({ deadline_ns: IDL.Nat64 })) })) })], bytes);
          const [service] = catalogue.service;
          assert.equal(service.enabled, false);
          assert.equal(service.state, 'Pilot deadline reached');
          assert.equal(service.pilot[0].deadline_ns, BigInt(deadline));
        "#, &pilot.reviewer.to_text(), &hex(pilot.pic.root_key().unwrap()), &hex(paused_proof.snapshot_bytes),
            &hex(paused_proof.certificate.unwrap()), &expiry.to_string()]).output().unwrap();
    assert!(proof.status.success(), "{}", String::from_utf8_lossy(&proof.stderr));
    println!("PIPELINE_CERTIFIED_PAUSE deadline={expiry}");
    drop(exchange);''')
Path(sys.argv[2]).write_text(probe)
