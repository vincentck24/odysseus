/**
 * views/evidence.js — the anti-memory screen.
 *
 * "Without it, the Day 30 review runs on memory, and memory will tell you the
 * month went well." Everything here is counted from what was logged, and the
 * failure-mode watch is the protocol's own list of how it gets abandoned,
 * checked continuously rather than discovered at the end.
 */

import { el, observeCountUp } from '../ui.js';
import { auditEvidence, currentDay } from '../state.js';
import { DOMAINS, FAILURE_MODES, CLOSING } from '../content.js';
import { TOTAL_DAYS } from '../schedule.js';

const pct = (x) => `${Math.round(x * 100)}%`;

function statTile(label, value, sub, tone = '') {
  return el('div.panel', {}, [
    el('div.stat', {}, [
      el('span.stat-value', {
        style: tone ? { color: `var(--${tone})` } : null,
        text: value,
      }),
      el('span.stat-label', { text: label }),
    ]),
    sub ? el('span.tiny.faint', { text: sub }) : null,
  ]);
}

function failureWatch(ev, ctx) {
  return el('div.stack', {}, ev.failures.map((f) => {
    const meta = FAILURE_MODES.find((m) => m.id === f.id);
    const on = f.triggered;
    return el(`div.panel${on ? '.panel--warn' : '.panel--quiet'}`, {}, [
      el('div.row.wrap', {}, [
        el(`span.badge${on ? '.badge--bronze' : ''}`, { text: on ? 'Watch this' : 'Clear' }),
        el('span.panel-title', { text: meta.title }),
      ]),
      el('span.mono.small.muted', { text: f.detail }),
      on ? el('p.panel-note', { text: f.advice }) : null,
      f.dueCheck
        ? el('span.tiny', { style: { color: 'var(--bronze)' }, text: 'The week-two sirens check is waiting on today\'s screen.' })
        : null,
    ]);
  }));
}

function domainBars(dread) {
  const max = Math.max(1, ...dread.byDomain.map((d) => d.count));
  return el('div.stack-sm', {}, dread.byDomain.map((d) => el('div.domain-bar', {}, [
    el('span', { text: d.label }),
    el('div.meter', {}, el('div.meter-fill', {
      class: d.count === max && max > 0 ? '' : 'meter-fill--verdigris',
      style: { width: `${(d.count / max) * 100}%` },
    })),
    el('span.mono.small', { text: String(d.count) }),
  ])));
}

function lineList(entries, empty, ctx) {
  if (!entries.length) return el('span.small.faint', { text: empty });
  return el('div.lines-list', {}, entries.map((l) => {
    const row = el('div.line-entry', {}, [
      el('button.line-day', {
        type: 'button',
        text: `Day ${l.day}`,
        style: { background: 'none', border: 0, cursor: 'pointer', textAlign: 'left' },
        onclick: () => ctx.goDay(l.day),
      }),
      el('span', { text: l.text }),
    ]);
    return row;
  }));
}

function spark(series) {
  if (!series.length) return el('span.small.faint', { text: 'No pauses logged yet.' });
  return el('div.spark', {}, series.map((s) => el('div.spark-bar', {
    title: `Day ${s.day}: ${s.won} won, ${s.lost} lost`,
  }, el('span', { style: { height: `${Math.round(s.rate * 100)}%` } }))));
}

export function evidenceView(ctx) {
  const ev = auditEvidence();
  const today = Math.min(currentDay(), TOTAL_DAYS);

  const view = el('div.view.view--wide', {}, [
    el('div.stack-sm', {}, [
      el('h2', { text: 'The evidence' }),
      el('p.muted.small', {
        text: 'Counted from the log, not remembered. This is what Day 30 gets to argue from.',
      }),
    ]),

    el('div.evidence-grid', {}, [
      statTile('Mast held', `${ev.mast.held}/${ev.mast.written}`,
        ev.mast.written ? `${pct(ev.mast.rate)} of the rules you bound` : 'No rules bound yet',
        ev.mast.rate >= 0.7 ? 'verdigris' : ev.mast.written ? 'wine' : ''),
      statTile('10s / 90s', ev.pause.won + ev.pause.lost ? pct(ev.pause.rate) : '—',
        `${ev.pause.won} won · ${ev.pause.lost} lost`),
      statTile('Beggar', String(ev.beggar.count),
        ev.beggar.streak ? `${ev.beggar.streak}-day streak` : 'conversations'),
      statTile('Books', `${ev.reading.done}/24`,
        ev.reading.behind ? `${ev.reading.behind} behind` : 'on schedule'),
      statTile('Drills', `${ev.drills.done}/${ev.drills.total}`,
        `pass 1: ${ev.drills.pass1} · pass 2: ${ev.drills.pass2}`),
      statTile('Trials', `${ev.trials.filter((t) => t.done).length}/4`,
        `${ev.trials.filter((t) => t.witnesses.length).length} with witnesses`,
        ev.trials.filter((t) => t.done).length === 4 ? 'verdigris' : ''),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'How this goes wrong' }),
      el('p.panel-note', { text: 'The protocol\'s own predictions, checked against the log as it accumulates.' }),
      failureWatch(ev, ctx),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'Avoidance by domain' }),
      el('p.panel-note', {
        text: 'Day 30, question one: which domain generated the most avoidance? That one is the real project for the next year, regardless of which one you enjoy thinking about.',
      }),
      ev.dread.total
        ? el('div.stack', {}, [
          domainBars(ev.dread),
          ev.dread.leader && ev.dread.decisive
            ? el('p.quote', { text: `So far: ${ev.dread.leader.label}. ${ev.dread.leader.faced} of ${ev.dread.leader.count} faced.` })
            : el('span.small.faint', { text: 'No domain is clearly ahead yet.' }),
          ev.dread.untagged
            ? el('span.tiny', { style: { color: 'var(--bronze)' }, text: `${ev.dread.untagged} dread${ev.dread.untagged === 1 ? '' : 's'} logged without a domain — those cannot answer question one.` })
            : null,
        ])
        : el('span.small.faint', { text: 'No small dreads logged yet.' }),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'Pause discipline' }),
      el('p.panel-note', { text: 'Win rate per day. Ten seconds in the room, ninety out of it.' }),
      spark(ev.pause.series),
      el('div.row.wrap', { style: { gap: '1.5rem' } }, [
        el('span.small.muted', { text: `10 s — ${ev.pause.won10} won, ${ev.pause.lost10} lost` }),
        el('span.small.muted', { text: `90 s — ${ev.pause.won90} won, ${ev.pause.lost90} lost` }),
      ]),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'Force where guile would have done' }),
      el('p.panel-note', { text: 'Day 30, question two, answers itself out of this list.' }),
      lineList(ev.lines.force, 'Nothing logged yet.', ctx),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'Already won, and kept talking' }),
      el('p.panel-note', { text: 'The boast at the cave mouth costs him ten years and every man he commands.' }),
      lineList(ev.lines.polyphemus, 'Nothing logged yet.', ctx),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'Drills, by pass' }),
      el('p.panel-note', { text: 'The second pass is the one that counts.' }),
      el('div.stack-sm', {}, ev.drills.byDrill.map((d) => el('div.line-entry', {}, [
        el('span.line-day', { text: `#${d.id}` }),
        el('div.row-between', {}, [
          el('span.small', { text: d.name }),
          el('div.row', {}, d.runs.map((r) => el('span.badge', {
            class: r.done ? 'badge--verdigris' : r.day < today ? 'badge--wine' : '',
            text: `d${r.day}`,
          }))),
        ]),
      ]))),
    ]),

    el('div.panel.panel--quiet', {}, [
      el('p.quote', { text: CLOSING }),
    ]),
  ]);

  observeCountUp(view);
  return view;
}
