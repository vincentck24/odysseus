/**
 * mapping.js — state ↔ Firestore documents.
 *
 * Pure, and deliberately free of any Firebase import so the round trip can be
 * tested in Node without reaching for the CDN.
 *
 * The split matters. One document per day means the phone and the laptop
 * editing different days can never collide, and two edits to the same day merge
 * field by field instead of one device overwriting the other's whole log.
 *
 *   protocols/{code}                meta: setup, day29, day30, restDays
 *   protocols/{code}/days/{1..30}   one document per day
 *   protocols/{code}/trials/{1..4}  one per trial
 *
 * Device preferences — theme, reduced motion, the time-travel preview — stay
 * local on purpose. Previewing day 22 on the laptop should not move the phone.
 */

import { TOTAL_DAYS } from './schedule.js';

export const SYNCED_SETTINGS = ['restDays'];

/** Firestore rejects `undefined`; strip it rather than letting a write fail. */
export function sanitize(value) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map(sanitize);
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      out[k] = sanitize(v);
    }
    return out;
  }
  return value;
}

/* ------------------------------------------------------------------ write */

export function toRemoteMeta(state) {
  return sanitize({
    version: state.version,
    setup: state.setup,
    day29: state.day29,
    day30: state.day30,
    settings: Object.fromEntries(SYNCED_SETTINGS.map((k) => [k, state.settings[k]])),
  });
}

export function toRemoteDay(state, n) {
  const d = state.days[n];
  return d ? sanitize(d) : null;
}

export function toRemoteTrial(state, n) {
  const t = state.trials[n];
  return t ? sanitize(t) : null;
}

/**
 * Turns a dirty marker into the document it belongs to, so a change to one day
 * writes one document rather than the whole log.
 */
export function pathForSection(section) {
  if (section === 'meta') return { kind: 'meta' };
  const day = /^day:(\d+)$/.exec(section);
  if (day) return { kind: 'day', id: day[1] };
  const trial = /^trial:(\d+)$/.exec(section);
  if (trial) return { kind: 'trial', id: trial[1] };
  return null;
}

export function payloadForSection(state, section) {
  const target = pathForSection(section);
  if (!target) return null;
  if (target.kind === 'meta') return toRemoteMeta(state);
  if (target.kind === 'day') return toRemoteDay(state, Number(target.id));
  return toRemoteTrial(state, Number(target.id));
}

/* ------------------------------------------------------------------- read */

/**
 * Merges a remote meta document into `state` **in place**. In place is not an
 * implementation detail: every view holds a reference to this same object, so
 * replacing it would leave the whole UI pointing at a stale copy.
 */
export function mergeRemoteMeta(state, data) {
  if (!data) return false;
  if (data.setup) {
    // Capture the nested object first: the spread below replaces `ithaca`
    // wholesale, so merging it afterwards would merge the remote copy into
    // itself and silently drop every domain the remote write did not mention.
    const localIthaca = state.setup.ithaca;
    state.setup = { ...state.setup, ...data.setup };
    state.setup.ithaca = { ...localIthaca, ...(data.setup.ithaca || {}) };
    if (Array.isArray(data.setup.fears)) state.setup.fears = data.setup.fears;
    if (Array.isArray(data.setup.sirens)) state.setup.sirens = data.setup.sirens;
  }
  if (data.day29) state.day29 = { ...state.day29, ...data.day29 };
  if (data.day30) state.day30 = { ...state.day30, ...data.day30 };
  if (data.settings) {
    for (const key of SYNCED_SETTINGS) {
      if (data.settings[key] !== undefined) state.settings[key] = data.settings[key];
    }
  }
  return true;
}

export function mergeRemoteDay(state, n, data) {
  if (!data || n < 1 || n > TOTAL_DAYS) return false;
  const existing = state.days[n];
  state.days[n] = existing ? { ...existing, ...data, day: n } : { ...data, day: n };
  return true;
}

export function mergeRemoteTrial(state, n, data) {
  if (!data) return false;
  const existing = state.trials[n];
  state.trials[n] = existing ? { ...existing, ...data, n } : { ...data, n };
  return true;
}

/* ---------------------------------------------------------------- the code */

/** Four digits, as chosen. Stored and compared as a string so 0042 survives. */
export function normaliseCode(input) {
  const digits = String(input ?? '').replace(/\D/g, '').slice(0, 4);
  return digits.length === 4 ? digits : null;
}

export function randomCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 10000;
  return String(n).padStart(4, '0');
}
