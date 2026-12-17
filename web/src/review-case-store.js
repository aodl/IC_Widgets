const database = 'ic-widgets-review-cases-v1';
const maxBytes = 64 * 1024 * 1024;
const maxRows = 192;
let open;

function db() {
  open ??= new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error('Browser storage is unavailable for this widget.'));
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('rows', { keyPath: 'key' });
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Another window is preventing access to the capture library.'));
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); open = undefined; };
      resolve(request.result);
    };
  }).catch(error => { open = undefined; throw error; });
  return open;
}

async function transaction(mode, run) {
  const connection = await db();
  return new Promise((resolve, reject) => {
    const tx = connection.transaction('rows', mode);
    let result, problem;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(problem ?? tx.error ?? new Error('The capture could not be saved.'));
    const store = tx.objectStore('rows');
    run(store, data => { result = data; }, error => { problem = error; tx.abort(); });
  });
}

export const readCases = () => transaction('readonly', (store, done) => {
  const request = store.getAll();
  request.onsuccess = () => done(request.result);
});

export const deleteCaseRow = (...keys) => transaction('readwrite', store => { for (const key of keys) store.delete(key); });

// Related case and progress updates commit together. Storage failure leaves
// every previous artifact intact. No browser tab can exceed the shared bound.
export function writeCaseRows(...rows) {
  return writeCaseRowsIf(() => true, ...rows);
}

export function writeCaseRowsIf(isCurrent, ...rows) {
  return storeCaseRows(isCurrent, rows, false);
}

export function insertCaseRow(row, isCurrent = () => true) {
  return storeCaseRows(isCurrent, [row], true);
}

function storeCaseRows(isCurrent, rows, preserveExisting) {
  return transaction('readwrite', (store, done, fail) => {
    const request = store.getAll();
    request.onsuccess = () => {
      if (!isCurrent()) return;
      const current = new Map(request.result.map(row => [row.key, row]));
      const writes = preserveExisting ? rows.filter(row => !current.has(row.key)) : rows;
      for (const row of writes) current.set(row.key, row);
      if (current.size > maxRows || [...current.values()].reduce((sum, row) => sum + row.bytes, 0) > maxBytes) {
        fail(new Error('Capture storage is full. Export and delete cases or packages before continuing.'));
        return;
      }
      for (const row of writes) store.put(row);
      if (preserveExisting) done(writes.length > 0);
    };
  });
}

export const caseRecord = (captured, imported = false) => ({
  key: 'case/' + captured.id, id: captured.id, body: captured.body,
  bytes: captured.bytes + (captured.preparedWire?.length ?? 0), imported,
  ...(captured.preparedWire && { preparedWire: captured.preparedWire }),
  ids: captured.data.report.scope.ids, registry: captured.data.report.scope.registry, scope: captured.data.report.scope,
  ...(captured.data.report.scope.pool && { beforeCount: captured.data.report.beforeCount,
    selectedCount: captured.data.report.selectedCount }),
  observedNs: captured.data.final.map(row => row.observedNs).at(-1),
});

export async function saveReviewCase(captured) {
  await writeCaseRows(caseRecord(captured));
}
