// Parent recordings (IndexedDB): a recorded clip replaces the built-in one with the same id.
const DB = 'svenska-rec', STORE = 'clips';
let dbp = null;
function db() {
  if (!('indexedDB' in window)) return Promise.reject(new Error('no idb'));
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode); const s = t.objectStore(STORE);
    const req = fn(s);
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}
export const recordings = {
  get: (id) => tx('readonly', (s) => s.get(id)).catch(() => undefined),
  set: (id, blob) => tx('readwrite', (s) => s.put(blob, id)),
  del: (id) => tx('readwrite', (s) => s.delete(id)),
  keys: () => tx('readonly', (s) => s.getAllKeys()).catch(() => []),
};
