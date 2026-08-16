/**
 * views/trials.js — Layer C, the four dated events with witnesses.
 *
 * The protocol predicts, with high confidence, that these are the items that
 * get skipped. So: each trial is sealed until its date, each records witnesses
 * by name, and the two with a real integrity condition enforce it —
 * trial 2 locks the negotiation terms once it starts, trial 3 hides the words
 * of the toast when it is time to give it.
 */

import {
  el, svg, field, textInput, textArea, checkbox, binary, countdown,
  toast, confirmAction, ICONS, vibrate,
} from '../ui.js';
import { state, trialState, currentDay, saveTrial, day, lineStats } from '../state.js';
import { planFor, formatDate, dateOfDay, TRIAL_DAYS } from '../schedule.js';
import { TRIALS } from '../content.js';

function seal(broken) {
  const node = svg('svg', { class: 'seal', viewBox: '0 0 48 48', 'aria-hidden': 'true' }, [
    svg('circle', { cx: 24, cy: 24, r: 15, fill: 'var(--wine-wash)', stroke: 'var(--wine)', 'stroke-width': 1.5 }),
    svg('path', {
      d: 'M17 24l5 5 9-10', fill: 'none', stroke: 'var(--wine)',
      'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      opacity: broken ? 1 : 0,
    }),
    svg('path', {
      d: 'M24 12v24M12 24h24', stroke: 'var(--wine)', 'stroke-width': 1,
      opacity: broken ? 0 : 0.45,
    }),
  ]);
  return node;
}

function witnesses(t, ctx) {
  const st = trialState(t.n);
  const list = el('div.witness-list');
  (st.witnesses || []).forEach((w, i) => {
    list.append(el('span.witness', {}, [
      w,
      el('button', {
        type: 'button', text: '×', 'aria-label': `Remove ${w}`,
        onclick: () => { st.witnesses.splice(i, 1); saveTrial(t.n); ctx.rerender(); },
      }),
    ]));
  });

  let draft = '';
  const input = textInput({
    value: '', placeholder: 'Who saw it', onInput: (v) => { draft = v; },
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !draft.trim()) return;
    e.preventDefault();
    st.witnesses = [...(st.witnesses || []), draft.trim()];
    saveTrial(t.n);
    ctx.rerender();
  });

  return el('div.stack-sm', {}, [
    el('span.field-label', { text: 'Witnesses' }),
    el('span.tiny.faint', { text: 'A trial nobody saw is a private item wearing a trial\'s name.' }),
    st.witnesses?.length ? list : null,
    el('div.row', {}, [
      input,
      el('button.btn.btn--sm', {
        text: 'Add',
        onclick: () => {
          if (!draft.trim()) return;
          st.witnesses = [...(st.witnesses || []), draft.trim()];
          saveTrial(t.n);
          ctx.rerender();
        },
      }),
    ]),
  ]);
}

function fieldsFor(t, st, ctx, target = 'fields') {
  return (t.fields || []).map((f) => {
    if (f.type === 'binary') {
      return el('div.stack-sm', {}, [
        el('span.field-label', { text: f.label }),
        binary({
          value: st[target][f.id] ?? null,
          yes: 'Yes', no: 'No',
          onChange: (v) => { st[target][f.id] = v; saveTrial(t.n); ctx.rerender(); },
        }),
      ]);
    }
    return field(f.label, f.type === 'line'
      ? textInput({ value: st[target][f.id] || '', onInput: (v) => { st[target][f.id] = v; saveTrial(t.n); } })
      : textArea({ value: st[target][f.id] || '', rows: 3, onInput: (v) => { st[target][f.id] = v; saveTrial(t.n); } }));
  });
}

/* ------------------------------------------------------ trial 1's review */

function weekOneReview(t, ctx) {
  const st = trialState(t.n);
  const lines = lineStats();
  const seeds = {
    force: lines.force.filter((l) => l.day <= 6),
    polyphemus: lines.polyphemus.filter((l) => l.day <= 6),
  };

  return el('div.panel.panel--quiet', {}, [
    el('span.panel-title', { text: t.review.title }),
    el('p.panel-note', { text: 'Your own log from days 2–6 is below each prompt. This is not a memory exercise.' }),
    ...t.review.prompts.map((p) => {
      const seeded = p.seed ? seeds[p.seed] : null;
      return el('div.stack-sm', {}, [
        field(p.label, textArea({
          value: st.review[p.id] || '',
          rows: 2,
          onInput: (v) => { st.review[p.id] = v; saveTrial(t.n); },
        })),
        seeded?.length
          ? el('div.stack-sm', {}, [
            el('span.tiny.faint', { text: p.seed === 'force' ? 'Your force lines this week:' : 'Your Polyphemus lines this week:' }),
            ...seeded.map((l) => el('button.chip', {
              type: 'button',
              text: `Day ${l.day}: ${l.text.slice(0, 50)}`,
              onclick: () => { st.review[p.id] = l.text; saveTrial(t.n); ctx.rerender(); },
            })),
          ])
          : p.seed
            ? el('span.tiny.faint', { text: 'Nothing logged for this in week one — which is itself worth noting.' })
            : null,
      ]);
    }),
  ]);
}

/* ------------------------------------------------- trial 2's negotiation */

function negotiation(t, ctx) {
  const st = trialState(t.n);
  const locked = !!st.negotiation.lockedAt;
  const fb = t.fallback;

  const allWritten = () => fb.fields.every((f) => (st.negotiation.fields[f.id] || '').trim());
  // Held so typing can enable it directly — a full re-render here would take
  // the cursor out of the field being typed into.
  let lockBtn = null;

  const node = el('div.panel.panel--quiet', {}, [
    el('span.panel-title', { text: fb.title }),
    el('p.panel-note', { text: fb.text }),
    el(`div.storage-note${locked ? '.storage-note--ok' : '.storage-note--unproven'}`, {}, [
      el('span', { text: locked ? `Locked ${new Date(st.negotiation.lockedAt).toLocaleString()}.` : fb.lockNote }),
    ]),
    ...fb.fields.map((f) => field(f.label, textInput({
      value: st.negotiation.fields[f.id] || '',
      readonly: locked,
      onInput: (v) => {
        st.negotiation.fields[f.id] = v;
        saveTrial(t.n);
        if (lockBtn) lockBtn.disabled = !allWritten();
      },
    }))),
    locked
      ? el('div.stack', {}, [
        ...fb.outcome.map((f) => (f.type === 'binary'
          ? el('div.stack-sm', {}, [
            el('span.field-label', { text: f.label }),
            binary({
              value: st.negotiation.outcome[f.id] ?? null,
              yes: 'Held', no: 'Moved',
              onChange: (v) => { st.negotiation.outcome[f.id] = v; saveTrial(t.n); ctx.rerender(); },
            }),
          ])
          : field(f.label, textArea({
            value: st.negotiation.outcome[f.id] || '',
            rows: 3,
            onInput: (v) => { st.negotiation.outcome[f.id] = v; saveTrial(t.n); },
          })))),
      ])
      : (lockBtn = el('button.btn.btn--primary', {
        text: 'Lock the terms and start',
        disabled: !allWritten(),
        onclick: async () => {
          const ok = await confirmAction({
            title: 'Lock these terms?',
            body: 'Your target, walk-away point, their incentive and your alternative become read-only. That is the whole point of writing them beforehand.',
            confirmLabel: 'Lock them',
          });
          if (!ok) return;
          st.negotiation.lockedAt = Date.now();
          saveTrial(t.n);
          vibrate([16, 60, 16]);
          ctx.rerender();
          toast('Terms locked.', 'good');
        },
      })),
  ]);

  return node;
}

/* ------------------------------------------------------- trial 3's toast */

function toastBuilder(t, ctx) {
  const st = trialState(t.n);
  const noNotes = !!st.noNotes;
  const rehearsal = countdown({ seconds: 90, label: 'rehearse', size: 76 });

  const beats = el('div.beats', { dataset: { nonotes: String(noNotes) } },
    t.structure.map((b) => el('div.beat', {}, [
      el('span.beat-label', { text: b.label }),
      el('div.beat-glyph', { text: b.label[0] }),
      el('div.beat-text', {}, textArea({
        value: st.structure[b.id] || '',
        rows: 3,
        placeholder: '—',
        onInput: (v) => { st.structure[b.id] = v; saveTrial(t.n); },
      })),
    ])));

  return el('div.stack', {}, [
    el('div.panel.panel--quiet', {}, [
      el('div.row-between', {}, [
        el('span.panel-title', { text: 'Structure' }),
        el('button.btn.btn--sm', {
          text: noNotes ? 'Show the words' : 'No-notes mode',
          onclick: () => { st.noNotes = !noNotes; saveTrial(t.n); ctx.rerender(); },
        }),
      ]),
      el('p.panel-note', { text: 'Situation → obstacle → decision → consequence. In no-notes mode only the four beats remain.' }),
      beats,
      el('div.row.wrap', { style: { gap: '1rem' } }, [
        rehearsal.root,
        el('span.tiny.faint', { text: 'Ninety seconds is a toast. Longer is a lecture.' }),
      ]),
    ]),
    el('div.panel.panel--quiet', {}, [
      el('span.panel-title', { text: 'Afterwards' }),
      ...t.after.map((f) => (f.type === 'binary'
        ? el('div.stack-sm', {}, [
          el('span.field-label', { text: f.label }),
          binary({
            value: st.after[f.id] ?? null,
            yes: 'Yes', no: 'No',
            onChange: (v) => {
              st.after[f.id] = v; saveTrial(t.n); ctx.rerender();
              if (f.invert && v) toast('Noted. The apology is the tell — worth a line in tonight\'s log.', 'bad');
            },
          }),
          f.invert && st.after[f.id] === true
            ? el('span.tiny', { style: { color: 'var(--wine)' }, text: 'The apology is the tell that you don\'t think you\'ve earned the room.' })
            : null,
        ])
        : field(f.label, textArea({
          value: st.after[f.id] || '',
          rows: 2,
          onInput: (v) => { st.after[f.id] = v; saveTrial(t.n); },
        })))),
    ]),
  ]);
}

/* -------------------------------------------------- trial 4's safety gate */

function mountainGate(t, ctx) {
  const st = trialState(t.n);
  const allChecked = t.gate.items.every((i) => st.gate[i.id]
    && (!i.requiresName || (st.gateName || '').trim()));

  return el('div.stack', {}, [
    el(`div.panel${allChecked ? '.panel--held' : '.panel--warn'}`, {}, [
      el('span.panel-title', { text: t.gate.title }),
      ...t.gate.items.map((i) => el('div.stack-sm', {}, [
        checkbox({
          label: i.label,
          checked: !!st.gate[i.id],
          onChange: (v) => { st.gate[i.id] = v; saveTrial(t.n); ctx.rerender(); },
        }),
        i.requiresName && st.gate[i.id]
          ? field('Who you told', textInput({
            value: st.gateName || '',
            placeholder: 'Name, and how they can reach you',
            onInput: (v) => { st.gateName = v; saveTrial(t.n); },
          }))
          : null,
      ])),
      !allChecked
        ? el('span.tiny', { style: { color: 'var(--bronze)' }, text: 'Weather turns fast above 3,500 m and the north summit is a real scramble. Finish this before you go.' })
        : null,
    ]),
    el('div.panel.panel--quiet', {}, [
      el('span.field-label', { text: 'The bonus' }),
      el('p.panel-note', { text: t.bonus }),
      checkbox({
        label: 'I was the person who said it',
        witnessed: true,
        checked: !!st.bonusDone,
        onChange: (v) => { st.bonusDone = v; saveTrial(t.n); ctx.rerender(); },
      }),
    ]),
  ]);
}

/* ------------------------------------------------------------ trial card */

function trialCard(t, ctx) {
  const st = trialState(t.n);
  const today = currentDay();
  const date = dateOfDay(t.day);
  const sealed = today < t.day;
  const isToday = today === t.day;

  const head = el('div.row.wrap', {}, [
    el('span.badge.badge--wine', { text: `Trial ${t.n}` }),
    el('span.panel-title', { text: t.name }),
    el('span.grow'),
    el('span.trial-when', { text: `Day ${t.day} · ${formatDate(date)}` }),
    st.done ? el('span.badge.badge--verdigris', { text: 'Done' }) : null,
  ]);

  if (sealed) {
    return el('div.panel.panel--trial.panel--sealed', {}, [
      head,
      el('div.trial-locked', {}, [
        seal(false),
        el('div.stack-sm', {}, [
          el('span.small.muted', { text: t.text }),
          el('span.tiny.faint', { text: `Opens in ${t.day - today} day${t.day - today === 1 ? '' : 's'}.` }),
        ]),
      ]),
    ]);
  }

  const body = el('div.stack', {}, [
    head,
    isToday ? el('span.badge.badge--bronze', { text: 'Today' }) : null,
    el('p.panel-note', { text: t.text }),
    ...fieldsFor(t, st, ctx),
    witnesses(t, ctx),
  ]);

  if (t.n === 1) body.append(weekOneReview(t, ctx));
  if (t.n === 2) body.append(negotiation(t, ctx));
  if (t.n === 3) body.append(toastBuilder(t, ctx));
  if (t.n === 4) body.append(mountainGate(t, ctx));

  body.append(el('div.row.wrap', { style: { gap: '0.75rem' } }, [
    checkbox({
      label: 'Trial complete',
      witnessed: true,
      checked: st.done,
      onChange: (v) => {
        st.done = v;
        st.completedAt = v ? Date.now() : null;
        saveTrial(t.n);
        ctx.rerender();
        if (v && !st.witnesses?.length) toast('Completed, but no witnesses recorded.', 'bad');
        else if (v) toast('Trial recorded.', 'good');
      },
    }),
  ]));

  const seg = el(`div.panel.panel--trial${st.done ? ' panel--held' : ''}`, {}, body);
  if (isToday) {
    const s = seal(true);
    s.classList.add('seal--breaking');
    seg.prepend(s);
  }
  return seg;
}

export function trialsView(ctx) {
  const done = TRIALS.filter((t) => trialState(t.n).done).length;
  const withWitnesses = TRIALS.filter((t) => trialState(t.n).witnesses?.length).length;

  return el('div.view', {}, [
    el('div.stack-sm', {}, [
      el('h2', { text: 'The trials' }),
      el('p.muted.small', {
        text: 'Four dated events with witnesses and a real chance of going badly. Nothing in the constants or the drills can prove anything on its own.',
      }),
    ]),
    el('div.stat-grid', {}, [
      el('div.stat', {}, [
        el('span.stat-value', { text: `${done}/4` }),
        el('span.stat-label', { text: 'Completed' }),
      ]),
      el('div.stat', {}, [
        el('span.stat-value', { text: `${withWitnesses}/4` }),
        el('span.stat-label', { text: 'With witnesses' }),
      ]),
    ]),
    ...TRIALS.map((t) => trialCard(t, ctx)),
  ]);
}
