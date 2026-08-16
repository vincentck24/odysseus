/**
 * schedule.js — the load-bearing derivation.
 *
 * Everything the app knows about "what does day N ask of me" comes from here.
 * Pure functions, no DOM, no storage: see test/schedule.test.mjs.
 *
 * Day 1 = Mon 17 Aug 2026. Day 30 = Tue 15 Sep 2026. Day n = start + (n-1).
 */

export const START = { y: 2026, m: 8, d: 17 }; // Mon 17 Aug 2026
export const TOTAL_DAYS = 30;

/** Retest window from the protocol: "the solo trip, 8–18 Oct". */
export const RETEST = { from: { y: 2026, m: 10, d: 8 }, to: { y: 2026, m: 10, d: 18 } };

export const TRIAL_DAYS = [7, 11, 20, 26];

/* ------------------------------------------------------------------ dates */

/**
 * Timezone-proof day serial. Reads the *local* calendar date and re-expresses
 * it in UTC, so arithmetic never drifts across a DST boundary.
 */
export function serial(date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

export function serialOf(parts) {
  return Math.floor(Date.UTC(parts.y, parts.m - 1, parts.d) / 86400000);
}

export function dateOfDay(n) {
  const ms = (serialOf(START) + (n - 1)) * 86400000;
  const d = new Date(ms);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Day number for a given real date. May be <1 (not started) or >30 (finished). */
export function dayNumberFor(date) {
  return serial(date) - serialOf(START) + 1;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(date, { weekday = true, year = false } = {}) {
  const parts = [];
  if (weekday) parts.push(WEEKDAYS[date.getDay()]);
  parts.push(String(date.getDate()));
  parts.push(MONTHS[date.getMonth()]);
  if (year) parts.push(String(date.getFullYear()));
  return parts.join(' ');
}

export function isoDate(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/* -------------------------------------------------------- place and phase */

/**
 * From the protocol's Calendar table. Days 12–28 are the Yerevan stretch;
 * day 12 is the flight out, day 29 is back in Mannheim.
 */
const PHASES = [
  { from: 1, to: 1, place: 'Mannheim', emphasis: 'Setup' },
  { from: 2, to: 7, place: 'Mannheim', emphasis: 'Baseline, self-command' },
  { from: 8, to: 11, place: 'Mannheim', emphasis: 'Mētis, the stuck problems' },
  { from: 12, to: 19, place: 'Yerevan', emphasis: 'Stranger in a foreign house' },
  { from: 20, to: 20, place: 'Yerevan', emphasis: 'Phaeacia — the toast' },
  { from: 21, to: 28, place: 'Yerevan', emphasis: 'Endurance, improvisation, the mountain' },
  { from: 29, to: 29, place: 'Mannheim', emphasis: 'Odysseus Day' },
  { from: 30, to: 30, place: 'Mannheim', emphasis: 'The audit' },
];

export function phaseOf(n) {
  return PHASES.find((p) => n >= p.from && n <= p.to) || null;
}

export const TRAVEL_DAYS = { 12: 'Fly to Yerevan', 29: 'Back in Mannheim' };

/* ------------------------------------------------------------ the drills */

/**
 * "Run in order. Skip on trial days. You'll get through it about twice."
 *
 * Drill days are 2–28 minus the four trial days = 23 slots, which is drills
 * 1–12 then 1–11. Days 1, 29 and 30 have their own programme and take none.
 * Consequence worth surfacing: pass 2 opens on day 16, and drill 12 runs once.
 */
export const DRILL_COUNT = 12;

function drillDays() {
  const days = [];
  for (let n = 2; n <= 28; n++) if (!TRIAL_DAYS.includes(n)) days.push(n);
  return days;
}

const DRILL_BY_DAY = (() => {
  const map = new Map();
  drillDays().forEach((day, i) => {
    map.set(day, { id: (i % DRILL_COUNT) + 1, pass: Math.floor(i / DRILL_COUNT) + 1 });
  });
  return map;
})();

/** Total passes a given drill gets across the month (12 gets only one). */
export const passesFor = (() => {
  const counts = new Map();
  for (const { id } of DRILL_BY_DAY.values()) counts.set(id, (counts.get(id) || 0) + 1);
  return (id) => counts.get(id) || 0;
})();

export function drillFor(n) {
  const hit = DRILL_BY_DAY.get(n);
  if (!hit) return null;
  return { ...hit, ofPasses: passesFor(hit.id) };
}

/** Every day a given drill is scheduled, e.g. for "your pass 1 answer was…". */
export function daysForDrill(id) {
  return [...DRILL_BY_DAY.entries()].filter(([, v]) => v.id === id).map(([day]) => day);
}

/* ----------------------------------------------------------- the reading */

/**
 * 24 books, four rest days. The protocol's blocks are 2–7 → 1–6, 8–14 → 7–12,
 * 15–21 → 13–18, 22–28 → 19–24. Three of those blocks have a spare day, and
 * the natural place for it is the trial that already falls inside the block.
 * Day 1 is the fourth rest day. Day 7's block has no slack, so it keeps a book.
 */
const READING_BLOCKS = [
  { from: 2, to: 7, books: [1, 2, 3, 4, 5, 6], rest: [] },
  { from: 8, to: 14, books: [7, 8, 9, 10, 11, 12], rest: [11] },
  { from: 15, to: 21, books: [13, 14, 15, 16, 17, 18], rest: [20] },
  { from: 22, to: 28, books: [19, 20, 21, 22, 23, 24], rest: [26] },
];

const BASE_READING = (() => {
  const map = new Map();
  for (const block of READING_BLOCKS) {
    let i = 0;
    for (let day = block.from; day <= block.to; day++) {
      if (block.rest.includes(day)) map.set(day, null);
      else map.set(day, block.books[i++]);
    }
  }
  return map;
})();

/**
 * Today's book. `restDays` are extra days the user marked as rest after the
 * fact; when set, remaining books reflow across the remaining days rather than
 * silently accruing debt.
 */
export function bookFor(n, restDays = []) {
  if (!restDays.length) return BASE_READING.get(n) ?? null;
  const extra = new Set(restDays);
  let book = 0;
  for (let day = 2; day <= 28; day++) {
    const scheduled = BASE_READING.get(day);
    if (scheduled === null || extra.has(day)) {
      if (day === n) return null;
      continue;
    }
    book++;
    if (day === n) return book > 24 ? null : book;
  }
  return null;
}

export function readingBlockFor(n) {
  return READING_BLOCKS.find((b) => n >= b.from && n <= b.to) || null;
}

/* ------------------------------------------------------------ voice memo */

/**
 * "One unscripted minute… From Day 8, alternate with Armenian."
 * Days 1–7 native; from day 8 alternating, Armenian first — front-loaded
 * because the toast on day 20 is in Armenian.
 */
export function memoLanguageFor(n) {
  if (n < 8) return 'native';
  return (n - 8) % 2 === 0 ? 'armenian' : 'native';
}

/* ---------------------------------------------------------- day assembly */

export const DAY_KIND = {
  SETUP: 'setup',
  TRIAL: 'trial',
  ODYSSEUS: 'odysseus',
  AUDIT: 'audit',
  STANDARD: 'standard',
};

export function kindOf(n) {
  if (n === 1) return DAY_KIND.SETUP;
  if (TRIAL_DAYS.includes(n)) return DAY_KIND.TRIAL;
  if (n === 29) return DAY_KIND.ODYSSEUS;
  if (n === 30) return DAY_KIND.AUDIT;
  return DAY_KIND.STANDARD;
}

export function trialNumberFor(n) {
  const i = TRIAL_DAYS.indexOf(n);
  return i === -1 ? null : i + 1;
}

/** Everything the UI needs for one day, in one object. */
export function planFor(n, { restDays = [] } = {}) {
  if (n < 1 || n > TOTAL_DAYS) return null;
  const phase = phaseOf(n);
  return {
    day: n,
    date: dateOfDay(n),
    iso: isoDate(dateOfDay(n)),
    label: formatDate(dateOfDay(n)),
    place: phase.place,
    emphasis: phase.emphasis,
    kind: kindOf(n),
    trial: trialNumberFor(n),
    drill: drillFor(n),
    book: bookFor(n, restDays),
    memoLanguage: memoLanguageFor(n),
    travel: TRAVEL_DAYS[n] || null,
    week: Math.floor((n - 1) / 7) + 1,
  };
}

/** The whole month, for the journey ring and the evidence dashboard. */
export function fullPlan(opts = {}) {
  return Array.from({ length: TOTAL_DAYS }, (_, i) => planFor(i + 1, opts));
}

/* -------------------------------------------------------------- position */

export const POSITION = { BEFORE: 'before', DURING: 'during', AFTER: 'after' };

/**
 * Where the user is relative to the protocol right now. Before day 1 the setup
 * is already open, so it can be done the night before.
 */
export function positionFor(date = new Date()) {
  const n = dayNumberFor(date);
  if (n < 1) {
    return {
      state: POSITION.BEFORE,
      day: null,
      daysUntil: 1 - n,
      viewDay: 1,
    };
  }
  if (n > TOTAL_DAYS) {
    const retestFrom = serialOf(RETEST.from) - serial(date);
    const retestTo = serialOf(RETEST.to) - serial(date);
    return {
      state: POSITION.AFTER,
      day: null,
      viewDay: TOTAL_DAYS,
      daysSince: n - TOTAL_DAYS,
      retest:
        retestTo < 0 ? 'past' : retestFrom > 0 ? { in: retestFrom } : { open: true },
    };
  }
  return { state: POSITION.DURING, day: n, viewDay: n };
}
