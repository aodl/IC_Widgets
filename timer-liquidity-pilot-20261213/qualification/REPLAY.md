# Reproduce the disposable observations

Use a disposable checkout of IC Widgets at the frozen runtime source recorded in the package manifest. Keep the archived exact Reviewer gzip and the delayed source fixture from the readiness qualification. The fixture checksum is recorded here. The Rust tests compile native test harnesses and install the archived gzip into PocketIC.

- Copy the files from this directory and the operator Python files into `.local/pilot-fifth` in the scratch checkout. Use the prior readiness qualification's PocketIC binary and set the candidate and source fixture paths in the runner to match your checkout.
- Run `python3 .local/pilot-fifth/generate.py` from the checkout root. It reuses the retained mixed test source and adds an include for a disposable test module. Add a second include for `../../../.local/pilot-fifth/fault-fixture.rs` to the end of `canisters/reviewer/tests/prepared_spike.rs`.
- Run `bash .local/pilot-fifth/run-disposable.sh` and `bash .local/pilot-fifth/run-faults.sh`. The fault test injects lost observations and bypasses only the opening gate for the intentionally underfunded local canister. The production supervisor and watchdog make the pause decisions. Restore the scratch test file afterwards.
- Run the focused operator replay with `PYTHONPATH=scripts:.local/pilot-fifth python3 .local/pilot-fifth/test_attend.py`. The pre-reservation and simultaneous timer arithmetic is a controlled replay. The integration trace records actual replica balance and accepted result measurements.

The production adapter gathers authenticated management resources bracketed by IC-certified catalogue observations. The local adapter takes liquid and scheduler observations at disposable replica round boundaries, and the integration separately verifies certified catalogue and result replies through the disposable gateway.
