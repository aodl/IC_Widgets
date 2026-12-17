// Network Nexus draft 0.1. The deployment pins the host origin at build time.
const protocol = 'network-nexus/0.1';
function bounded(value) {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).length <= 131072;
  } catch {
    return false;
  }
}

let sendFileOffer;

// Firefox applies the parent's frame-src policy to widget-origin Blob downloads.
export function offerNexusFile(name, file) {
  return sendFileOffer?.(name, file);
}

export function acceptNexusHost(origin, configure, { fileOffers = false } = {}) {
  let session, instance, currentPort;
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== origin || parent === window) return;
    const message = event.data;
    if (message?.protocol !== protocol || typeof message.session !== 'string' || message.session.length > 80
      || typeof message.instance !== 'string' || message.instance.length > 80) return;
    if (message.type === 'hello') {
      if (message.session !== session || message.instance !== instance) {
        currentPort?.close();
        currentPort = undefined;
        if (fileOffers) sendFileOffer = undefined;
        ({ session, instance } = message);
      }
      if (!currentPort) parent.postMessage({ protocol, type: 'ready', session, instance }, origin);
    } else if (message.type === 'channel' && !currentPort && message.session === session && message.instance === instance
      && event.ports.length === 1) {
      const port = currentPort = event.ports[0];
      let generation = 0;
      let sequence = 0;
      port.onmessage = event => {
        const input = event.data;
        if (port !== currentPort || input?.protocol !== protocol || input.type !== 'configure'
          || input.session !== session || input.instance !== instance || !Number.isSafeInteger(input.generation)
          || input.generation <= generation || !input.values || !bounded(input)) return;
        generation = input.generation;
        sequence = 0;
        const active = () => port === currentPort && generation === input.generation;
        if (fileOffers) sendFileOffer = input.fileOffers === 1 ? (name, file) => {
          if (!active() || !/Firefox\//.test(navigator.userAgent)) return;
          if (!file.size || file.size > 16 * 1024 * 1024) return 'This file is outside the Nexus save size limit.';
          if (!/^[a-z0-9][a-z0-9._-]{0,179}\.(zip|png|json|md|didbin|csv|txt)$/i.test(name)) {
            return 'Nexus cannot save this filename.';
          }
          port.postMessage({ protocol, type: 'file.offer', session, instance, generation, name, file });
          return 'Choose Save file above this widget in Nexus.';
        } : undefined;
        configure(input.values, values => {
          if (active() && bounded(values)) port.postMessage({
            protocol, type: 'outputs.replace', session, instance, generation, sequence: ++sequence, values,
          });
        }, input.configuration?.version === 1 ? input.configuration.value : undefined);
      };
    }
  });
}
