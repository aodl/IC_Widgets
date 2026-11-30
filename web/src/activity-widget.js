import { boundaryPool, boundarySubjectProfile, isBoundaryMode } from './boundary-scope.js';
import { cachedActivity, readActivity } from './activity-cache.js';
import { mountActivityNavigator } from './activity-navigator.js';
import { connect } from './client.js';
import { activitySubjectPort } from './view-inputs.js';
import { option, styled } from './view.js';
import { acceptNexusHost } from './widget-frame.js';

let connection, selection, publish, navigator, boundary;
const mount = boundary => mountActivityNavigator(async (active, run) => {
  connection ??= connect().catch(error => {
    connection = undefined;
    throw error;
  });
  const client = await connection;
  if (active()) return run(client);
}, {
  initial: cachedActivity(),
  read: readActivity,
  capture: proposals => choose({ kind: 'capture-queue', domain: boundary ? 'boundary' : 'subnet', proposals }),
  ...(boundary && {
    inspectPool: () => choose({ pool: boundaryPool, proposalIds: [] }),
    combine: (first, second) => choose({ pool: boundaryPool, proposalIds: [String(first), String(second)] }),
  }),
  open(id, subnet, _, row) {
    const deadline = option(row.deadline);
    choose(boundary ? { pool: boundaryPool, proposalIds: [String(id)] } : { kind: 'proposals', proposalIds: [String(id)], ...(subnet && { subnet }) }, {
      proposal: String(id),
      title: (option(row.title) ?? '').slice(0, 400),
      observed: String(row.observed_at),
      ...(deadline && { deadline: String(deadline) }),
    });
  },
  inspectSubnet(subnet) {
    choose({ kind: 'subnet', subnet });
  },
});

function choose(value, display) {
  selection = { kind: 'ready', profile: boundary ? boundarySubjectProfile : activitySubjectPort.profile, value, revision: JSON.stringify(value),
    ...(display && { display }) };
  publish?.({ [activitySubjectPort.id]: selection });
}

document.body.classList.add('embedded', 'embed-activity');
const main = document.querySelector('main');
if (LOCAL_REPLICA) main.append(styled('p', 'local-note', 'Disposable rehearsal · fixture discovery, not live Governance.'));
acceptNexusHost(EMBED_WIDGET.host, (values, output) => {
  publish = output;
  const mode = isBoundaryMode(values.boundaryMode);
  if (!navigator || boundary !== mode) {
    navigator?.dispose();
    navigator?.section.remove();
    selection = undefined;
    boundary = mode;
    navigator = mount(boundary);
    main.append(navigator.section);
  }
  if (selection) publish({ [activitySubjectPort.id]: selection });
  if (navigator.section.hidden) navigator.show();
});
