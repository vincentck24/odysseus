/**
 * sync.js — Firestore, in the shape the matrix app already proved works.
 *
 * The SDK comes straight from gstatic, so there is no bundler and no npm here.
 * Anonymous sign-in exists only to satisfy the rule "must be signed in"; the
 * data is keyed by the four-digit code, *not* by the anonymous UID, and that is
 * precisely what lets the phone and the laptop see one log.
 *
 * Two things this layer must never do:
 *  - lose a day because the network was absent. Firestore's own persistent
 *    cache queues writes offline and drains them on reconnect, and every write
 *    is mirrored to localStorage besides.
 *  - echo. A local write comes back as a snapshot; applying it would clobber
 *    whatever was typed in between, so snapshots with pending local writes are
 *    ignored.
 */

import { FIREBASE_CONFIG, configLooksReal, parsePastedConfig } from '../firebase-config.js';
import {
  payloadForSection, pathForSection, mergeRemoteMeta, mergeRemoteDay,
  mergeRemoteTrial, normaliseCode,
} from './mapping.js';
import { state, save, dayHasContent } from './state.js';
import { TOTAL_DAYS, TRIAL_DAYS } from './schedule.js';

const CODE_KEY = 'odysseus.code';
const CONFIG_KEY = 'odysseus.firebaseConfig';
const ROOT = 'protocols';

/**
 * The SDK is vendored into the repo and loaded *dynamically*, and both of those
 * are deliberate.
 *
 * Vendored, because a CDN is one more thing that has to be reachable from a
 * flat in Yerevan; served from the same origin it caches with the rest of the
 * app and needs no cross-origin luck.
 *
 * Dynamic, because a static import failing takes the entire bundle down with
 * it — the app is one module, so an unreachable SDK would render a blank page
 * rather than a log. Loaded this way, a failure is caught and the app carries
 * on against local storage.
 */
let sdk = null;

async function loadSdk() {
  if (sdk) return sdk;
  const [appMod, authMod, storeMod] = await Promise.all([
    import('./vendor/firebase-app.js'),
    import('./vendor/firebase-auth.js'),
    import('./vendor/firebase-firestore.js'),
  ]);
  sdk = { ...appMod, ...authMod, ...storeMod };
  return sdk;
}

export const SYNC = {
  IDLE: 'idle',           // nothing attempted yet
  NEEDS_CONFIG: 'config', // no Firebase config on this device
  NEEDS_CODE: 'code',     // configured, but no code entered here yet
  CONNECTING: 'connecting',
  LIVE: 'live',
  LOCAL: 'local',         // Firebase unreachable — running on the local mirror
};

let app = null;
let auth = null;
let db = null;
let code = null;
let status = SYNC.IDLE;
let statusDetail = '';
const unsubscribers = [];
const syncListeners = new Set();

/** Sections changed since the last flush, e.g. 'meta', 'day:16', 'trial:2'. */
const dirty = new Set();
let flushTimer = null;

export function syncStatus() {
  return { status, detail: statusDetail, code, configured: !!resolveConfig() };
}

export function onSyncChange(fn) {
  syncListeners.add(fn);
  return () => syncListeners.delete(fn);
}

function setStatus(next, detail = '') {
  status = next;
  statusDetail = detail;
  for (const fn of syncListeners) fn(syncStatus());
}

/* ---------------------------------------------------------------- config */

/** Committed config wins; a device-pasted one covers the gap before that. */
function resolveConfig() {
  if (configLooksReal(FIREBASE_CONFIG)) return FIREBASE_CONFIG;
  try {
    const stored = localStorage.getItem(CONFIG_KEY);
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    return configLooksReal(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveConfig(text) {
  const parsed = parsePastedConfig(text);
  if (!parsed) return null;
  try { localStorage.setItem(CONFIG_KEY, JSON.stringify(parsed)); } catch { /* private mode */ }
  return parsed;
}

export function storedCode() {
  try { return normaliseCode(localStorage.getItem(CODE_KEY)); } catch { return null; }
}

/* ------------------------------------------------------------------ boot */

const onLocalhost = () =>
  typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

/**
 * Brings up Firebase. Resolves with the status rather than throwing: a failure
 * here is a normal condition (offline, config missing) and the app still runs
 * on its local mirror.
 */
export async function initSync() {
  const config = resolveConfig();
  if (!config) {
    setStatus(SYNC.NEEDS_CONFIG);
    return syncStatus();
  }

  try {
    const fb = await loadSdk();
    app = fb.initializeApp(config);
    auth = fb.getAuth(app);
    db = fb.initializeFirestore(app, {
      localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
    });

    // The emulator is only ever used from a dev machine, never from Pages.
    if (onLocalhost() && window.__ODYSSEUS_EMULATOR__) {
      fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      fb.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }

    await fb.signInAnonymously(auth);
    await new Promise((resolve) => {
      const stop = fb.onAuthStateChanged(auth, (user) => { if (user) { stop(); resolve(); } });
    });
  } catch (error) {
    // Overwhelmingly this is anonymous sign-in not enabled, or the domain not
    // being on the authorised list. Say which, rather than failing silently.
    setStatus(SYNC.LOCAL, describeError(error));
    return syncStatus();
  }

  const saved = storedCode();
  if (!saved) {
    setStatus(SYNC.NEEDS_CODE);
    return syncStatus();
  }
  await connect(saved);
  return syncStatus();
}

function describeError(error) {
  const codeStr = error?.code || '';
  if (codeStr.includes('operation-not-allowed')) {
    return 'Anonymous sign-in is not enabled for this Firebase project.';
  }
  if (codeStr.includes('unauthorized-domain') || codeStr.includes('auth/invalid-api-key')) {
    return 'This domain is not authorised in the Firebase console.';
  }
  if (codeStr.includes('permission-denied')) {
    return 'The Firestore rules rejected this. Check they were published.';
  }
  return error?.message || 'Could not reach Firebase.';
}

/* --------------------------------------------------------------- connect */

export async function connect(input) {
  const next = normaliseCode(input);
  if (!next) return { ok: false, error: 'A code is four digits.' };
  if (!db) return { ok: false, error: 'Firebase is not connected on this device.' };

  detachAll();
  code = next;
  try { localStorage.setItem(CODE_KEY, code); } catch { /* private mode */ }
  setStatus(SYNC.CONNECTING);

  // Anything already written on this device before it had a code. The pull
  // below merges the server's copy in on top, so pushing afterwards sends the
  // union — otherwise a week logged offline would sit here for ever.
  const hadLocalWork = Object.values(state.days).some(dayHasContent)
    || Object.values(state.trials).some((t) => t?.done || t?.witnesses?.length)
    || Object.values(state.setup.ithaca).some(Boolean);

  try {
    await pullOnce();
  } catch (error) {
    setStatus(SYNC.LOCAL, describeError(error));
    return { ok: false, error: describeError(error) };
  }

  attachListeners();
  setStatus(SYNC.LIVE);
  if (hadLocalWork) {
    markAllDirty();
    flushDirty();
  }
  return { ok: true, code };
}

export function disconnect() {
  detachAll();
  code = null;
  try { localStorage.removeItem(CODE_KEY); } catch { /* ignore */ }
  setStatus(SYNC.NEEDS_CODE);
}

function detachAll() {
  while (unsubscribers.length) {
    const stop = unsubscribers.pop();
    try { stop(); } catch { /* already gone */ }
  }
}

/* ------------------------------------------------------------- first pull */

/**
 * One read of everything before the first render, so the app opens on real
 * data rather than flashing an empty log and filling in a moment later.
 */
async function pullOnce() {
  const { getDoc, getDocs, doc, collection } = sdk;
  const [metaSnap, daysSnap, trialsSnap] = await Promise.all([
    getDoc(doc(db, ROOT, code)),
    getDocs(collection(db, ROOT, code, 'days')),
    getDocs(collection(db, ROOT, code, 'trials')),
  ]);
  if (metaSnap.exists()) mergeRemoteMeta(state, metaSnap.data());
  daysSnap.forEach((d) => mergeRemoteDay(state, Number(d.id), d.data()));
  trialsSnap.forEach((t) => mergeRemoteTrial(state, Number(t.id), t.data()));
  save({ localOnly: true });
}

/* ------------------------------------------------------------- listeners */

function attachListeners() {
  const { doc, collection, onSnapshot } = sdk;
  const apply = (fn) => (snapshot) => {
    // A snapshot carrying our own un-acknowledged write would overwrite
    // whatever has been typed since. Skip it; the acknowledged one follows.
    if (snapshot.metadata.hasPendingWrites) return;
    if (fn(snapshot)) {
      save({ localOnly: true });
      for (const l of syncListeners) l(syncStatus());
    }
  };

  unsubscribers.push(onSnapshot(doc(db, ROOT, code), apply(
    (snap) => (snap.exists() ? mergeRemoteMeta(state, snap.data()) : false)
  ), onListenerError));

  unsubscribers.push(onSnapshot(collection(db, ROOT, code, 'days'), apply((snap) => {
    let changed = false;
    snap.docChanges().forEach((change) => {
      if (change.type === 'removed') return;
      if (mergeRemoteDay(state, Number(change.doc.id), change.doc.data())) changed = true;
    });
    return changed;
  }), onListenerError));

  unsubscribers.push(onSnapshot(collection(db, ROOT, code, 'trials'), apply((snap) => {
    let changed = false;
    snap.docChanges().forEach((change) => {
      if (change.type === 'removed') return;
      if (mergeRemoteTrial(state, Number(change.doc.id), change.doc.data())) changed = true;
    });
    return changed;
  }), onListenerError));
}

function onListenerError(error) {
  setStatus(SYNC.LOCAL, describeError(error));
}

/* ----------------------------------------------------------------- write */

/** Called by state.save(); records what changed so only that document flushes. */
export function markDirty(section) {
  if (!section) return;
  dirty.add(section);
  if (status !== SYNC.LIVE) return;
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flushDirty, 400);
}

export async function flushDirty() {
  if (status !== SYNC.LIVE || !db || !code || !dirty.size || !sdk) return;
  const { doc, setDoc } = sdk;
  const sections = [...dirty];
  dirty.clear();

  await Promise.all(sections.map(async (section) => {
    const target = pathForSection(section);
    const payload = payloadForSection(state, section);
    if (!target || !payload) return;
    if (target.kind === 'day' && !dayHasContent(state.days[Number(target.id)])) return;
    const ref = target.kind === 'meta'
      ? doc(db, ROOT, code)
      : doc(db, ROOT, code, target.kind === 'day' ? 'days' : 'trials', target.id);
    try {
      // merge:true so two devices touching different fields of the same day
      // both survive, rather than the later write erasing the earlier one.
      await setDoc(ref, { ...payload, updatedAt: Date.now() }, { merge: true });
    } catch (error) {
      // Put it back: the next flush retries, and the offline cache will have
      // queued it anyway once the connection returns.
      dirty.add(section);
      onListenerError(error);
    }
  }));
}

/**
 * Push everything. Used once when a device that already has a local log
 * connects to a code for the first time, so existing work is not stranded.
 */
export function markAllDirty() {
  dirty.add('meta');
  // Only days that actually hold something. Writing blanks would put empty
  // documents on the server that then merge back over other devices' entries.
  for (let n = 1; n <= TOTAL_DAYS; n++) {
    if (dayHasContent(state.days[n])) dirty.add(`day:${n}`);
  }
  for (let t = 1; t <= TRIAL_DAYS.length; t++) {
    const trial = state.trials[t];
    if (trial && (trial.done || trial.witnesses?.length
      || Object.values(trial.fields || {}).some(Boolean))) dirty.add(`trial:${t}`);
  }
  markDirty('meta');
}

/** Wired by main.js at boot; keeps state.js free of any dependency on this file. */
export function attachDirtyHook(register) {
  register(markDirty);
}
