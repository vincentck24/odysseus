/**
 * views/journey.js — the whole month at once.
 *
 * A thirty-segment ring, the route out to Yerevan and back, and a heatmap per
 * constant. The point of this screen is peripheral vision: which capacity is
 * quietly not happening, visible before day 30 rather than at it.
 */

import { el, svg, ICONS, observeCountUp, countStat } from '../ui.js';
import {
  state, dayProgress, constantsStatus, currentDay, hasDay, day, drillStats,
  trialStats, readingStats,
} from '../state.js';
import { fullPlan, planFor, formatDate, TOTAL_DAYS, TRIAL_DAYS } from '../schedule.js';
import { CONSTANTS, TRIALS } from '../content.js';

const TAU = Math.PI * 2;

function arcPath(cx, cy, rInner, rOuter, a0, a1) {
  const p = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = p(rOuter, a0);
  const [x1, y1] = p(rOuter, a1);
  const [x2, y2] = p(rInner, a1);
  const [x3, y3] = p(rInner, a0);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0} ${y0}A${rOuter} ${rOuter} 0 ${large} 1 ${x1} ${y1}` +
    `L${x2} ${y2}A${rInner} ${rInner} 0 ${large} 0 ${x3} ${y3}Z`;
}

function ring(ctx) {
  const size = 320;
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = 148;
  const rInner = 112;
  const gap = 0.012;
  const today = currentDay();
  const plans = fullPlan({ restDays: state.settings.restDays });

  const node = svg('svg', {
    class: 'ring', viewBox: `0 0 ${size} ${size}`,
    role: 'img', 'aria-label': 'Thirty days, filled as they complete',
  });

  plans.forEach((p, i) => {
    const a0 = -Math.PI / 2 + (i / TOTAL_DAYS) * TAU + gap;
    const a1 = -Math.PI / 2 + ((i + 1) / TOTAL_DAYS) * TAU - gap;
    const prog = dayProgress(p.day);
    const isToday = p.day === today;
    const isTrial = p.kind === 'trial';

    let fill = 'var(--line-soft)';
    if (prog.complete) fill = 'var(--verdigris)';
    else if (prog.ratio > 0) fill = 'var(--bronze-dim)';
    if (isTrial && !prog.complete) fill = 'var(--wine-wash)';
    if (isToday) fill = 'var(--bronze)';

    const seg = svg('path', {
      class: 'ring-seg',
      d: arcPath(cx, cy, rInner, isTrial ? rOuter + 8 : rOuter, a0, a1),
      fill,
      stroke: isTrial ? 'var(--wine)' : 'none',
      'stroke-width': isTrial ? 1 : 0,
    });
    seg.addEventListener('click', () => ctx.goDay(p.day));
    seg.append(svg('title', {
      text: `Day ${p.day} · ${formatDate(p.date)} · ${p.place}${isTrial ? ' · Trial' : ''} — ${prog.done}/${prog.total}`,
    }));
    node.append(seg);
  });

  const done = plans.filter((p) => dayProgress(p.day).complete).length;
  node.append(
    svg('text', { class: 'ring-center ring-center-num', x: cx, y: cy + 4, text: String(done) }),
    svg('text', { class: 'ring-center ring-center-label', x: cx, y: cy + 26, text: 'days complete' }),
  );
  return node;
}

function routeRail() {
  const today = Math.min(Math.max(currentDay(), 1), TOTAL_DAYS);
  const pct = (n) => `${((n - 1) / (TOTAL_DAYS - 1)) * 100}%`;

  const stops = [
    { day: 1, label: 'Mannheim', sub: 'Day 1' },
    { day: 12, label: 'Yerevan', sub: 'Day 12' },
    { day: 29, label: 'Mannheim', sub: 'Day 29' },
  ];

  return el('div.route', {}, [
    el('div.route-line', {}, [
      el('div.route-leg.route-leg--away', {
        style: { left: pct(12), width: `${((28 - 12) / (TOTAL_DAYS - 1)) * 100}%` },
      }),
      ...TRIAL_DAYS.map((d) => el('div', {
        style: {
          position: 'absolute', left: pct(d), top: '-3px', width: '2px', height: '8px',
          background: 'var(--wine)', transform: 'translateX(-50%)',
        },
        title: `Trial on day ${d}`,
      })),
      el('div.route-marker', { style: { left: pct(today) }, title: `Day ${today}` }),
      ...stops.map((s) => el('div.route-stop', { style: { left: pct(s.day) } }, [
        el('div.route-stop-tick'),
        el('div.tiny', { text: s.label }),
        el('div.tiny.faint', { text: s.sub }),
      ])),
    ]),
    el('div.route-labels'),
  ]);
}

function heatmap(ctx) {
  const today = currentDay();
  const rows = CONSTANTS.map((c) => {
    const cells = el('div.heat');
    for (let n = 1; n <= TOTAL_DAYS; n++) {
      const status = constantsStatus(n).items.find((i) => i.id === c.id);
      let bg = 'var(--line-soft)';
      if (status?.done === null) bg = 'transparent';
      else if (hasDay(n) && status?.done) bg = 'var(--verdigris)';
      else if (n < today) bg = 'var(--wine-wash)';
      const cell = el('div.heat-cell', {
        style: { background: bg, outline: n === today ? '1px solid var(--bronze)' : 'none' },
        title: `${c.name} · day ${n}`,
      });
      cell.addEventListener('click', () => ctx.goDay(n));
      cells.append(cell);
    }
    return [
      el('div.heat-row-label', {}, [
        el('span', { text: `${c.n}. ${c.name.length > 22 ? c.name.slice(0, 20) + '…' : c.name}` }),
      ]),
      cells,
    ];
  });

  const ds = drillStats();
  const drillCells = el('div.heat');
  for (let n = 1; n <= TOTAL_DAYS; n++) {
    const row = ds.rows.find((r) => r.day === n);
    let bg = 'transparent';
    if (row) bg = row.done ? 'var(--verdigris)' : n < today ? 'var(--wine-wash)' : 'var(--line-soft)';
    if (TRIAL_DAYS.includes(n)) bg = 'var(--wine)';
    drillCells.append(el('div.heat-cell', {
      style: { background: bg, outline: n === today ? '1px solid var(--bronze)' : 'none' },
      title: row ? `Drill ${row.id}, pass ${row.pass} · day ${n}` : TRIAL_DAYS.includes(n) ? `Trial · day ${n}` : `No drill · day ${n}`,
    }));
  }

  return el('div.heat-scroll', {}, el('div.heat-table', {}, [
    ...rows.flat(),
    el('div.heat-row-label', {}, el('span', { text: 'Rotating drill' })),
    drillCells,
  ]));
}

export function journeyView(ctx) {
  const today = currentDay();

  const view = el('div.view.view--wide', {}, [
    el('div.stack-sm', {}, [
      el('h2', { text: 'The voyage' }),
      el('p.muted.small', { text: 'Every day of the thirty. Tap any segment to open it.' }),
    ]),
    el('div.ring-wrap', {}, ring(ctx)),
    el('div.panel', {}, [
      el('span.field-label', { text: 'Mannheim → Yerevan → Mannheim' }),
      routeRail(),
      el('div.row.wrap', { style: { gap: '1rem', marginTop: '0.5rem' } }, [
        el('span.badge.badge--home', { text: 'Mannheim' }),
        el('span.badge.badge--away', { text: 'Yerevan · days 12–28' }),
        el('span.badge.badge--wine', { text: 'Trials' }),
      ]),
    ]),
    el('div.stat-grid', {}, [
      countStat(Math.min(today, TOTAL_DAYS), 'Days elapsed'),
      countStat(TOTAL_DAYS - Math.min(today, TOTAL_DAYS), 'Remaining'),
      countStat(trialStats().filter((t) => t.done).length, 'Trials done'),
      countStat(readingStats().done, 'Books read'),
    ]),
    el('div.panel', {}, [
      el('span.panel-title', { text: 'Every constant, every day' }),
      el('p.panel-note', { text: 'A gap in a row is a capacity being sampled rather than trained.' }),
      heatmap(ctx),
      el('div.row.wrap', { style: { gap: '1rem' } }, [
        el('span.tiny.faint', { text: '■ done' }),
        el('span.tiny.faint', { text: '■ missed' }),
        el('span.tiny.faint', { text: '■ ahead' }),
      ]),
    ]),
  ]);

  observeCountUp(view);
  return view;
}
