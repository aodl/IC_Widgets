import { Principal } from '@icp-sdk/core/principal';
import { connect, liveError, result } from './client.js';
import { nodeDetails } from './node-details.js';
import { assignmentStatus, currentNodeEvidence, readNodeEvidence } from './node-evidence.js';
import { serializeCalls } from './review-session.js';
import { acceptNexusHost } from './widget-frame.js';
import { sourceReceipts } from './view.js';

const search = document.querySelector('#node-search');
const field = document.querySelector('#node-principal');
const open = document.querySelector('#open-node');
const check = document.querySelector('#check-node');
const status = document.querySelector('#node-status');
const surface = document.querySelector('#node-result');
const serialize = serializeCalls();
let generation = 0;
let bound = false;
let connection;
let current;

function clear(message = '') {
  generation++;
  current = undefined;
  open.disabled = false;
  check.hidden = true;
  check.disabled = false;
  surface.replaceChildren();
  status.textContent = message;
}

async function load(complete) {
  if (bound || open.disabled) return;
  let id;
  try {
    id = Principal.fromText(field.value.trim());
    if (id.toUint8Array().length !== 29) throw new Error();
  } catch {
    clear('Enter a valid node principal.');
    return;
  }
  const expectedPin = complete && current ? [BigInt(current.version)] : [];
  if (!complete) clear();
  const ticket = ++generation;
  const active = () => ticket === generation;
  open.disabled = true;
  check.disabled = true;
  status.textContent = complete ? 'Checking assignment within the current Registry pin…' : 'Reading current Registry evidence…';
  try {
    const reply = await serialize(active, async () => {
      connection ??= connect().catch(error => { connection = undefined; throw error; });
      const client = await connection;
      return active() ? client.node_details_on_demand([id], expectedPin) : undefined;
    });
    if (!active() || !reply) return;
    const response = result(reply);
    if (response.outcome.Err) {
      if (complete && 'PublicBudget' in response.outcome.Err) {
        status.textContent = 'Full assignment checks are temporarily limited. Your current evidence is still available.';
        return;
      }
      throw new Error(liveError(response.outcome.Err));
    }
    current = currentNodeEvidence(response, id.toText());
    surface.replaceChildren(nodeDetails(current), sourceReceipts(response));
    status.textContent = '';
    check.hidden = assignmentStatus(current) !== 'incomplete'
      || (current.assignment.listed !== undefined && current.assignment.checked === current.assignment.listed);
  } catch (error) {
    if (active()) status.textContent = error.message === 'another on-demand request is running'
      ? 'The reviewer is busy with another request. Try again when it finishes.'
      : error.message;
  } finally {
    if (active()) {
      open.disabled = false;
      check.disabled = false;
    }
  }
}

field.addEventListener('input', () => clear());
field.addEventListener('keydown', event => { if (event.key === 'Enter') void load(false); });
open.addEventListener('click', () => load(false));
check.addEventListener('click', () => load(true));

if (EMBED_WIDGET) {
  acceptNexusHost(EMBED_WIDGET.host, values => {
    document.querySelector('h1').hidden = true;
    const input = values.node;
    bound = !!input && input.kind !== 'unbound';
    search.hidden = bound;
    clear();
    if (!bound) return;
    if (input.kind !== 'ready') {
      status.textContent = input.reason ?? input.message ?? 'Select a node in the subnet roster.';
      return;
    }
    try {
      surface.replaceChildren(nodeDetails(readNodeEvidence(input)));
    } catch (error) {
      status.textContent = error.message;
    }
  });
}
