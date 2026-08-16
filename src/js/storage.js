/**
 * storage.js — persistence, and honesty about whether it is working.
 *
 * The app may be served from a sandboxed viewer where localStorage throws, so
 * nothing here assumes storage exists. The adapter degrades in a fixed order —
 * localStorage → sessionStorage → memory — and reports which tier it landed on
 * so the UI can say so out loud instead of quietly losing a month of work.
 */

export const KEY = 'odysseus.protocol.v1';
const PROBE = 'odysseus.probe';
const SEEN = 'odysseus.firstSeen';

export const TIER = { LOCAL: 'local', SESSION: 'session', MEMORY: 'memory' };

function probe(store) {
  try {
    store.setItem(PROBE, '1');
    const ok = store.getItem(PROBE) === '1';
    store.removeItem(PROBE);
    return ok;
  } catch {
    return false;
  }
}

const memoryStore = (() => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
})();

function pick() {
  try {
    if (typeof localStorage !== 'undefined' && probe(localStorage)) {
      return { store: localStorage, tier: TIER.LOCAL };
    }
  } catch { /* sandboxed: access itself throws */ }
  try {
    if (typeof sessionStorage !== 'undefined' && probe(sessionStorage)) {
      return { store: sessionStorage, tier: TIER.SESSION };
    }
  } catch { /* same */ }
  return { store: memoryStore, tier: TIER.MEMORY };
}

const picked = pick();
export const tier = picked.tier;
const store = picked.store;

/**
 * Storage health, in terms a person can act on.
 *
 * `durable` only turns true once a value written in an *earlier* session has
 * been read back in this one — the single fact that matters and the only one
 * that cannot be feature-detected. Until then the UI says "reload once to
 * confirm" rather than promising something it hasn't seen.
 */
export function health() {
  const base = { tier, writable: tier !== TIER.MEMORY };
  if (tier === TIER.MEMORY) {
    return { ...base, durable: false, verdict: 'none',
      message: 'This page cannot store anything. Export after every day, or move to the GitHub Pages copy.' };
  }
  let firstSeen = null;
  try { firstSeen = store.getItem(SEEN); } catch { /* ignore */ }
  if (!firstSeen) {
    try { store.setItem(SEEN, String(Date.now())); } catch { /* ignore */ }
    return { ...base, durable: false, verdict: 'unproven',
      message: 'Storage is writable. Reload once and this will confirm it persists.' };
  }
  if (tier === TIER.SESSION) {
    return { ...base, durable: false, verdict: 'session',
      message: 'Only session storage is available — closing the tab loses the log. Export daily.' };
  }
  return { ...base, durable: true, since: Number(firstSeen), verdict: 'ok',
    message: 'Saved on this device.' };
}

export function read() {
  try {
    const raw = store.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function write(value) {
  try {
    store.setItem(KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function clear() {
  try { store.removeItem(KEY); return true; } catch { return false; }
}

/* ------------------------------------------------------------ audio blobs */

/**
 * Recordings live in IndexedDB, not in the JSON blob: a minute of audio is far
 * too large for a string store. Kept recordings are the day 1 and day 30
 * baselines; daily memos are written here and destroyed after one playback.
 */
const DB_NAME = 'odysseus-audio';
const DB_STORE = 'clips';
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch { return resolve(null); }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return dbPromise;
}

/**
 * Reads and writes are deliberately separate. A `get` that finds nothing must
 * resolve null — conflating "absent" with "succeeded" hands the caller a `true`
 * where it expects a Blob, and the failure surfaces much later.
 */
function txValue(mode, fn) {
  return openDb().then((db) => {
    if (!db) return null;
    return new Promise((resolve) => {
      let t;
      try { t = db.transaction(DB_STORE, mode); } catch { return resolve(null); }
      let value;
      const req = fn(t.objectStore(DB_STORE));
      req.onsuccess = () => { value = req.result; };
      t.oncomplete = () => resolve(value === undefined ? null : value);
      t.onabort = t.onerror = () => resolve(null);
    });
  });
}

function txDone(mode, fn) {
  return openDb().then((db) => {
    if (!db) return false;
    return new Promise((resolve) => {
      let t;
      try { t = db.transaction(DB_STORE, mode); } catch { return resolve(false); }
      fn(t.objectStore(DB_STORE));
      t.oncomplete = () => resolve(true);
      t.onabort = t.onerror = () => resolve(false);
    });
  });
}

export const audio = {
  put: (id, blob) => txDone('readwrite', (s) => s.put(blob, id)),
  del: (id) => txDone('readwrite', (s) => s.delete(id)),
  get: (id) => txValue('readonly', (s) => s.get(id)),
  keys: () => txValue('readonly', (s) => s.getAllKeys()),
  available: () => openDb().then((db) => !!db),
};
