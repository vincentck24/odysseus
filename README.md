# The Odysseus Protocol

A companion app for a thirty-day protocol running **Mon 17 Aug 2026 (Day 1) → Tue 15 Sep 2026 (Day 30)**.

Not a rendering of the document — the instrument that runs it. It knows which
drill each day carries, which book, which trial, and it counts what actually
happened so that Day 30 argues from evidence rather than memory.

> Do not optimize for appearing clever. Optimize for achieving the objective.

Runs on **GitHub Pages**, with **Firebase** holding the log.

## Running it

```
node build.js                    # src/ -> docs/
node --test "test/*.test.mjs"
python3 -m http.server -d docs 8901
```

No dependencies and no install step: the Firebase SDK is vendored in
`src/vendor/`, so there is nothing to fetch at build time or at runtime.
GitHub Actions builds `docs/` and deploys it on every push — set
**Settings -> Pages -> Source: GitHub Actions** once.

`build.js` concatenates the ES modules in dependency order and strips their
import/export keywords. That is only safe while every top-level name is unique
across modules, so the build fails loudly on a collision rather than emitting
something subtly wrong. It also asserts the built page is a complete document
with a charset — Pages serves the file bare, and an undeclared encoding turns
every `Frühbesprechung` in the log into mojibake.

## Setting up Firebase

Once, in the console, then never again:

1. **Add project** — call it `odysseus-protocol`.
2. **Build -> Firestore Database -> Create** — production mode, region `eur3`.
3. **Build -> Authentication -> Sign-in method -> Anonymous -> Enable.**
4. **Firestore -> Rules** — paste `firestore.rules` from this repo, Publish.
5. **Authentication -> Settings -> Authorized domains** — add `vincentck24.github.io`.
6. **Project settings -> Your apps -> Web** — copy the `firebaseConfig` block.

Step 6 goes either into `src/firebase-config.js` (committed, so every future
device works with no setup) or straight into the app's setup screen, which
stores it on that device and connects immediately.

## The code, and what it does not protect

One four-digit code, entered once per device and remembered. The same code on
your phone and your laptop opens the same log; that is the whole mechanism.

Be clear-eyed about the trade: **the code is the only lock.** Anonymous sign-in
satisfies "must be signed in", but it does not identify you, so anyone who
guesses your four digits reads everything — and there are only ten thousand of
them. `firestore.rules` denies `list`, which stops the collection being
enumerated wholesale and forces one blind guess at a time, but it does not
change the arithmetic. Treat the code as being exactly as sensitive as the log.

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

The log lives in Firestore under `protocols/{code}`, with **one document per
day** — so the phone and the laptop editing different days can never collide,
and two edits to the same day merge field by field instead of one device
overwriting the other's whole entry.

`localStorage` is kept as a mirror, and Firestore's own persistent cache queues
writes made offline and drains them on reconnect. A day logged in a Yerevan flat
with no signal is not a day lost.

Device preferences — theme, reduced motion, the time-travel preview — stay
local on purpose. Previewing day 22 on the laptop should not move the phone.

**Recordings never leave the device.** They are too large for a Firestore
document, so they stay in IndexedDB: the Day 1 and Day 30 baselines live on
whichever device recorded them, and the daily memo is genuinely deleted after
one playback, as specified. Export from Settings if you want them elsewhere.

Export to JSON anyway. The app nags after a week without a backup.

## Offline

Installable as a PWA — add it to your home screen and it opens like an app. The
service worker pre-caches the page, the icon, and the vendored Firebase SDK, so
a cold start with no connection still reaches the log rather than a blank page.
The SDK is also loaded dynamically rather than as a static import, so if it ever
fails to load the app falls back to local storage instead of failing to boot.

## Refreshing the vendored SDK

`src/vendor/*.js` are untouched upstream files:

```
for f in firebase-app.js firebase-auth.js firebase-firestore.js; do
  curl -sSo "src/vendor/$f" "https://www.gstatic.com/firebasejs/11.6.1/$f"
done
```

Upstream's auth and firestore bundles reference `firebase-app.js` by absolute
gstatic URL; `build.js` rewrites that to a relative path when copying, and fails
the build if it cannot.

## Keyboard

`j` / `k` next and previous day · `t` today · `g` voyage · `e` evidence ·
`/` or `⌘K` search · `Esc` close.

## One note on the source document

The Architecture section describes Layer A as "six things that happen every
single day"; the table beneath it lists eight. The table is treated as
operative. The app groups the reading, the memo and the log apart from
constants 1–5 so the "six" reading still holds.
