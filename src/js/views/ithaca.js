/**
 * views/ithaca.js — Day 1's setup, kept permanently reachable.
 *
 * This is not a wizard you complete and forget: the fear inventory feeds the
 * small-dread suggestions every day, the sirens feed the week-two check, and
 * the baseline recording is the thing Day 30 compares against.
 */

import {
  el, field, textInput, textArea, toast, vibrate, confirmAction,
} from '../ui.js';
import { state, save, setupComplete, topFears, currentDay } from '../state.js';
import { SETUP, DOMAINS } from '../content.js';
import { recorder, BASELINE_ID } from '../audio.js';

function ithacaBlock(ctx) {
  const s = state.setup.ithaca;
  return el('div.panel', {}, [
    el('span.panel-title', { text: SETUP.ithaca.title }),
    el('p.panel-note', { text: SETUP.ithaca.text }),
    ...DOMAINS.map((d) => el('div.domain-row', {}, [
      el('span.field-label', { text: d.label }),
      textArea({
        value: s[d.id] || '',
        rows: 2,
        placeholder: 'One sentence, five years out.',
        onInput: (v) => { s[d.id] = v; save(); },
      }),
    ])),
    el('hr.divider'),
    field(
      SETUP.ithaca.honestLine,
      textArea({
        value: s.honestLine || '',
        rows: 3,
        placeholder: 'Be honest. This is the line the rest of the month tests.',
        onInput: (v) => { s.honestLine = v; save(); },
      })
    ),
  ]);
}

function fearsBlock(ctx) {
  const fears = state.setup.fears;
  const ranked = [...fears]
    .map((f, i) => ({ ...f, i }))
    .filter((f) => f.text.trim())
    .sort((a, b) => b.cost - a.cost);
  const topThree = new Set(ranked.slice(0, 3).map((f) => f.i));

  return el('div.panel', {}, [
    el('span.panel-title', { text: SETUP.fears.title }),
    el('p.panel-note', { text: SETUP.fears.text }),
    el('div.stack-sm', {}, fears.map((f, i) => el('div.fear-row', {
      dataset: { top: String(topThree.has(i) && f.text.trim() !== '') },
    }, [
      el('span.fear-rank', { text: String(i + 1) }),
      textInput({
        value: f.text,
        placeholder: i === 0 ? 'The thing you have been not doing for months' : '',
        onInput: (v) => { f.text = v; save(); },
        // Re-ranks on blur rather than mid-word.
        onCommit: () => ctx.rerender(),
      }),
      el('div.stack-sm', {}, [
        el('input.cost-slider', {
          type: 'range', min: 0, max: 10, value: String(f.cost),
          'aria-label': `Cost of continuing to avoid item ${i + 1}`,
          oninput: (e) => { f.cost = Number(e.target.value); save(); },
          onchange: () => ctx.rerender(),
        }),
        el('span.tiny.faint', { text: `cost ${f.cost}` }),
      ]),
    ]))),
    el('span.tiny.faint', {
      text: 'Rank by the cost of continuing to avoid, not by how frightening it is. The top three become the suggestions on the small dread each day.',
    }),
    ranked.length >= 3
      ? el('div.panel.panel--warn', {}, [
        el('span.field-label', { text: 'The real protocol' }),
        el('ol.small', {}, ranked.slice(0, 3).map((f) => el('li', { text: f.text }))),
      ])
      : null,
  ]);
}

function sirensBlock(ctx) {
  const sirens = state.setup.sirens;
  return el('div.panel', {}, [
    el('span.panel-title', { text: SETUP.sirens.title }),
    el('p.panel-note', { text: SETUP.sirens.text }),
    ...sirens.map((s, i) => el('div.panel.panel--quiet', {}, [
      el('span.field-label', { text: `Siren ${i + 1}` }),
      textInput({
        value: s.temptation,
        placeholder: 'The temptation that reliably beats you',
        onInput: (v) => { s.temptation = v; save(); },
      }),
      field('The binding — not the intention', textInput({
        value: s.binding,
        placeholder: 'Screentime cap enforced by configuration. Phone out of the bedroom.',
        onInput: (v) => { s.binding = v; save(); },
      })),
      s.binding && !s.boundAt
        ? el('button.btn.btn--sm.btn--primary', {
          text: 'It is in place now',
          onclick: () => {
            s.boundAt = Date.now();
            save();
            vibrate([14, 50, 14]);
            ctx.rerender();
            toast('Bound.', 'good');
          },
        })
        : s.boundAt
          ? el('span.tiny', { style: { color: 'var(--verdigris)' }, text: `In place since ${new Date(s.boundAt).toLocaleDateString()}.` })
          : null,
    ])),
    el('span.tiny.faint', { text: 'It must work without your cooperation on a bad day.' }),
  ]);
}

function baselineBlock(ctx) {
  return el('div.panel', {}, [
    el('span.panel-title', { text: SETUP.baseline.title }),
    el('p.panel-note', { text: SETUP.baseline.text }),
    recorder({
      id: BASELINE_ID,
      mode: 'keep',
      seconds: 60,
      label: 'Your dissertation, to a non-scientist',
      onChange: () => {
        state.setup.baselineRecorded = true;
        save();
        ctx.scheduleRerender?.();
      },
    }),
  ]);
}

export function ithacaView(ctx) {
  const done = setupComplete();
  const steps = [
    { label: 'Ithaca', ok: done.ithacaDone },
    { label: 'Fear inventory', ok: done.fearsDone },
    { label: 'Sirens', ok: done.sirensDone },
    { label: 'Baseline', ok: done.baseline },
  ];

  return el('div.view', {}, [
    el('div.stack-sm', {}, [
      el('h2', { text: 'Ithaca' }),
      el('p.muted.small', {
        text: 'Day 1, and the reference the other twenty-nine are measured against. Everything here stays reachable all month.',
      }),
      el('div.setup-progress', {}, steps.map((s) => el('span.setup-step', {
        dataset: { done: String(s.ok) },
      }, [el('span', { text: s.ok ? '●' : '○' }), el('span', { text: s.label })]))),
    ]),
    done.all
      ? el('div.panel.panel--held', {}, [
        el('span.small', { text: 'Setup complete. The fear inventory now feeds the small dread, and the sirens feed the week-two check.' }),
      ])
      : null,
    ithacaBlock(ctx),
    fearsBlock(ctx),
    sirensBlock(ctx),
    baselineBlock(ctx),
  ]);
}
