import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitize, toRemoteMeta, toRemoteDay, toRemoteTrial, pathForSection,
  payloadForSection, mergeRemoteMeta, mergeRemoteDay, mergeRemoteTrial,
  normaliseCode, SYNCED_SETTINGS,
} from '../src/js/mapping.js';
import { parsePastedConfig, configLooksReal } from '../src/firebase-config.js';

/** A state shaped like the real one, without importing state.js (which needs a DOM). */
function fixture() {
  return {
    version: 1,
    setup: {
      ithaca: { work: 'a', money: '', body: '', family: '', intellectual: '', honestLine: '' },
      fears: [{ text: 'the email', cost: 7 }],
      sirens: [{ temptation: 'phone', binding: 'kitchen', boundAt: 1 }],
      baselineRecorded: false,
      completedAt: null,
    },
    days: {},
    trials: {},
    day29: { decisions: [], questions: {} },
    day30: { q1: '', q2: '', q3: '', rules: ['', '', '', '', ''], reRecorded: false, completedAt: null },
    settings: { theme: 'dark', restDays: [11], reduceMotion: false, timeTravel: 16 },
    meta: { lastExport: null, lastSaved: null },
  };
}

test('sanitize strips undefined, which Firestore rejects outright', () => {
  const out = sanitize({ a: 1, b: undefined, c: { d: undefined, e: 2 }, f: [1, undefined] });
  assert.deepEqual(out, { a: 1, c: { e: 2 }, f: [1, null] });
  assert.equal(JSON.stringify(out).includes('undefined'), false);
});

test('meta carries the log but not device preferences', () => {
  const meta = toRemoteMeta(fixture());
  assert.equal(meta.setup.ithaca.work, 'a');
  assert.deepEqual(meta.settings.restDays, [11]);
  // Previewing day 16 on the laptop must not move the phone.
  assert.equal(meta.settings.timeTravel, undefined);
  assert.equal(meta.settings.theme, undefined);
  assert.deepEqual(Object.keys(meta.settings), SYNCED_SETTINGS);
});

test('sections map to the document they belong to', () => {
  assert.deepEqual(pathForSection('meta'), { kind: 'meta' });
  assert.deepEqual(pathForSection('day:16'), { kind: 'day', id: '16' });
  assert.deepEqual(pathForSection('trial:2'), { kind: 'trial', id: '2' });
  assert.equal(pathForSection('nonsense'), null);
});

test('payloadForSection writes one document, not the whole log', () => {
  const s = fixture();
  s.days[16] = { day: 16, mast: { rule: 'no interrupting', held: true }, log: {} };
  s.trials[2] = { n: 2, done: true, witnesses: ['R'] };

  const dayDoc = payloadForSection(s, 'day:16');
  assert.equal(dayDoc.mast.rule, 'no interrupting');
  assert.equal(dayDoc.day, 16);
  assert.equal(dayDoc.setup, undefined, 'a day document must not carry setup');

  assert.equal(payloadForSection(s, 'trial:2').witnesses[0], 'R');
  assert.equal(payloadForSection(s, 'day:17'), null, 'an untouched day has nothing to write');
});

test('a remote day merges in without dropping fields it does not mention', () => {
  const s = fixture();
  s.days[5] = { day: 5, mast: { rule: 'local', held: null }, beggar: { done: true } };
  mergeRemoteDay(s, 5, { mast: { rule: 'remote', held: true } });
  assert.equal(s.days[5].mast.rule, 'remote');
  assert.equal(s.days[5].beggar.done, true, 'untouched local field survives');
  assert.equal(s.days[5].day, 5);
});

test('merges refuse days outside the protocol', () => {
  const s = fixture();
  assert.equal(mergeRemoteDay(s, 0, { x: 1 }), false);
  assert.equal(mergeRemoteDay(s, 31, { x: 1 }), false);
  assert.equal(mergeRemoteDay(s, 5, null), false);
});

test('remote meta never overwrites this device theme or preview', () => {
  const s = fixture();
  mergeRemoteMeta(s, {
    setup: { ithaca: { money: 'remote money' } },
    settings: { restDays: [3, 4], theme: 'light', timeTravel: 2 },
    day30: { q1: 'body' },
  });
  assert.equal(s.setup.ithaca.money, 'remote money');
  assert.equal(s.setup.ithaca.work, 'a', 'other Ithaca domains survive');
  assert.deepEqual(s.settings.restDays, [3, 4]);
  assert.equal(s.settings.theme, 'dark', 'theme is per device');
  assert.equal(s.settings.timeTravel, 16, 'preview is per device');
  assert.equal(s.day30.q1, 'body');
  assert.equal(s.day30.rules.length, 5, 'unmentioned day30 fields survive');
});

test('a full round trip through a document preserves the day', () => {
  const s = fixture();
  s.days[20] = {
    day: 20, mast: { rule: 'r', committedAt: 1, held: false },
    pause: { won10: 2, lost10: 1, won90: 0, lost90: 0 },
    log: { roomRead: 'x', polyphemus: 'y', force: 'z' },
    dread: { text: 'call', domain: 'work', done: true, startedAt: null },
  };
  const wire = JSON.parse(JSON.stringify(toRemoteDay(s, 20)));
  const fresh = fixture();
  mergeRemoteDay(fresh, 20, wire);
  assert.deepEqual(fresh.days[20], s.days[20]);
});

test('trials round trip and keep their number', () => {
  const s = fixture();
  s.trials[3] = { n: 3, done: true, structure: { situation: 'ward' }, witnesses: ['A', 'B'] };
  const wire = JSON.parse(JSON.stringify(toRemoteTrial(s, 3)));
  const fresh = fixture();
  mergeRemoteTrial(fresh, 3, wire);
  assert.deepEqual(fresh.trials[3], s.trials[3]);
});

test('the code is four digits, and a leading zero survives', () => {
  assert.equal(normaliseCode('0042'), '0042');
  assert.equal(normaliseCode(' 12 34 '), '1234');
  assert.equal(normaliseCode('12'), null);
  assert.equal(normaliseCode('abcd'), null);
  assert.equal(normaliseCode(null), null);
  assert.equal(normaliseCode('123456'), '1234');
});

test('the pasted Firebase config is understood in the shapes people paste', () => {
  const real = {
    apiKey: 'AIza-example', authDomain: 'x.firebaseapp.com', projectId: 'x',
    storageBucket: 'x.appspot.com', messagingSenderId: '1', appId: '1:1:web:1',
  };
  // Exactly what the console shows.
  const js = `const firebaseConfig = {
  apiKey: "AIza-example",
  authDomain: "x.firebaseapp.com",
  projectId: "x",
  storageBucket: "x.appspot.com",
  messagingSenderId: "1",
  appId: "1:1:web:1"
};`;
  assert.deepEqual(parsePastedConfig(js), real);
  assert.deepEqual(parsePastedConfig(JSON.stringify(real)), real);
  assert.deepEqual(parsePastedConfig("{ apiKey: 'AIza-example', projectId: 'x', appId: '1:1:web:1' }"), {
    apiKey: 'AIza-example', projectId: 'x', appId: '1:1:web:1',
  });
  assert.equal(parsePastedConfig('not a config'), null);
  assert.equal(parsePastedConfig(''), null);
  // Missing the fields that matter is a rejection, not a half-working connect.
  assert.equal(parsePastedConfig('{ "apiKey": "only" }'), null);
});

test('configLooksReal keeps the placeholder from being treated as set up', () => {
  assert.equal(configLooksReal({ apiKey: '', projectId: '', appId: '' }), false);
  assert.equal(configLooksReal({ apiKey: 'a', projectId: 'b', appId: 'c' }), true);
});
