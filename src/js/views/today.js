/**
 * views/today.js — the daily driver.
 *
 * Ordered the way the day is actually lived: the mast in the morning, the
 * things that happen in the room, then the record at night. Everything on this
 * screen is either binary or two sentences, because a log that takes longer
 * than five minutes stops being a log.
 */

import {
  el, svg, field, textInput, textArea, checkbox, binary, tally,
  countdown, toast, ICONS, vibrate, fmtClock,
} from '../ui.js';
import {
  state, day, setDay, isOpen, currentDay, position, constantsStatus,
  dayProgress, setupComplete, topFears, save, trialState,
} from '../state.js';
import {
  planFor, fullPlan, TOTAL_DAYS, formatDate, POSITION, dateOfDay,
} from '../schedule.js';
import {
  CONSTANTS, DOMAINS, DRILLS, TRIALS, LOG_FIELDS, BOOKS, ONE_RULE, EXISTING_TRAINING,
} from '../content.js';
import { recorder, memoId, BASELINE_ID } from '../audio.js';

/* --------------------------------------------------------------- day head */

export function dayHead(ctx) {
  const n = ctx.viewDay;
  const plan = planFor(n, { restDays: state.settings.restDays });
  const today = currentDay();

  const strip = el('div.voyage', { role: 'group', 'aria-label': 'The thirty days' });
  for (const p of fullPlan({ restDays: state.settings.restDays })) {
    const prog = dayProgress(p.day);
    strip.append(el('button.voyage-tick', {
      type: 'button',
      title: `Day ${p.day} · ${formatDate(p.date)} · ${p.place}`,
      'aria-label': `Day ${p.day}, ${formatDate(p.date)}`,
      dataset: {
        place: p.place,
        kind: p.kind,
        done: String(prog.complete),
        // Two different facts, and the strip has to show both. `today` is the
        // real calendar day and never moves; `viewing` is the day on screen.
        // Without the second, the strip looks identical on every day and
        // navigating appears to do nothing at all.
        today: String(p.day === today),
        viewing: String(p.day === n),
      },
      onclick: () => ctx.goDay(p.day),
    }));
  }

  const step = (delta) => el('button.icon-btn', {
    type: 'button',
    'aria-label': delta < 0 ? 'Previous day' : 'Next day',
    disabled: n + delta < 1 || n + delta > TOTAL_DAYS,
    onclick: () => ctx.goDay(n + delta),
  }, delta < 0 ? ICONS.prev() : ICONS.next());

  return el('header.dayhead', {}, [
    el('div.dayhead-top', {}, [
      el('span.day-index', {}, [`Day ${n}`, el('small', { text: ` / ${TOTAL_DAYS}` })]),
      el('span.dayhead-date', { text: formatDate(plan.date, { year: false }) }),
      el(`span.badge.badge--${plan.place === 'Yerevan' ? 'away' : 'home'}`, { text: plan.place }),
      plan.travel ? el('span.badge.badge--bronze', { text: plan.travel }) : null,
      el('span.dayhead-nav', {}, [
        n !== today ? el('button.btn.btn--sm.btn--ghost', {
          text: 'Today', onclick: () => ctx.goDay(today),
        }) : null,
        step(-1), step(1),
      ]),
    ]),
    el('div.dayhead-emphasis', { text: plan.emphasis }),
    strip,
  ]);
}

/* ------------------------------------------------------------- the notes */

function closedNotice(n) {
  const d = day(n);
  const amended = d.amendedAt?.length || 0;
  return el('div.panel.panel--quiet.small.muted', {}, [
    el('div.row', {}, [
      el('span', { text: n < currentDay() ? 'This day is closed.' : 'This day has not started.' }),
    ]),
    el('span.tiny.faint', {
      text: n < currentDay()
        ? `Editing it now is recorded as an amendment${amended ? ` — ${amended} so far` : ''}. The record is the evidence; leave it as it was.`
        : 'You can read it, but filling it in ahead of time is not training.',
    }),
  ]);
}

/* ------------------------------------------------------------------ mast */

function mastCard(n, ctx) {
  const d = day(n);
  const committed = !!d.mast.committedAt;

  if (!committed) {
    let draft = d.mast.rule;
    const input = textArea({
      value: draft,
      rows: 2,
      placeholder: 'I do not interrupt in the Frühbesprechung.',
      onInput: (v) => { draft = v; commit.disabled = !v.trim(); },
    });
    const commit = el('button.btn.btn--primary', {
      text: 'Bind it',
      disabled: !draft.trim(),
      onclick: () => {
        setDay(n, (x) => { x.mast.rule = draft.trim(); x.mast.committedAt = Date.now(); }, { field: 'mast' });
        vibrate([14, 50, 14]);
        ctx.rerender();
        toast('Bound for the day.', 'good');
      },
    });
    return el('div.panel', {}, [
      constantHead(1),
      el('p.panel-note', { text: CONSTANTS[0].text }),
      input,
      el('div.row', {}, [commit, el('span.tiny.faint', { text: 'One rule. Binary at day\'s end.' })]),
    ]);
  }

  const knot = ICONS.knot();
  knot.classList.add('mast-knot--tying');
  return el(`div.panel${d.mast.held === true ? '.panel--held' : d.mast.held === false ? '.panel--trial' : ''}`, {}, [
    constantHead(1),
    el('div.mast-plaque', {}, [
      knot,
      el('div.mast-rule', { text: d.mast.rule }),
    ]),
    el('div.row.wrap', { style: { gap: '0.75rem' } }, [
      el('span.field-label', { text: 'At day\'s end' }),
      binary({
        value: d.mast.held,
        yes: 'Held', no: 'Broken',
        onChange: (v) => { setDay(n, (x) => { x.mast.held = v; }, { field: 'mast.held' }); ctx.rerender(); },
      }),
      el('span.grow'),
      el('button.btn.btn--sm.btn--ghost', {
        text: 'Unbind',
        title: 'Rewriting a rule you already bound is itself the finding',
        onclick: () => {
          setDay(n, (x) => { x.mast.committedAt = null; x.mast.held = null; }, { field: 'mast.unbind' });
          ctx.rerender();
        },
      }),
    ]),
  ]);
}

function constantHead(n) {
  const c = CONSTANTS[n - 1];
  return el('div.row', {}, [
    el('span.constant-n', { text: String(c.n) }),
    el('span.panel-title', { text: c.name }),
    el('span.grow'),
    // Constants 2-4 are listed at "0" in the protocol: they cost no time, so
    // printing a zero in the corner just reads as a broken counter.
    c.time === '0' ? null : el('span.tiny.faint', { text: c.time }),
  ]);
}

/* --------------------------------------------------------------- 10 / 90 */

function pauseCard(n, ctx) {
  const d = day(n);
  const bump = (which, kind, delta) => {
    setDay(n, (x) => {
      const key = `${kind}${which}`;
      x.pause[key] = Math.max(0, x.pause[key] + delta);
    }, { field: 'pause' });
    ctx.rerender();
  };

  const ten = countdown({ seconds: 10, label: 'in the room', onDone: () => toast('Ten seconds. Now speak.') });
  const ninety = countdown({ seconds: 90, label: 'out of it', onDone: () => toast('Ninety seconds. Still want it?') });

  return el('div.panel', {}, [
    constantHead(2),
    el('p.panel-note', { text: CONSTANTS[1].text }),
    el('div.row.wrap', { style: { gap: '1.25rem' } }, [ten.root, ninety.root]),
    el('div.stack-sm', {}, [
      el('div.row.wrap', { style: { gap: '0.75rem' } }, [
        el('span.field-label', { style: { minWidth: '3.5rem' }, text: '10 s' }),
        tally({
          won: d.pause.won10, lost: d.pause.lost10,
          onChange: (kind, delta) => bump('10', kind, delta),
        }),
      ]),
      el('div.row.wrap', { style: { gap: '0.75rem' } }, [
        el('span.field-label', { style: { minWidth: '3.5rem' }, text: '90 s' }),
        tally({
          won: d.pause.won90, lost: d.pause.lost90,
          onChange: (kind, delta) => bump('90', kind, delta),
        }),
      ]),
    ]),
  ]);
}

/* --------------------------------------------------- preamble and beggar */

function preambleCard(n, ctx) {
  const d = day(n);
  return el('div.panel', {}, [
    constantHead(3),
    el('p.panel-note', { text: CONSTANTS[2].text }),
    checkbox({
      label: 'Conclusion went in the first sentence',
      witnessed: true,
      checked: d.noPreamble,
      onChange: (v) => { setDay(n, (x) => { x.noPreamble = v; }, { field: 'noPreamble' }); ctx.rerender(); },
    }),
  ]);
}

function beggarCard(n, ctx) {
  const d = day(n);
  return el('div.panel', {}, [
    constantHead(4),
    el('p.panel-note', { text: CONSTANTS[3].text }),
    checkbox({
      label: 'One conversation, only questions',
      witnessed: true,
      checked: d.beggar.done,
      onChange: (v) => { setDay(n, (x) => { x.beggar.done = v; }, { field: 'beggar' }); ctx.rerender(); },
    }),
    d.beggar.done
      ? field('How long before they asked', textInput({
        value: d.beggar.untilAsked,
        placeholder: 'Forty minutes. Then only to be polite.',
        onInput: (v) => setDay(n, (x) => { x.beggar.untilAsked = v; }, { field: 'beggar.note' }),
      }))
      : null,
  ]);
}

/* --------------------------------------------------------- the small dread */

function dreadCard(n, ctx) {
  const d = day(n);
  const clock = countdown({
    seconds: 600, label: 'ten minutes',
    onDone: () => { toast('Ten minutes. Is it done?'); },
  });

  const fears = topFears();
  const suggestions = fears.length
    ? el('div.stack-sm', {}, [
      el('span.tiny.faint', { text: 'From your fear inventory — the top three are the real protocol:' }),
      el('div.dread-domains', {}, fears.map((f) => el('button.chip', {
        type: 'button', text: f.text.slice(0, 44),
        onclick: () => { setDay(n, (x) => { x.dread.text = f.text; }, { field: 'dread' }); ctx.rerender(); },
      }))),
    ])
    : null;

  return el('div.panel', {}, [
    constantHead(5),
    el('p.panel-note', { text: CONSTANTS[4].text }),
    el('div.row.wrap', { style: { gap: '1.25rem' } }, [
      clock.root,
      el('div.grow.stack-sm', {}, [
        field('What you were avoiding', textInput({
          value: d.dread.text,
          placeholder: 'The email to the Oberarzt about the rota.',
          onInput: (v) => setDay(n, (x) => { x.dread.text = v; }, { field: 'dread' }),
        })),
      ]),
    ]),
    suggestions,
    el('div.stack-sm', {}, [
      el('span.field-label', { text: 'Which domain' }),
      el('span.tiny.faint', { text: 'Day 30 asks which domain generated the most avoidance. This is how that gets answered from evidence.' }),
      el('div.dread-domains', {}, DOMAINS.map((dom) => el('button.chip', {
        type: 'button', text: dom.label,
        'aria-pressed': String(d.dread.domain === dom.id),
        onclick: () => {
          setDay(n, (x) => { x.dread.domain = x.dread.domain === dom.id ? '' : dom.id; }, { field: 'dread.domain' });
          ctx.rerender();
        },
      }))),
    ]),
    checkbox({
      label: 'Faced it',
      witnessed: true,
      checked: d.dread.done,
      onChange: (v) => { setDay(n, (x) => { x.dread.done = v; }, { field: 'dread.done' }); ctx.rerender(); },
    }),
  ]);
}

/* ------------------------------------------------------------- the drill */

function drillCard(n, ctx) {
  const plan = planFor(n);
  if (!plan.drill) return null;
  const meta = DRILLS.find((x) => x.id === plan.drill.id);
  const d = day(n);
  const secondPass = plan.drill.pass === 2;

  // "The second pass is the one that counts" — so pass 1's answer is shown
  // next to the blank, rather than leaving a fresh empty form.
  let priorNode = null;
  if (secondPass) {
    const priorDay = [2, 3, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15]
      .find((x) => planFor(x)?.drill?.id === meta.id);
    const prior = priorDay ? day(priorDay) : null;
    const priorFields = prior?.drill?.fields || {};
    if (Object.values(priorFields).some(Boolean)) {
      priorNode = el('details.panel.panel--quiet', {}, [
        el('summary.small.muted', { text: `What you wrote on day ${priorDay}` }),
        el('div.stack-sm', { style: { marginTop: '0.5rem' } }, meta.fields.map((f) =>
          priorFields[f.id]
            ? el('div.line-entry', {}, [
              el('span.line-day', { text: f.label.split(' ')[0] }),
              el('span', { text: priorFields[f.id] }),
            ])
            : null)),
      ]);
    }
  }

  return el('div.panel', {}, [
    el('div.row.wrap', {}, [
      el('span.constant-n', { text: String(meta.id) }),
      el('span.panel-title', { text: meta.name }),
      el('span.grow'),
      el(`span.badge${secondPass ? '.badge--bronze' : ''}`, {
        text: plan.drill.ofPasses === 1 ? 'single pass' : `pass ${plan.drill.pass} of ${plan.drill.ofPasses}`,
      }),
    ]),
    plan.drill.ofPasses === 1
      ? el('span.tiny.faint', { text: 'This drill runs once in the thirty days. There is no second run.' })
      : null,
    el('p.panel-note', { text: meta.text }),
    meta.warning
      ? el('div.storage-note', {}, [el('strong', { text: meta.warning })])
      : null,
    priorNode,
    el('div.stack-sm', {}, meta.fields.map((f) => field(
      f.label,
      f.type === 'line'
        ? textInput({
          value: d.drill.fields[f.id] || '',
          onInput: (v) => setDay(n, (x) => { x.drill.fields[f.id] = v; }, { field: `drill.${f.id}` }),
        })
        : textArea({
          value: d.drill.fields[f.id] || '',
          rows: f.type === 'long' ? 5 : 2,
          onInput: (v) => setDay(n, (x) => { x.drill.fields[f.id] = v; }, { field: `drill.${f.id}` }),
        })
    ))),
    meta.doneWhen ? el('span.tiny.faint', { text: `Done when: ${meta.doneWhen}` }) : null,
    checkbox({
      label: 'Drill done',
      sub: meta.doneWhen || undefined,
      witnessed: !!meta.witnessed,
      checked: d.drill.done,
      onChange: (v) => { setDay(n, (x) => { x.drill.done = v; }, { field: 'drill.done' }); ctx.rerender(); },
    }),
  ]);
}

/* ----------------------------------------------------------- the reading */

function readingCard(n, ctx) {
  const plan = planFor(n, { restDays: state.settings.restDays });
  const d = day(n);
  if (plan.book === null) {
    return el('div.panel.panel--quiet', {}, [
      constantHead(6),
      el('p.panel-note', { text: 'Rest day. Four are built into the thirty.' }),
    ]);
  }
  return el('div.panel', {}, [
    constantHead(6),
    el('div.row', {}, [
      el('span.book-n', { text: String(plan.book) }),
      el('span.grow.small', { text: BOOKS[plan.book - 1] }),
    ]),
    checkbox({
      label: `Book ${plan.book} read`,
      checked: d.book.done,
      onChange: (v) => { setDay(n, (x) => { x.book.done = v; }, { field: 'book' }); ctx.rerender(); },
    }),
  ]);
}

/* -------------------------------------------------------------- the memo */

function memoCard(n, ctx) {
  const plan = planFor(n);
  const d = day(n);
  const armenian = plan.memoLanguage === 'armenian';
  return el('div.panel', {}, [
    el('div.row', {}, [
      el('span.constant-n', { text: '7' }),
      el('span.panel-title', { text: CONSTANTS[6].name }),
      el('span.grow'),
      n >= 8 ? el(`span.badge${armenian ? '.badge--bronze' : ''}`, {
        text: armenian ? 'Armenian' : 'Your own language',
      }) : null,
    ]),
    el('p.panel-note', { text: CONSTANTS[6].text }),
    d.memo.destroyed
      ? el('span.small.faint', { text: 'Listened to once. Deleted.' })
      : recorder({
        id: memoId(n),
        mode: 'destroy',
        label: armenian ? 'One unscripted minute, in Armenian' : 'One unscripted minute',
        onChange: (patch) => {
          setDay(n, (x) => { Object.assign(x.memo, patch); }, { field: 'memo' });
        },
      }),
  ]);
}

/* --------------------------------------------------------------- the log */

function logCard(n, ctx) {
  const d = day(n);
  const started = Date.now();
  const clock = el('span.log-clock', { text: '0:00' });
  const tick = setInterval(() => {
    if (!clock.isConnected) return clearInterval(tick);
    const secs = (Date.now() - started) / 1000;
    clock.textContent = fmtClock(secs);
    clock.dataset.over = String(secs > 300);
  }, 1000);

  return el('div.panel', {}, [
    el('div.row', {}, [
      el('span.constant-n', { text: '8' }),
      el('span.panel-title', { text: 'The log' }),
      el('span.grow'),
      clock,
    ]),
    el('p.panel-note', { text: CONSTANTS[7].text }),
    el('div.log-grid', {}, LOG_FIELDS.map((f) => field(
      f.label,
      textArea({
        value: d.log[f.id] || '',
        rows: f.lines || 2,
        mono: true,
        placeholder: f.hint,
        onInput: (v) => setDay(n, (x) => { x.log[f.id] = v; }, { field: `log.${f.id}` }),
      }),
      f.hint
    ))),
  ]);
}

/* ------------------------------------------------------------- training */

function trainingCard(n, ctx) {
  const d = day(n);
  return el('div.panel.panel--quiet', {}, [
    el('span.field-label', { text: 'Existing training' }),
    el('span.tiny.faint', { text: EXISTING_TRAINING }),
    el('div.row.wrap', { style: { gap: '1rem' } }, [
      checkbox({
        label: 'Strength', checked: d.training.strength,
        onChange: (v) => { setDay(n, (x) => { x.training.strength = v; }, { field: 'training' }); ctx.rerender(); },
      }),
      checkbox({
        label: 'Zone 2', checked: d.training.zone2,
        onChange: (v) => { setDay(n, (x) => { x.training.zone2 = v; }, { field: 'training' }); ctx.rerender(); },
      }),
    ]),
  ]);
}

/* ------------------------------------------------------- the sirens check */

function sirensCheck(n, ctx) {
  const d = day(n);
  if (n < 8 || d.sirensIntact !== null) return null;
  const bound = state.setup.sirens.filter((s) => s.binding);
  if (!bound.length) return null;
  return el('div.panel.panel--warn', {}, [
    el('span.panel-title', { text: 'Week two — the sirens' }),
    el('p.panel-note', { text: 'The protocol predicts this is where the screentime cap gets renegotiated. Are the bindings still in place, unchanged?' }),
    el('ul.small.muted', {}, bound.map((s) => el('li', { text: `${s.temptation} — ${s.binding}` }))),
    binary({
      value: d.sirensIntact,
      yes: 'Still bound', no: 'I renegotiated',
      onChange: (v) => {
        setDay(n, (x) => { x.sirensIntact = v; }, { field: 'sirens' });
        ctx.rerender();
        toast(v ? 'Noted.' : 'Recorded. That is the finding, not a failure.', v ? 'good' : 'bad');
      },
    }),
  ]);
}

/* ------------------------------------------------------------------ view */

export function todayView(ctx) {
  const n = ctx.viewDay;
  const plan = planFor(n, { restDays: state.settings.restDays });
  const pos = position();
  const view = el('div.view.view--today');

  view.append(dayHead(ctx));

  if (pos.state === POSITION.BEFORE) {
    view.append(el('div.panel.panel--warn', {}, [
      el('span.panel-title', { text: `Day 1 is ${pos.daysUntil === 1 ? 'tomorrow' : `in ${pos.daysUntil} days`}` }),
      el('p.panel-note', { text: 'The setup is open now, so it can be done tonight. Everything else waits for the morning.' }),
      el('button.btn.btn--primary', { text: 'Open the setup', onclick: () => ctx.go('ithaca') }),
    ]));
  }

  const setup = setupComplete();
  if (!setup.all && n >= 1) {
    view.append(el('div.panel.panel--warn', {}, [
      el('span.panel-title', { text: 'The setup is not finished' }),
      el('p.panel-note', {
        text: 'Ithaca, the fear inventory, the sirens and the baseline recording. The fear inventory feeds the small dread; the sirens feed the week-two check.',
      }),
      el('button.btn.btn--sm', { text: 'Finish it', onclick: () => ctx.go('ithaca') }),
    ]));
  }

  if (!isOpen(n)) view.append(closedNotice(n));

  if (plan.trial) {
    const t = TRIALS.find((x) => x.n === plan.trial);
    const st = trialState(plan.trial);
    view.append(el('div.panel.panel--trial', {}, [
      el('div.row', {}, [
        el('span.badge.badge--wine', { text: `Trial ${t.n}` }),
        el('span.panel-title', { text: t.name }),
      ]),
      el('p.panel-note', { text: t.text }),
      el('div.row.wrap', {}, [
        el('button.btn.btn--primary', { text: st.done ? 'Open the trial' : 'Run the trial', onclick: () => ctx.go('trials') }),
        el('span.tiny.faint', { text: 'No rotating drill on a trial day.' }),
      ]),
    ]));
  }

  view.append(el('div.today-section-label', { text: 'In the room' }));
  view.append(mastCard(n, ctx));
  view.append(pauseCard(n, ctx));
  view.append(preambleCard(n, ctx));
  view.append(beggarCard(n, ctx));
  view.append(dreadCard(n, ctx));

  const sirens = sirensCheck(n, ctx);
  if (sirens) view.append(sirens);

  const drill = drillCard(n, ctx);
  if (drill) {
    view.append(el('div.today-section-label', { text: 'Today\'s drill' }));
    view.append(drill);
  }

  view.append(el('div.today-section-label', { text: 'The record' }));
  view.append(readingCard(n, ctx));
  view.append(memoCard(n, ctx));
  view.append(logCard(n, ctx));
  view.append(trainingCard(n, ctx));

  const prog = dayProgress(n);
  view.append(el('div.panel.panel--quiet', {}, [
    el('div.row-between', {}, [
      el('span.field-label', { text: 'Day complete' }),
      el('span.mono.small', { text: `${prog.done} / ${prog.total}` }),
    ]),
    el('div.meter', {}, el('div.meter-fill', {
      class: prog.complete ? 'meter-fill--verdigris' : '',
      style: { width: `${Math.round(prog.ratio * 100)}%` },
    })),
    el('span.tiny.faint', { text: ONE_RULE }),
  ]));

  return view;
}
