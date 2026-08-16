import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  START, TOTAL_DAYS, TRIAL_DAYS, DRILL_COUNT,
  dateOfDay, dayNumberFor, formatDate, isoDate,
  phaseOf, drillFor, daysForDrill, passesFor, bookFor,
  memoLanguageFor, kindOf, trialNumberFor, planFor, fullPlan,
  positionFor, POSITION, DAY_KIND,
} from '../src/js/schedule.js';
import { DRILLS, TRIALS, BOOKS, CONSTANTS } from '../src/js/content.js';

const at = (y, m, d) => new Date(y, m - 1, d);

test('day 1 is Mon 17 Aug 2026 and day 30 is Tue 15 Sep 2026', () => {
  assert.equal(isoDate(dateOfDay(1)), '2026-08-17');
  assert.equal(formatDate(dateOfDay(1)), 'Mon 17 Aug');
  assert.equal(isoDate(dateOfDay(30)), '2026-09-15');
  assert.equal(formatDate(dateOfDay(30)), 'Tue 15 Sep');
  assert.equal(START.y, 2026);
});

test('every dated claim in the protocol lands on the weekday it says', () => {
  const stated = {
    1: 'Mon 17 Aug',
    7: 'Sun 23 Aug',   // Trial 1
    8: 'Mon 24 Aug',
    11: 'Thu 27 Aug',  // Trial 2
    12: 'Fri 28 Aug',  // Yerevan
    19: 'Fri 4 Sep',
    20: 'Sat 5 Sep',   // Trial 3
    26: 'Fri 11 Sep',  // Trial 4
    28: 'Sun 13 Sep',
    29: 'Mon 14 Sep',
    30: 'Tue 15 Sep',
  };
  for (const [day, label] of Object.entries(stated)) {
    assert.equal(formatDate(dateOfDay(Number(day))), label, `day ${day}`);
  }
});

test('dayNumberFor inverts dateOfDay across the whole month', () => {
  for (let n = 1; n <= TOTAL_DAYS; n++) {
    assert.equal(dayNumberFor(dateOfDay(n)), n);
  }
});

test('location and emphasis follow the calendar table', () => {
  const expected = [
    [1, 'Mannheim', 'Setup'],
    [2, 'Mannheim', 'Baseline, self-command'],
    [7, 'Mannheim', 'Baseline, self-command'],
    [8, 'Mannheim', 'Mētis, the stuck problems'],
    [11, 'Mannheim', 'Mētis, the stuck problems'],
    [12, 'Yerevan', 'Stranger in a foreign house'],
    [19, 'Yerevan', 'Stranger in a foreign house'],
    [20, 'Yerevan', 'Phaeacia — the toast'],
    [21, 'Yerevan', 'Endurance, improvisation, the mountain'],
    [28, 'Yerevan', 'Endurance, improvisation, the mountain'],
    [29, 'Mannheim', 'Odysseus Day'],
    [30, 'Mannheim', 'The audit'],
  ];
  for (const [day, place, emphasis] of expected) {
    assert.equal(phaseOf(day).place, place, `day ${day} place`);
    assert.equal(phaseOf(day).emphasis, emphasis, `day ${day} emphasis`);
  }
});

test('drills run in order, skip trial days, and get through the roster twice', () => {
  // The table from the plan, asserted literally.
  const expected = {
    2: [1, 1], 3: [2, 1], 4: [3, 1], 5: [4, 1], 6: [5, 1],
    8: [6, 1], 9: [7, 1], 10: [8, 1],
    12: [9, 1], 13: [10, 1], 14: [11, 1], 15: [12, 1],
    16: [1, 2], 17: [2, 2], 18: [3, 2], 19: [4, 2],
    21: [5, 2], 22: [6, 2], 23: [7, 2], 24: [8, 2], 25: [9, 2],
    27: [10, 2], 28: [11, 2],
  };
  for (const [day, [id, pass]] of Object.entries(expected)) {
    const got = drillFor(Number(day));
    assert.ok(got, `day ${day} should have a drill`);
    assert.equal(got.id, id, `day ${day} drill id`);
    assert.equal(got.pass, pass, `day ${day} drill pass`);
  }
  assert.equal(Object.keys(expected).length, 23, '23 drill days');
});

test('days 1, 29, 30 and every trial day carry no drill', () => {
  for (const day of [1, 29, 30, ...TRIAL_DAYS]) {
    assert.equal(drillFor(day), null, `day ${day}`);
  }
});

test('drills 1-11 run twice, drill 12 runs once', () => {
  for (let id = 1; id <= 11; id++) {
    assert.equal(passesFor(id), 2, `drill ${id}`);
    assert.equal(daysForDrill(id).length, 2);
  }
  assert.equal(passesFor(12), 1, 'crisis rehearsal runs once');
  assert.deepEqual(daysForDrill(12), [15]);
});

test('the two Yerevan-flavoured drills land in Yerevan', () => {
  // The protocol says improvisation is "trivially easy to arrange" there, and
  // crisis rehearsal offers "phone gone in Yerevan" as its first scenario.
  assert.equal(phaseOf(daysForDrill(11)[0]).place, 'Yerevan');
  assert.equal(phaseOf(daysForDrill(12)[0]).place, 'Yerevan');
});

test('reading: 24 books across days 2-28 with three rest days', () => {
  const seen = [];
  const rest = [];
  for (let n = 2; n <= 28; n++) {
    const b = bookFor(n);
    if (b === null) rest.push(n);
    else seen.push(b);
  }
  assert.deepEqual(seen, Array.from({ length: 24 }, (_, i) => i + 1));
  assert.deepEqual(rest, [11, 20, 26], 'rest days fall on trials 2, 3 and 4');
  assert.equal(bookFor(1), null, 'day 1 is setup — the fourth rest day');
});

test('reading block endpoints match the protocol reading map', () => {
  assert.equal(bookFor(7), 6);   // days 2-7  -> books 1-6
  assert.equal(bookFor(14), 12); // days 8-14 -> books 7-12
  assert.equal(bookFor(21), 18); // days 15-21 -> books 13-18
  assert.equal(bookFor(28), 24); // days 22-28 -> books 19-24
});

test('extra rest days reflow the remaining books instead of losing them', () => {
  const withRest = [];
  for (let n = 2; n <= 28; n++) {
    const b = bookFor(n, [3, 4]);
    if (b !== null) withRest.push(b);
  }
  // Two days given up means two books fall off the far end, not out of the middle.
  assert.deepEqual(withRest, Array.from({ length: 22 }, (_, i) => i + 1));
  assert.equal(bookFor(3, [3, 4]), null);
  assert.equal(bookFor(5, [3, 4]), 2, 'day 5 picks up where day 2 left off');
});

test('voice memo alternates from day 8, Armenian first', () => {
  for (let n = 1; n <= 7; n++) assert.equal(memoLanguageFor(n), 'native', `day ${n}`);
  assert.equal(memoLanguageFor(8), 'armenian');
  assert.equal(memoLanguageFor(9), 'native');
  assert.equal(memoLanguageFor(10), 'armenian');
  assert.equal(memoLanguageFor(20), 'armenian', 'toast day rehearses in Armenian');
});

test('day kinds and trial numbering', () => {
  assert.equal(kindOf(1), DAY_KIND.SETUP);
  assert.equal(kindOf(29), DAY_KIND.ODYSSEUS);
  assert.equal(kindOf(30), DAY_KIND.AUDIT);
  assert.equal(kindOf(5), DAY_KIND.STANDARD);
  TRIAL_DAYS.forEach((day, i) => {
    assert.equal(kindOf(day), DAY_KIND.TRIAL);
    assert.equal(trialNumberFor(day), i + 1);
  });
  assert.equal(trialNumberFor(5), null);
});

test('planFor assembles a coherent day and refuses out-of-range', () => {
  const d20 = planFor(20);
  assert.equal(d20.place, 'Yerevan');
  assert.equal(d20.trial, 3);
  assert.equal(d20.drill, null);
  assert.equal(d20.book, null);
  assert.equal(d20.label, 'Sat 5 Sep');

  const d16 = planFor(16);
  assert.equal(d16.drill.id, 1);
  assert.equal(d16.drill.pass, 2);
  assert.equal(d16.book, 14);

  assert.equal(planFor(0), null);
  assert.equal(planFor(31), null);
  assert.equal(fullPlan().length, 30);
});

test('day 12 is flagged as the flight, so trial 2 lands before it', () => {
  assert.equal(planFor(12).travel, 'Fly to Yerevan');
  assert.ok(TRIALS.find((t) => t.n === 2).day < 12);
});

test('position: before, during and after the protocol', () => {
  const before = positionFor(at(2026, 8, 16));
  assert.equal(before.state, POSITION.BEFORE);
  assert.equal(before.daysUntil, 1);
  assert.equal(before.viewDay, 1, 'setup is reachable the night before');

  const during = positionFor(at(2026, 9, 5));
  assert.equal(during.state, POSITION.DURING);
  assert.equal(during.day, 20);

  const after = positionFor(at(2026, 9, 20));
  assert.equal(after.state, POSITION.AFTER);
  assert.deepEqual(after.retest, { in: 18 });

  assert.deepEqual(positionFor(at(2026, 10, 10)).retest, { open: true });
  assert.equal(positionFor(at(2026, 11, 1)).retest, 'past');
});

test('content is complete and consistent with the schedule', () => {
  assert.equal(DRILLS.length, DRILL_COUNT);
  assert.deepEqual(DRILLS.map((d) => d.id), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.equal(BOOKS.length, 24);
  assert.equal(CONSTANTS.length, 8, 'the Layer A table lists eight, not six');
  assert.deepEqual(TRIALS.map((t) => t.day), TRIAL_DAYS);
  assert.ok(DRILLS.find((d) => d.id === 3).warning.includes('Never a patient'));
  for (const d of DRILLS) assert.ok(d.fields.length > 0, `drill ${d.id} needs fields`);
});
