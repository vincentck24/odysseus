/**
 * state.js — the record, and everything derived from it.
 *
 * Two rules shape this file:
 *  1. The log is evidence, so past days do not silently change. Editing a
 *     closed day is possible but stamped (`amendedAt`).
 *  2. Day 30 must be answerable from data. Every aggregate the audit needs is
 *     computed here from what was actually logged, never from recollection.
 */

import { read, write, clear, health, tier, TIER, audio } from './storage.js';
import { DRILLS, TRIALS, DOMAINS } from './content.js';
import {
  TOTAL_DAYS, TRIAL_DAYS, planFor, fullPlan, positionFor, POSITION,
  dayNumberFor, isoDate, dateOfDay, drillFor, daysForDrill, bookFor,
} from './schedule.js';

export const VERSION = 1;

/* --------------------------------------------------------------- defaults */

const emptyDay = (n) => ({
  mast: { rule: '', committedAt: null, held: null },
  pause: { won10: 0, lost10: 0, won90: 0, lost90: 0 },
  noPreamble: false,
  beggar: { done: false, untilAsked: '' },
  dread: { text: '', domain: '', done: false, startedAt: null },
  book: { done: false },
  memo: { recorded: false, listened: false, destroyed: false },
  log: { roomRead: '', polyphemus: '', force: '' },
  drill: { done: false, fields: {} },
  training: { strength: false, zone2: false },
  sirensIntact: null,
  amendedAt: [],
  closedAt: null,
  day: n,
});

const emptyTrial = (n) => ({
  n,
  fields: {},
  witnesses: [],
  negotiation: { fields: {}, lockedAt: null, outcome: {} },
  structure: {},
  after: {},
  gate: {},
  gateName: '',
  review: {},
  done: false,
  completedAt: null,
});

export function blankState() {
  return {
    version: VERSION,
    createdAt: Date.now(),
    setup: {
      ithaca: { work: '', money: '', body: '', family: '', intellectual: '', honestLine: '' },
      fears: Array.from({ length: 10 }, () => ({ text: '', cost: 0 })),
      sirens: Array.from({ length: 3 }, () => ({ temptation: '', binding: '', boundAt: null })),
      baselineRecorded: false,
      completedAt: null,
    },
    days: {},
    trials: Object.fromEntries(TRIALS.map((t) => [t.n, emptyTrial(t.n)])),
    day29: { decisions: [], questions: {} },
    day30: { q1: '', q2: '', q3: '', rules: ['', '', '', '', ''], reRecorded: false, completedAt: null },
    settings: { theme: 'system', restDays: [], reduceMotion: false, timeTravel: null },
    meta: { lastExport: null, lastSaved: null },
  };
}

/* ----------------------------------------------------------- load / save */

function migrate(raw) {
  if (!raw || typeof raw !== 'object') return blankState();
  const base = blankState();
  // Shallow-merge each top-level section so a state written by an older build
  // gains new fields instead of tripping over missing ones.
  const merged = { ...base, ...raw, version: VERSION };
  merged.setup = { ...base.setup, ...(raw.setup || {}) };
  merged.setup.ithaca = { ...base.setup.ithaca, ...(raw.setup?.ithaca || {}) };
  merged.settings = { ...base.settings, ...(raw.settings || {}) };
  merged.meta = { ...base.meta, ...(raw.meta || {}) };
  merged.day29 = { ...base.day29, ...(raw.day29 || {}) };
  merged.day30 = { ...base.day30, ...(raw.day30 || {}) };
  merged.trials = { ...base.trials };
  for (const [k, v] of Object.entries(raw.trials || {})) {
    merged.trials[k] = { ...emptyTrial(Number(k)), ...v };
  }
  merged.days = {};
  for (const [k, v] of Object.entries(raw.days || {})) {
    merged.days[k] = { ...emptyDay(Number(k)), ...v };
  }
  return merged;
}

export const state = migrate(read());
export const storageHealth = health();
export { tier, TIER, audio };

let saveTimer = null;
const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(state);
}

/**
 * The sync layer registers here at boot. Done this way round so that state.js
 * depends on nothing — importing sync.js from here would be a cycle, and the
 * build refuses those.
 */
let dirtyHook = null;
export function registerDirtyHook(fn) {
  dirtyHook = fn;
}

/**
 * Debounced write. Every mutation goes through here; nothing writes directly.
 *
 * `section` names the document that changed ('meta', 'day:16', 'trial:2') so
 * the sync layer can push one document instead of the whole log. `localOnly`
 * is for applying something that came *from* the server — writing it back
 * would be an echo.
 */
export function save(opts = {}) {
  const { immediate = false, localOnly = false, section = 'meta' } =
    typeof opts === 'string' ? { section: opts } : opts;

  state.meta.lastSaved = Date.now();
  emit();
  if (!localOnly && dirtyHook) dirtyHook(section);

  if (saveTimer) clearTimeout(saveTimer);
  if (immediate) return void write(state);
  saveTimer = setTimeout(() => write(state), 250);
}

export function flush() {
  if (saveTimer) clearTimeout(saveTimer);
  write(state);
}

export function resetAll() {
  const fresh = blankState();
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, fresh);
  clear();
  save({ immediate: true });
}

/* ------------------------------------------------------------- accessors */

/**
 * Reading a day must not create one.
 *
 * The heatmap and the voyage strip read all thirty days on every render. When
 * this function materialised them, the log filled with thirty blank days, they
 * were pushed to the server as real documents, and those blanks then merged
 * back over another device's actual entries. So a read hands out a throwaway
 * blank that is never stored; only `setDay` promotes one into the record.
 */
const blanks = new Map();

export function day(n) {
  if (state.days[n]) return state.days[n];
  if (!blanks.has(n)) blanks.set(n, emptyDay(n));
  return blanks.get(n);
}

function mutableDay(n) {
  if (!state.days[n]) {
    state.days[n] = blanks.get(n) || emptyDay(n);
    blanks.delete(n);
  }
  return state.days[n];
}

export function hasDay(n) {
  return Object.prototype.hasOwnProperty.call(state.days, n);
}

/**
 * Whether a day holds anything worth storing. Guards against writing a day
 * that only exists because something looked at it.
 */
export function dayHasContent(d) {
  if (!d) return false;
  return !!(
    d.mast?.rule || d.mast?.committedAt || d.mast?.held !== null
    || d.pause?.won10 || d.pause?.lost10 || d.pause?.won90 || d.pause?.lost90
    || d.noPreamble || d.beggar?.done || d.beggar?.untilAsked
    || d.dread?.text || d.dread?.done || d.book?.done
    || d.memo?.recorded || d.memo?.destroyed
    || d.log?.roomRead || d.log?.polyphemus || d.log?.force
    || d.drill?.done || Object.values(d.drill?.fields || {}).some(Boolean)
    || d.training?.strength || d.training?.zone2
    || d.sirensIntact !== null
  );
}

export function trialState(n) {
  if (!state.trials[n]) state.trials[n] = emptyTrial(n);
  return state.trials[n];
}

/** Today's number, honouring the time-travel setting used for preview. */
export function currentDay() {
  if (state.settings.timeTravel) return state.settings.timeTravel;
  const pos = positionFor(new Date());
  return pos.state === POSITION.DURING ? pos.day : pos.viewDay;
}

export function position() {
  if (state.settings.timeTravel) {
    return { state: POSITION.DURING, day: state.settings.timeTravel, viewDay: state.settings.timeTravel, simulated: true };
  }
  return positionFor(new Date());
}

/**
 * A day is open while it is today. Earlier days are closed — still editable,
 * but the edit is stamped, because a record you can quietly improve is not one.
 */
export function isOpen(n) {
  return n === currentDay();
}

export function amend(n, field) {
  const d = day(n);
  d.amendedAt = d.amendedAt || [];
  d.amendedAt.push({ at: Date.now(), field });
}

/** Single entry point for writing to a day, so amendments are never missed. */
export function setDay(n, mutate, { field = null } = {}) {
  const d = mutableDay(n);
  if (!isOpen(n) && d.closedAt) amend(n, field);
  mutate(d);
  save(`day:${n}`);
}

/** Writing to a trial, routed so it syncs as its own document. */
export function saveTrial(n) {
  save(`trial:${n}`);
}

/* ---------------------------------------------------------- completeness */

/** Layer A, the part that is meant to happen every single day. */
export function constantsStatus(n) {
  const d = day(n);
  const plan = planFor(n, { restDays: state.settings.restDays });
  const pauseLogged = d.pause.won10 + d.pause.lost10 + d.pause.won90 + d.pause.lost90 > 0;
  const items = [
    { id: 'mast', done: !!d.mast.committedAt && d.mast.held !== null, witnessed: false },
    { id: 'pause', done: pauseLogged, witnessed: false },
    { id: 'noPreamble', done: !!d.noPreamble, witnessed: true },
    { id: 'beggar', done: !!d.beggar.done, witnessed: true },
    { id: 'dread', done: !!d.dread.done, witnessed: true },
    { id: 'book', done: plan?.book == null ? null : !!d.book.done, witnessed: false },
    { id: 'memo', done: !!d.memo.destroyed || !!d.memo.recorded, witnessed: false },
    { id: 'log', done: !!(d.log.roomRead || d.log.polyphemus || d.log.force), witnessed: false },
  ];
  const applicable = items.filter((i) => i.done !== null);
  return {
    items,
    done: applicable.filter((i) => i.done).length,
    total: applicable.length,
    complete: applicable.every((i) => i.done),
  };
}

export function drillDone(n) {
  const plan = planFor(n);
  if (!plan?.drill) return null;
  return !!day(n).drill.done;
}

/** Progress on the day, used for the ring and the heatmap. */
export function dayProgress(n) {
  const c = constantsStatus(n);
  const dd = drillDone(n);
  const total = c.total + (dd === null ? 0 : 1);
  const done = c.done + (dd ? 1 : 0);
  return { done, total, ratio: total ? done / total : 0, complete: total > 0 && done === total };
}

/* ------------------------------------------------------------ aggregates */

const loggedDays = () =>
  Object.values(state.days)
    .filter((d) => d.day >= 1 && d.day <= TOTAL_DAYS)
    .sort((a, b) => a.day - b.day);

export function mastStats() {
  const rows = loggedDays().filter((d) => d.mast.committedAt);
  const held = rows.filter((d) => d.mast.held === true).length;
  const broken = rows.filter((d) => d.mast.held === false).length;
  return {
    written: rows.length,
    held,
    broken,
    rate: rows.length ? held / rows.length : 0,
    rules: rows.map((d) => ({ day: d.day, rule: d.mast.rule, held: d.mast.held })),
  };
}

export function pauseStats() {
  let won10 = 0, lost10 = 0, won90 = 0, lost90 = 0;
  const series = [];
  for (const d of loggedDays()) {
    won10 += d.pause.won10; lost10 += d.pause.lost10;
    won90 += d.pause.won90; lost90 += d.pause.lost90;
    const w = d.pause.won10 + d.pause.won90;
    const l = d.pause.lost10 + d.pause.lost90;
    if (w + l > 0) series.push({ day: d.day, won: w, lost: l, rate: w / (w + l) });
  }
  const won = won10 + won90;
  const lost = lost10 + lost90;
  return {
    won, lost, won10, lost10, won90, lost90,
    rate: won + lost ? won / (won + lost) : 0,
    series,
  };
}

export function beggarStats() {
  const rows = loggedDays();
  const done = rows.filter((d) => d.beggar.done);
  let streak = 0;
  for (let n = currentDay(); n >= 1; n--) {
    if (hasDay(n) && day(n).beggar.done) streak++;
    else if (n !== currentDay()) break;
  }
  return {
    count: done.length,
    streak,
    notes: done.filter((d) => d.beggar.untilAsked).map((d) => ({ day: d.day, note: d.beggar.untilAsked })),
  };
}

/**
 * The avoidance corpus. Day 30 question 1 — "which domain generated the most
 * avoidance" — is answered from this, which is the whole reason each small
 * dread is tagged to an Ithaca domain when it is logged.
 */
export function dreadStats() {
  const entries = loggedDays()
    .filter((d) => d.dread.text)
    .map((d) => ({ day: d.day, text: d.dread.text, domain: d.dread.domain, done: d.dread.done }));
  const byDomain = DOMAINS.map((dom) => ({
    ...dom,
    entries: entries.filter((e) => e.domain === dom.id),
  })).map((r) => ({ ...r, count: r.entries.length, faced: r.entries.filter((e) => e.done).length }));
  const untagged = entries.filter((e) => !e.domain).length;
  const ranked = [...byDomain].sort((a, b) => b.count - a.count);
  return {
    entries,
    byDomain,
    untagged,
    total: entries.length,
    faced: entries.filter((e) => e.done).length,
    leader: ranked[0]?.count ? ranked[0] : null,
    decisive: ranked[0]?.count > (ranked[1]?.count ?? 0),
  };
}

export function lineStats() {
  const rows = loggedDays();
  return {
    polyphemus: rows.filter((d) => d.log.polyphemus).map((d) => ({ day: d.day, text: d.log.polyphemus })),
    force: rows.filter((d) => d.log.force).map((d) => ({ day: d.day, text: d.log.force })),
    room: rows.filter((d) => d.log.roomRead).map((d) => ({ day: d.day, text: d.log.roomRead })),
  };
}

export function readingStats() {
  const done = [];
  for (let n = 1; n <= TOTAL_DAYS; n++) {
    const b = bookFor(n, state.settings.restDays);
    if (b !== null && hasDay(n) && day(n).book.done) done.push(b);
  }
  const today = currentDay();
  let expected = 0;
  for (let n = 1; n <= Math.min(today, TOTAL_DAYS); n++) {
    if (bookFor(n, state.settings.restDays) !== null) expected++;
  }
  return { done: done.length, total: 24, books: done, expected, behind: Math.max(0, expected - done.length) };
}

export function drillStats() {
  const rows = [];
  for (let n = 2; n <= 28; n++) {
    const plan = planFor(n);
    if (!plan?.drill) continue;
    rows.push({ day: n, ...plan.drill, done: hasDay(n) && day(n).drill.done });
  }
  const byDrill = DRILLS.map((d) => {
    const runs = rows.filter((r) => r.id === d.id);
    return {
      id: d.id,
      name: d.name,
      witnessed: !!d.witnessed,
      runs: runs.map((r) => ({ day: r.day, pass: r.pass, done: r.done })),
      done: runs.filter((r) => r.done).length,
      scheduled: runs.length,
    };
  });
  const dueRows = rows.filter((r) => r.day <= currentDay());
  return {
    rows,
    byDrill,
    done: rows.filter((r) => r.done).length,
    total: rows.length,
    due: dueRows.length,
    doneDue: dueRows.filter((r) => r.done).length,
    pass1: rows.filter((r) => r.pass === 1 && r.done).length,
    pass2: rows.filter((r) => r.pass === 2 && r.done).length,
  };
}

export function trialStats() {
  return TRIALS.map((t) => {
    const s = trialState(t.n);
    return {
      n: t.n,
      day: t.day,
      name: t.name,
      done: !!s.done,
      witnesses: (s.witnesses || []).filter(Boolean),
      past: currentDay() > t.day,
      today: currentDay() === t.day,
    };
  });
}

/* ------------------------------------------------- the failure-mode watch */

/**
 * Built directly from "How this goes wrong". These are the protocol's own
 * predictions about how it gets quietly abandoned; the app checks them rather
 * than waiting for day 30 to discover it.
 */
export function failureModes() {
  const today = Math.min(currentDay(), TOTAL_DAYS);
  const out = [];

  // 1. Layer B outpacing Layer A.
  let aDone = 0, aTotal = 0;
  for (let n = 1; n <= today; n++) {
    if (!hasDay(n)) { aTotal += constantsStatus(n).total; continue; }
    const c = constantsStatus(n);
    aDone += c.done; aTotal += c.total;
  }
  const ds = drillStats();
  const aRate = aTotal ? aDone / aTotal : 0;
  const bRate = ds.due ? ds.doneDue / ds.due : 0;
  out.push({
    id: 'layerB',
    triggered: ds.due >= 3 && bRate > aRate + 0.15,
    aRate, bRate,
    detail: `Constants ${Math.round(aRate * 100)}% · drills ${Math.round(bRate * 100)}%`,
    advice: 'If a day collapses, drop the drill and keep the constants.',
  });

  // 2. Private items outpacing the ones with witnesses.
  let pDone = 0, pTotal = 0, wDone = 0, wTotal = 0;
  for (let n = 1; n <= today; n++) {
    for (const item of constantsStatus(n).items) {
      if (item.done === null) continue;
      if (item.witnessed) { wTotal++; if (item.done) wDone++; }
      else { pTotal++; if (item.done) pDone++; }
    }
  }
  for (const row of ds.rows.filter((r) => r.day <= today)) {
    const meta = DRILLS.find((d) => d.id === row.id);
    if (meta?.witnessed) { wTotal++; if (row.done) wDone++; }
    else { pTotal++; if (row.done) pDone++; }
  }
  const trialsPast = trialStats().filter((t) => t.past || t.today);
  for (const t of trialsPast) { wTotal++; if (t.done) wDone++; }
  const pRate = pTotal ? pDone / pTotal : 0;
  const wRate = wTotal ? wDone / wTotal : 0;
  out.push({
    id: 'witnesses',
    triggered: wTotal >= 4 && pRate > wRate + 0.15,
    pRate, wRate,
    detail: `Private ${Math.round(pRate * 100)}% · witnessed ${Math.round(wRate * 100)}%`,
    advice: 'Voice memos are comfortable. The toast, the sparring, the disagreement you owe someone — those are the protocol.',
  });

  // 3. The sirens, checked in week two, which is when the doc says they go.
  const checks = loggedDays().filter((d) => d.sirensIntact !== null);
  const broken = checks.filter((d) => d.sirensIntact === false);
  const bound = state.setup.sirens.filter((s) => s.binding).length;
  out.push({
    id: 'sirens',
    triggered: broken.length > 0 || (today >= 8 && bound < 3),
    detail: bound < 3
      ? `${bound} of 3 bindings written`
      : broken.length ? `Reported broken on ${broken.map((d) => `day ${d.day}`).join(', ')}` : 'Holding',
    advice: 'Bind it now or leave it out honestly.',
    dueCheck: today >= 8 && !checks.some((d) => d.day >= 8),
  });

  return out;
}

/** Everything Day 30 needs, gathered so the rules are written against evidence. */
export function auditEvidence() {
  return {
    mast: mastStats(),
    pause: pauseStats(),
    beggar: beggarStats(),
    dread: dreadStats(),
    lines: lineStats(),
    reading: readingStats(),
    drills: drillStats(),
    trials: trialStats(),
    failures: failureModes(),
    daysLogged: loggedDays().length,
  };
}

/* --------------------------------------------------------- setup helpers */

/** The fear inventory's top three — "the top three are the real protocol". */
export function topFears() {
  return state.setup.fears
    .map((f, i) => ({ ...f, i }))
    .filter((f) => f.text.trim())
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 3);
}

export function setupComplete() {
  const s = state.setup;
  const ithacaDone = Object.values(s.ithaca).every((v) => v.trim());
  const fearsDone = s.fears.filter((f) => f.text.trim()).length >= 10;
  const sirensDone = s.sirens.every((x) => x.temptation.trim() && x.binding.trim());
  return { ithacaDone, fearsDone, sirensDone, baseline: !!s.baselineRecorded,
    all: ithacaDone && fearsDone && sirensDone && !!s.baselineRecorded };
}

export { planFor, fullPlan, currentDayPlan };

function currentDayPlan() {
  return planFor(currentDay(), { restDays: state.settings.restDays });
}
