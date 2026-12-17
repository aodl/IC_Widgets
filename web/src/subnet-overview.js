import { Principal } from '@icp-sdk/core/principal';
import { dashboardLink } from './dashboard.js';
import { liveError, result } from './client.js';
import { membershipTopology } from './detail-model.js';
import { nodeEvidence, observedRoster } from './node-evidence.js';
import { nodeInspection } from './node-details.js';
import { nodeMap } from './map-interaction.js';
import { subnetSnapshot } from './node-snapshot.js';
import { subnetInput } from './view-inputs.js';
import { topologyComparison } from './topology-comparison.js';
import { el, number, option, sourceReceipts, styled, time } from './view.js';

export function mountSubnetOverview({ call, performance, replay, publish, publishNode }) {
  const form = document.querySelector('#subnet-search');
  const host = document.querySelector('#subnet-result');
  const status = document.querySelector('#subnet-status');
  const field = form.elements.subnet;
  const submit = form.querySelector('button');
  let generation = 0;
  let map;
  let pending;

  function invalidate() {
    ++generation;
    map?.dispose();
    map = undefined;
    host.replaceChildren();
    status.textContent = '';
    submit.disabled = false;
    if (publish) publish();
    else performance.scope(undefined);
  }

  field.addEventListener('input', invalidate);
  function requestSubnet() {
    if (!submit.disabled) load(field.value);
  }

  submit.addEventListener('click', requestSubnet);
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    requestSubnet();
  });

  function load(value) {
    invalidate();
    field.value = value;
    let input;
    try {
      input = subnetInput(value);
    } catch (error) {
      status.textContent = error.message;
      publish?.(undefined, undefined, error.message);
      return;
    }
    const ticket = generation;
    const active = () => ticket === generation;
    submit.disabled = true;
    status.textContent = 'Reading the pinned Registry membership and registered locations…';
    pending = (async () => {
      try {
        const reply = await call(active, client => client.subnet_snapshot_on_demand(Principal.fromText(input.value)));
        if (!active() || !reply) return;
        const response = result(reply);
        if ('Err' in response.outcome) {
          status.textContent = liveError(response.outcome.Err);
          host.replaceChildren(sourceReceipts(response, { replay: !!replay }));
          publish?.(undefined, undefined, status.textContent);
          return;
        }
        const { selection, members, countries, version } = subnetSnapshot(response, replay);
        if (selection.subnet !== input.value) throw new Error('The subnet response does not match the requested principal.');
        const topology = option(response.outcome.Ok.registered_topology ?? []);
        const metrics = topology && topologyComparison(membershipTopology(topology, topology, { single: true }),
          'Registered decentralisation', { state: 'Current registered roster' });
        const clock = time(response.usage.finished_at);
        const detail = (replay?.compositionFixture ? 'Disposable rehearsal · locally observed '
          : replay ? 'Historical replay · locally observed ' : 'Registry evidence observed ') + clock;
        if (!publish) map = nodeMap({ existing: true });
        host.replaceChildren(styled('section', 'map-card',
          el('h2', 'Subnet ', dashboardLink('subnet', selection.subnet)),
          el('p', number(members.length) + ' members · Registry ' + number(version)),
          el('p', detail),
          metrics,
          nodeInspection(members, node => nodeEvidence(node, { version, observedAt: clock,
            revision: selection.revision + '/' + node.id, state: replay ? 'historical' : 'observed' },
          observedRoster(selection.subnet)), { select: evidence => { return active() && publishNode?.(evidence); } }),
          map?.section, sourceReceipts(response, { replay: !!replay })));
        map?.update({ key: selection.revision, members, countries });
        if (publish) publish(selection, { members, countries });
        else performance.scope(selection);
        status.textContent = 'Subnet loaded.';
      } catch (error) {
        if (active()) {
          status.textContent = error.message;
          publish?.(undefined, undefined, error.message);
        }
      } finally {
        if (active()) submit.disabled = false;
      }
    })();
  }
  return { clear: invalidate, load, settled: () => pending };
}
