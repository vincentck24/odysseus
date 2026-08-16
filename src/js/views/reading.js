/**
 * views/reading.js — 24 books, 28 days, four rest days.
 *
 * Includes the honest control: when you fall behind, the remaining books
 * reflow across the remaining days instead of quietly accruing a debt you will
 * write off in week three.
 */

import { el, checkbox, toast, confirmAction } from '../ui.js';
import { state, day, setDay, hasDay, readingStats, currentDay, save } from '../state.js';
import { bookFor, planFor, formatDate, dateOfDay, TOTAL_DAYS, readingBlockFor } from '../schedule.js';
import { BOOKS, READING_WHY, TRANSLATIONS } from '../content.js';

export function readingView(ctx) {
  const stats = readingStats();
  const today = currentDay();
  const rest = state.settings.restDays;

  const rows = [];
  for (let n = 1; n <= TOTAL_DAYS; n++) {
    const b = bookFor(n, rest);
    if (b === null) continue;
    const done = hasDay(n) && day(n).book.done;
    rows.push(el('label.book', {
      dataset: { done: String(done), today: String(n === today) },
    }, [
      el('span.book-n', { text: String(b) }),
      el('span.grow.stack-sm', {}, [
        el('span.book-text', { text: BOOKS[b - 1] }),
        el('span.book-day', { text: `Day ${n} · ${formatDate(dateOfDay(n))}` }),
      ]),
      el('input', {
        type: 'checkbox',
        checked: done,
        'aria-label': `Book ${b} read`,
        onchange: (e) => {
          setDay(n, (x) => { x.book.done = e.target.checked; }, { field: 'book' });
          ctx.rerender();
        },
      }),
    ]));
  }

  const blocks = [1, 2, 3, 4].map((i) => {
    const block = [
      { days: '2–7', books: '1–6' },
      { days: '8–14', books: '7–12' },
      { days: '15–21', books: '13–18' },
      { days: '22–28', books: '19–24' },
    ][i - 1];
    return el('div.line-entry', {}, [
      el('span.line-day', { text: block.days }),
      el('div.stack-sm', {}, [
        el('span.small', { text: `Books ${block.books}` }),
        el('span.tiny.faint', { text: READING_WHY[i] }),
      ]),
    ]);
  });

  return el('div.view.view--wide', {}, [
    el('div.stack-sm', {}, [
      el('h2', { text: 'The Odyssey' }),
      el('p.muted.small', { text: '24 books, 28 days, four rest days built in.' }),
    ]),

    el('div.panel', {}, [
      el('div.row-between', {}, [
        el('span.field-label', { text: 'Progress' }),
        el('span.mono.small', { text: `${stats.done} / 24` }),
      ]),
      el('div.meter', {}, el('div.meter-fill', {
        class: stats.done >= stats.expected ? 'meter-fill--verdigris' : '',
        style: { width: `${(stats.done / 24) * 100}%` },
      })),
      stats.behind > 0
        ? el('div.stack-sm', {}, [
          el('span.small', {
            style: { color: 'var(--bronze)' },
            text: `${stats.behind} book${stats.behind === 1 ? '' : 's'} behind.`,
          }),
          el('button.btn.btn--sm', {
            text: 'Take today as a rest day and reflow',
            onclick: async () => {
              const ok = await confirmAction({
                title: 'Reflow the reading?',
                body: `Day ${today} becomes a rest day and the remaining books shift back one. Books at the far end may fall outside the thirty days — which is the honest consequence, not a bug.`,
                confirmLabel: 'Reflow',
              });
              if (!ok) return;
              state.settings.restDays = [...new Set([...rest, today])];
              save();
              ctx.rerender();
              toast('Reading reflowed.', 'good');
            },
          }),
        ])
        : el('span.tiny.faint', { text: stats.expected ? 'On schedule.' : 'Reading starts on day 2.' }),
      rest.length
        ? el('div.row.wrap', {}, [
          el('span.tiny.faint', { text: `Extra rest days: ${rest.join(', ')}` }),
          el('button.btn.btn--sm.btn--ghost', {
            text: 'Clear',
            onclick: () => { state.settings.restDays = []; save(); ctx.rerender(); },
          }),
        ])
        : null,
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'The reading map' }),
      ...blocks,
      el('p.panel-note', { text: TRANSLATIONS }),
    ]),

    el('div.stack-sm', {}, [
      el('span.field-label', { text: 'The books' }),
      el('div.books', {}, rows),
    ]),
  ]);
}
