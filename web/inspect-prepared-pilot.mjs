import { IDL } from '@icp-sdk/core/candid';
import { connectPrepared, readPreparedCatalogue } from './prepared-spike-client.mjs';

const serviceFields = IDL.Record({
  coverage: IDL.Opt(IDL.Record({
    proposals_observed: IDL.Nat32, eligible_not_admitted: IDL.Nat32,
    unsupported: IDL.Nat32, recognised_only: IDL.Nat32, historical_unavailable: IDL.Nat32,
    unresolved: IDL.Nat32, missing_payload: IDL.Nat32, hydration_failures: IDL.Nat32,
    source_issues: IDL.Vec(IDL.Text),
  })),
  service: IDL.Opt(IDL.Record({
    enabled: IDL.Bool,
    state: IDL.Text,
    jobs_started: IDL.Nat64,
    source_calls: IDL.Nat64,
    source_reply_bytes: IDL.Nat64,
    reserved_today: IDL.Nat,
    daily_allowance: IDL.Nat,
    observed_cycle_decrease: IDL.Nat,
    peak_batch_prepayment: IDL.Nat,
    last_settled_at: IDL.Opt(IDL.Nat64),
    acquisition: IDL.Opt(IDL.Record({
      call_deadlines_by_method: IDL.Vec(IDL.Tuple(IDL.Text, IDL.Nat64)),
      other_source_rejects: IDL.Nat64, job_deadlines: IDL.Nat64, foreground_yields: IDL.Nat64,
    })),
    pilot: IDL.Opt(IDL.Record({
      deadline_ns: IDL.Nat64,
      cycle_allowance: IDL.Nat,
      accounted_cycles: IDL.Nat,
    })),
  })),
});

async function main([gateway, canisterId, option, ...extra]) {
  if (!gateway || !canisterId || (option && option !== '--local') || extra.length) {
    throw new Error('Usage: node web/inspect-prepared-pilot.mjs <gateway-origin> <reviewer-id> [--local]');
  }
  const host = new URL(gateway);
  const local = option === '--local';
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(host.hostname);
  if (host.href !== `${host.origin}/` || (local
    ? !loopback || !['http:', 'https:'].includes(host.protocol)
    : host.protocol !== 'https:' || loopback)) {
    throw new Error('Use an HTTPS gateway origin, or a loopback gateway origin with --local.');
  }

  const connection = await connectPrepared({ host: host.origin, canisterId, local });
  const reply = await connection.catalogue();
  const catalogue = await readPreparedCatalogue(reply, connection.trust);
  const [{ service: [service], coverage: [coverage] }] = IDL.decode([serviceFields], reply.snapshot_bytes);
  const [pilot] = service?.pilot ?? [];
  const capturedAt = Date.now();
  const now = BigInt(capturedAt) * 1_000_000n;
  const ageSeconds = timestamp => timestamp !== undefined && timestamp <= now
    ? Number(now - timestamp) / 1e9
    : null;
  const [scannedAt] = catalogue.scanned_at_ns;

  const report = {
    reviewer: canisterId,
    trust: local ? 'disposable replica' : 'IC root',
    checkedAt: new Date(capturedAt).toISOString(),
    discovery: {
      complete: catalogue.complete_discovery,
      observedAtNs: scannedAt ?? null,
      ageSeconds: ageSeconds(scannedAt),
      ...(coverage && { preparationCoverage: coverage }),
    },
    scheduler: service ? {
      enabled: service.enabled,
      state: service.state,
      jobsStarted: service.jobs_started,
      sourceCalls: service.source_calls,
      sourceReplyBytes: service.source_reply_bytes,
      dailyAccountedCycles: service.reserved_today,
      dailyAllowanceCycles: service.daily_allowance,
      observedJobDebitCycles: service.observed_cycle_decrease,
      peakBatchPrepaymentCycles: service.peak_batch_prepayment,
      lastSettledAtNs: service.last_settled_at[0] ?? null,
      ...(service.acquisition[0] && { acquisition: service.acquisition[0] }),
      pilot: pilot ? {
        deadlineNs: pilot.deadline_ns,
        allowanceCycles: pilot.cycle_allowance,
        accountedCycles: pilot.accounted_cycles,
      } : null,
    } : null,
    entries: catalogue.rows.map(row => {
      const [observation] = row.observed;
      return {
        proposal: row.id,
        analysis: row.state,
        votingObservationAtNs: observation?.received_at_ns ?? null,
        votingObservationAgeSeconds: ageSeconds(observation?.received_at_ns),
      };
    }),
  };
  console.log(JSON.stringify(report, (_, value) => typeof value === 'bigint' ? value.toString() : value, 2));
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
