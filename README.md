# The Odysseus Protocol

A companion app for a thirty-day protocol running **Mon 17 Aug 2026 (Day 1) → Tue 15 Sep 2026 (Day 30)**.

Not a rendering of the document — the instrument that runs it. It knows which
drill each day carries, which book, which trial, and it counts what actually
happened so that Day 30 argues from evidence rather than memory.

> Do not optimize for appearing clever. Optimize for achieving the objective.

## Running it

```
node build.js          # src/ → docs/index.html, one self-contained file
node --test test/schedule.test.mjs
```

Then open `docs/index.html` directly, or serve `docs/` over HTTP. There are no
dependencies, no install step, and no lockfile. The built file is committed, so
a fresh clone works immediately.

`build.js` concatenates the ES modules in dependency order and strips their
import/export keywords. That is only safe while every top-level name is unique
across modules, so the build fails loudly on a collision rather than emitting
something subtly wrong.

## What it holds

**Layer A — the constants.** All eight, every day: the mast rule (write it in
the morning, mark it held or broken at night), the 10-second and 90-second
timers with win/loss tallies, no preamble, the beggar, the small dread on a
ten-minute clock, the reading, the voice memo, and the seven-line log.

**Layer B — the rotating drill.** Days 2–28 minus the four trial days is 23
slots, which runs the roster of twelve through once and then eleven of them
again. Pass 2 opens on day 16 and shows what you wrote on pass 1 beside the
blank, because the second pass is the one that counts. Crisis rehearsal runs
only once, on day 15, and its card says so.

**Layer C — the trials.** Sealed until their date, each recording witnesses by
name. Trial 2 locks the negotiation terms once you mark it started. Trial 3 has
a no-notes mode that blanks the words and leaves the four beats. Trial 4 will
not let you leave without checking the weather and telling a named person your
route.

**The evidence.** Every small dread is tagged to one of the five Ithaca domains,
so "which domain generated the most avoidance" is answered by counting rather
than by recalling. The force lines and Polyphemus lines accumulate into the two
lists Day 30 needs. A failure-mode watch checks the protocol's own predictions
as they happen — drills outpacing constants, private items outpacing witnessed
ones, and the sirens in week two.

## Your data

Everything lives in this browser: the log in `localStorage`, the recordings in
IndexedDB. Nothing is uploaded and the app makes no network requests.

Storage is **per-site**. If you open the app from two different addresses, they
keep two separate logs. Pick one and stay on it for the thirty days.

Settings reports whether storage is actually persisting, and says plainly when
it is not. Export to JSON regularly — the whole log is one cleared cache away
from gone, and the app will start nagging after a week without a backup.

The daily voice memo is genuinely deleted after one playback, as specified. The
Day 1 and Day 30 baselines are kept and played side by side in the audit.

There is no service worker. The page is a single file, so it works from `file://`
and stays in the browser cache, but if you want guaranteed offline access
(Yerevan, days 12–28), save `docs/index.html` to the device.

## Keyboard

`j` / `k` next and previous day · `t` today · `g` voyage · `e` evidence ·
`/` or `⌘K` search · `Esc` close.

## One note on the source document

The Architecture section describes Layer A as "six things that happen every
single day"; the table beneath it lists eight. The table is treated as
operative. The app groups the reading, the memo and the log apart from
constants 1–5 so the "six" reading still holds.
