// Browser-side memory of the backup: every library item with its status, plus a
// small meta record. IndexedDB, so a 50k-item queue survives tab closes,
// browser restarts and extension reloads.

const VERSION = 1;
let dbp = null;
let dbName = 'gbackup';

export function useDatabase(name) { dbName = name; dbp = null; }

function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('items')) d.createObjectStore('items', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}

const done = (tx) => new Promise((r, j) => { tx.oncomplete = r; tx.onerror = () => j(tx.error); tx.onabort = () => j(tx.error); });

export async function allItems() {
  const tx = (await db()).transaction('items');
  const req = tx.objectStore('items').getAll();
  return new Promise((r, j) => { req.onsuccess = () => r(req.result); req.onerror = () => j(req.error); });
}

export async function putItems(items) {
  const tx = (await db()).transaction('items', 'readwrite');
  const s = tx.objectStore('items');
  for (const it of items) s.put(it);
  return done(tx);
}

export const putItem = (it) => putItems([it]);

export async function getMeta() {
  const tx = (await db()).transaction('meta');
  const req = tx.objectStore('meta').get('state');
  return new Promise((r, j) => { req.onsuccess = () => r(req.result || {}); req.onerror = () => j(req.error); });
}

export async function setMeta(meta) {
  const tx = (await db()).transaction('meta', 'readwrite');
  tx.objectStore('meta').put(meta, 'state');
  return done(tx);
}

export async function clearAll() {
  const tx = (await db()).transaction(['items', 'meta'], 'readwrite');
  tx.objectStore('items').clear();
  tx.objectStore('meta').clear();
  return done(tx);
}
