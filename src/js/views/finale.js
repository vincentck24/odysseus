/**
 * views/finale.js — Day 29 and Day 30.
 *
 * Day 29 is a loop you run repeatedly, not a page you read: observe →
 * objective → incentives → options → second-order → act, and it will not let
 * you jump to "act".
 *
 * Day 30 puts the aggregated evidence beside each answer, because "a rule you
 * didn't derive from your own evidence is a slogan, and you'll drop it in
 * November."
 */

import { el, field, textInput, textArea, toast, vibrate, countdown } from '../ui.js';
import { state, save, auditEvidence, currentDay } from '../state.js';
import { ODYSSEUS_DAY, AUDIT, DOMAINS } from '../content.js';
import { keptPlayer, recorder, BASELINE_ID, BASELINE_30_ID } from '../audio.js';
import { RETEST, formatDate, dateOfDay, TOTAL_DAYS } from '../schedule.js';
import { dayHead } from './today.js';

/* --------------------------------------------------------------- day 29 */

function decisionCard(entry, index, ctx) {
  const steps = ODYSSEUS_DAY.sequence;
  const firstEmpty = steps.findIndex((s) => !(entry[s.id] || '').trim());
  const rows = [];

  /**
   * Unlocks the next step as soon as the current one has words in it, without
   * rebuilding the view — the user is mid-sentence in one of these fields.
   */
  const relock = () => {
    const next = steps.findIndex((s) => !(entry[s.id] || '').trim());
    rows.forEach((row, i) => {
      const locked = next !== -1 && i > next;
      row.node.dataset.locked = String(locked);
      row.node.dataset.filled = String(!!(entry[steps[i].id] || '').trim());
      row.input.readOnly = locked;
      row.input.placeholder = locked ? 'Finish the step above first' : '';
    });
  };

  return el('div.panel', {}, [
    el('div.row-between', {}, [
      el('span.panel-title', { text: entry.title || `Decision ${index + 1}` }),
      el('button.btn.btn--sm.btn--ghost', {
        text: 'Remove',
        onclick: () => {
          state.day29.decisions.splice(index, 1);
          save();
          ctx.rerender();
        },
      }),
    ]),
    textInput({
      value: entry.title || '',
      placeholder: 'What the decision was about',
      onInput: (v) => { entry.title = v; save(); },
    }),
    el('div.steps', {}, steps.map((s, i) => {
      // "act" stays locked until the thinking above it is done.
      const locked = firstEmpty !== -1 && i > firstEmpty;
      const input = textArea({
        value: entry[s.id] || '',
        rows: 2,
        readonly: locked,
        placeholder: locked ? 'Finish the step above first' : '',
        onInput: (v) => { entry[s.id] = v; save(); relock(); },
      });
      const node = el('div.step', {
        dataset: {
          filled: String(!!(entry[s.id] || '').trim()),
          locked: String(locked),
        },
      }, [
        el('span.step-n', { text: String(i + 1) }),
        el('div.stack-sm', {}, [
          el('span.field-label', { text: s.label }),
          el('span.tiny.faint', { text: s.hint }),
          input,
        ]),
      ]);
      rows.push({ node, input });
      return node;
    })),
  ]);
}

export function odysseusDayView(ctx) {
  const d = state.day29;
  return el('div.view.view--today', {}, [
    dayHead(ctx),
    el('div.stack-sm', {}, [
      el('h2', { text: ODYSSEUS_DAY.title }),
      el('p.muted.small', { text: ODYSSEUS_DAY.text }),
      el('p.quote', { text: 'observe → objective → incentives → options → second-order → act' }),
      el('p.small.faint', { text: ODYSSEUS_DAY.instead }),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'The two questions' }),
      el('p.panel-note', { text: ODYSSEUS_DAY.note }),
      ...ODYSSEUS_DAY.questions.map((q) => el('div.stack-sm', {}, [
        el('div.row', {}, [
          el('span.badge.badge--bronze', { text: q.name }),
          el('span.small', { text: q.text }),
        ]),
        textArea({
          value: d.questions[q.id] || '',
          rows: 2,
          onInput: (v) => { d.questions[q.id] = v; save(); },
        }),
      ])),
    ]),

    ...d.decisions.map((entry, i) => decisionCard(entry, i, ctx)),

    el('button.btn.btn--primary.btn--block', {
      text: d.decisions.length ? 'Another decision' : 'Run the sequence on a decision',
      onclick: () => {
        d.decisions.push({ title: '' });
        save();
        vibrate(12);
        ctx.rerender();
      },
    }),
    el('span.tiny.faint', {
      text: 'Run it before anything consequential. As many times as the day asks for.',
    }),
  ]);
}

/* --------------------------------------------------------------- day 30 */

function evidenceFor(key, ev) {
  if (key === 'dreadByDomain') {
    if (!ev.dread.total) return el('span.small.faint', { text: 'No small dreads were logged, so this one has to run on memory after all.' });
    return el('div.stack-sm', {}, [
      ...ev.dread.byDomain.filter((d) => d.count).map((d) => el('div.domain-bar', {}, [
        el('span.small', { text: d.label }),
        el('div.meter', {}, el('div.meter-fill', {
          style: { width: `${(d.count / Math.max(...ev.dread.byDomain.map((x) => x.count))) * 100}%` },
        })),
        el('span.mono.small', { text: String(d.count) }),
      ])),
      ev.dread.leader
        ? el('span.small', { style: { color: 'var(--bronze)' }, text: `The log says: ${ev.dread.leader.label}.` })
        : null,
    ]);
  }
  if (key === 'forceLines') {
    if (!ev.lines.force.length) return el('span.small.faint', { text: 'No force lines were logged.' });
    return el('div.lines-list', {}, ev.lines.force.map((l) => el('div.line-entry', {}, [
      el('span.line-day', { text: `Day ${l.day}` }),
      el('span.small', { text: l.text }),
    ])));
  }
  return null;
}

export function auditView(ctx) {
  const ev = auditEvidence();
  const d = state.day30;
  const countRules = () => d.rules.filter((r) => r.trim()).length;

  // Updated in place as the rules are written, rather than by re-rendering the
  // view out from under the field being typed in.
  const rulesCount = el('span.tiny.faint', { text: `${countRules()} of 5 written` });
  const closeBtn = el('button.btn.btn--primary', {
    text: 'Close the protocol',
    onclick: () => {
      d.completedAt = Date.now();
      save();
      vibrate([20, 70, 20, 70, 20]);
      ctx.rerender();
      toast('Thirty days closed.', 'good');
    },
  });
  const refreshRules = () => {
    const n = countRules();
    rulesCount.textContent = `${n} of 5 written`;
    closeBtn.classList.toggle('hidden', n < 5);
  };
  closeBtn.classList.toggle('hidden', countRules() < 5);

  return el('div.view.view--today', {}, [
    dayHead(ctx),
    el('div.stack-sm', {}, [
      el('h2', { text: 'The audit' }),
      el('p.muted.small', { text: `Day 30 · ${formatDate(dateOfDay(30), { year: true })}` }),
    ]),

    el('div.panel.panel--quiet', {}, [
      el('span.panel-title', { text: 'What the thirty days produced' }),
      el('div.stat-grid', {}, [
        el('div.stat', {}, [
          el('span.stat-value', { text: `${ev.daysLogged}/${TOTAL_DAYS}` }),
          el('span.stat-label', { text: 'Days logged' }),
        ]),
        el('div.stat', {}, [
          el('span.stat-value', { text: `${ev.mast.held}/${ev.mast.written}` }),
          el('span.stat-label', { text: 'Mast held' }),
        ]),
        el('div.stat', {}, [
          el('span.stat-value', { text: `${ev.trials.filter((t) => t.done).length}/4` }),
          el('span.stat-label', { text: 'Trials' }),
        ]),
        el('div.stat', {}, [
          el('span.stat-value', { text: `${ev.drills.done}/${ev.drills.total}` }),
          el('span.stat-label', { text: 'Drills' }),
        ]),
      ]),
    ]),

    ...AUDIT.questions.map((q, i) => el('div.panel', {}, [
      el('div.row', {}, [
        el('span.constant-n', { text: String(i + 1) }),
        el('span.small', { text: q.text }),
      ]),
      q.evidence ? el('div.panel.panel--quiet', {}, [
        el('span.field-label', { text: 'What the log says' }),
        evidenceFor(q.evidence, ev),
      ]) : null,
      i === 2
        ? el('span.tiny.faint', {
          text: `The window is ${formatDate(new Date(RETEST.from.y, RETEST.from.m - 1, RETEST.from.d))} to ${formatDate(new Date(RETEST.to.y, RETEST.to.m - 1, RETEST.to.d))} — the solo trip.`,
        })
        : null,
      textArea({
        value: d[q.id] || '',
        rows: 3,
        onInput: (v) => { d[q.id] = v; save(); },
      }),
    ])),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'The two recordings' }),
      el('p.panel-note', { text: AUDIT.memo }),
      keptPlayer({ id: BASELINE_ID, label: 'Day 1', missing: 'The Day 1 baseline was never recorded.' }),
      el('div.stack-sm', {}, [
        el('span.field-label', { text: 'Day 30' }),
        recorder({
          id: BASELINE_30_ID,
          mode: 'keep',
          seconds: 60,
          label: 'The same explanation, thirty days later',
          onChange: () => { d.reRecorded = true; save(); },
        }),
      ]),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: AUDIT.rules.title }),
      el('p.panel-note', { text: AUDIT.rules.text }),
      el('div.stack-sm', {}, d.rules.map((r, i) => el('div.rule-row', {}, [
        el('span.rule-n', { text: String(i + 1) }),
        textArea({
          value: r,
          rows: 2,
          placeholder: i === 0 ? 'Derived from your own log, not from a list.' : '',
          onInput: (v) => { d.rules[i] = v; save(); refreshRules(); },
        }),
      ]))),
      el('div.row-between', {}, [
        rulesCount,
        closeBtn,
      ]),
    ]),

    d.completedAt
      ? el('div.panel.panel--held', {}, [
        el('span.panel-title', { text: 'Closed' }),
        el('p.panel-note', {
          text: `Completed ${new Date(d.completedAt).toLocaleDateString()}. Export the record before you close the tab — it lives only in this browser.`,
        }),
        el('button.btn', { text: 'Export the log', onclick: () => ctx.go('settings') }),
      ])
      : null,
  ]);
}
