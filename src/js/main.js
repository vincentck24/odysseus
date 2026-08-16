/**
 * main.js — the shell: navigation, the router, keyboard shortcuts.
 *
 * Views are plain functions returning a DOM node. Navigating rebuilds the
 * active view; there is no virtual DOM and nothing to reconcile, because the
 * whole app is one screen's worth of state at a time.
 */

import { el, svg, ICONS, toast, dialog, closeDialog, clearNode, debounce } from './ui.js';
import {
  state, save, flush, currentDay, position, dayProgress, setupComplete,
  storageHealth, trialStats, failureModes,
} from './state.js';
import {
  TOTAL_DAYS, POSITION, planFor, formatDate, dateOfDay, TRIAL_DAYS, RETEST,
} from './schedule.js';
import { todayView } from './views/today.js';
import { journeyView } from './views/journey.js';
import { trialsView } from './views/trials.js';
import { readingView } from './views/reading.js';
import { evidenceView } from './views/evidence.js';
import { ithacaView } from './views/ithaca.js';
import { odysseusDayView, auditView } from './views/finale.js';
import { settingsView, initSettings } from './views/settings.js';
import { daysSinceExport } from './export.js';

const NAV = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'journey', label: 'Voyage', icon: 'journey' },
  { id: 'trials', label: 'Trials', icon: 'trials' },
  { id: 'reading', label: 'Reading', icon: 'reading' },
  { id: 'evidence', label: 'Evidence', icon: 'evidence' },
  { id: 'ithaca', label: 'Ithaca', icon: 'ithaca' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

const VIEWS = {
  today: todayView,
  journey: journeyView,
  trials: trialsView,
  reading: readingView,
  evidence: evidenceView,
  ithaca: ithacaView,
  settings: settingsView,
  odysseus: odysseusDayView,
  audit: auditView,
};

let route = 'today';
let viewDay = Math.min(Math.max(currentDay(), 1), TOTAL_DAYS);

const main = el('main.main');
const railNav = el('nav.rail', { 'aria-label': 'Sections' });
const tabbar = el('nav.tabbar', { 'aria-label': 'Sections' });

const ctx = {
  get viewDay() { return viewDay; },
  go(next) {
    route = next;
    render();
    main.scrollIntoView?.({ block: 'start' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  },
  goDay(n) {
    viewDay = Math.min(Math.max(n, 1), TOTAL_DAYS);
    route = 'today';
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  },
  rerender: () => render(),
  scheduleRerender: debounce(() => render(), 700),
};

/* ------------------------------------------------------------------- nav */

function trialBadgeCount() {
  return trialStats().filter((t) => (t.past || t.today) && !t.done).length;
}

function navCount(id) {
  if (id === 'trials') {
    const n = trialBadgeCount();
    return n ? String(n) : null;
  }
  if (id === 'today') {
    const p = dayProgress(currentDay());
    return p.total ? `${p.done}/${p.total}` : null;
  }
  if (id === 'ithaca') return setupComplete().all ? null : '!';
  if (id === 'evidence') {
    const n = failureModes().filter((f) => f.triggered).length;
    return n ? String(n) : null;
  }
  return null;
}

function buildNav() {
  clearNode(railNav);
  clearNode(tabbar);

  railNav.append(
    el('div.stack-sm', { style: { marginBottom: '1rem' } }, [
      el('div.serif', { style: { fontSize: 'var(--t-md)', fontWeight: '600' }, text: 'Odysseus' }),
      el('div.tiny.faint', { text: `Day ${currentDay()} of ${TOTAL_DAYS}` }),
    ])
  );

  for (const item of NAV) {
    const count = navCount(item.id);
    railNav.append(el('button.rail-link', {
      type: 'button',
      'aria-current': route === item.id ? 'page' : null,
      onclick: () => ctx.go(item.id),
    }, [
      ICONS[item.icon](),
      el('span', { text: item.label }),
      count ? el('span.rail-count', { text: count }) : null,
    ]));

    tabbar.append(el('button.tab', {
      type: 'button',
      'aria-current': route === item.id ? 'page' : null,
      onclick: () => ctx.go(item.id),
    }, [
      ICONS[item.icon](),
      el('span', { text: item.label }),
      count && count !== `${dayProgress(currentDay()).done}/${dayProgress(currentDay()).total}`
        ? el('span.tab-dot')
        : null,
    ]));
  }

  railNav.append(el('div', { style: { marginTop: 'auto' } }, [
    el('button.rail-link', {
      type: 'button',
      onclick: openPalette,
    }, [el('span', { text: 'Search' }), el('span.rail-count', { text: '/' })]),
  ]));
}

/* -------------------------------------------------------- special routes */

/**
 * Day 29 and Day 30 have their own programme, so on those days the Today tab
 * opens them instead of the standard card stack.
 */
function resolveView() {
  if (route === 'today') {
    if (viewDay === 29) return odysseusDayView;
    if (viewDay === 30) return auditView;
  }
  return VIEWS[route] || todayView;
}

function banner() {
  const pos = position();
  const nodes = [];

  if (pos.state === POSITION.AFTER) {
    const r = pos.retest;
    nodes.push(el('div.panel.panel--warn', {}, [
      el('span.panel-title', { text: 'The thirty days are done' }),
      el('p.panel-note', {
        text: r === 'past' ? 'The retest window has passed.'
          : r?.open ? 'The retest window is open now — 8 to 18 October.'
            : `The retest is in ${r.in} days: the solo trip, 8–18 October.`,
      }),
      el('button.btn.btn--sm', { text: 'Open the audit', onclick: () => ctx.goDay(30) }),
    ]));
  }

  if (storageHealth.verdict === 'none') {
    nodes.push(el('div.panel.panel--trial', {}, [
      el('span.panel-title', { text: 'Nothing is being saved' }),
      el('p.panel-note', { text: storageHealth.message }),
      el('button.btn.btn--sm', { text: 'Open backup', onclick: () => ctx.go('settings') }),
    ]));
  }

  if (state.settings.timeTravel) {
    nodes.push(el('div.panel.panel--warn', {}, [
      el('div.row-between', {}, [
        el('span.small', { text: `Previewing day ${state.settings.timeTravel}, not the real date.` }),
        el('button.btn.btn--sm', {
          text: 'Turn off',
          onclick: () => { state.settings.timeTravel = null; save(); ctx.goDay(currentDay()); },
        }),
      ]),
    ]));
  }

  const since = daysSinceExport();
  if (since >= 7 && Object.keys(state.days).length > 3 && route !== 'settings') {
    nodes.push(el('div.panel.panel--quiet', {}, [
      el('div.row-between', {}, [
        el('span.small.muted', { text: 'No backup in a week. This log lives in one browser.' }),
        el('button.btn.btn--sm', { text: 'Export', onclick: () => ctx.go('settings') }),
      ]),
    ]));
  }

  return nodes;
}

/* --------------------------------------------------------------- palette */

function commands() {
  const list = [
    ...NAV.map((n) => ({ label: n.label, hint: 'Go to', run: () => ctx.go(n.id) })),
    { label: 'Today', hint: 'Jump to the real date', run: () => ctx.goDay(currentDay()) },
    { label: 'Odysseus Day', hint: 'Day 29', run: () => ctx.goDay(29) },
    { label: 'The audit', hint: 'Day 30', run: () => ctx.goDay(30) },
  ];
  for (let n = 1; n <= TOTAL_DAYS; n++) {
    const p = planFor(n);
    list.push({
      label: `Day ${n}`,
      hint: `${formatDate(p.date)} · ${p.place}${p.trial ? ` · Trial ${p.trial}` : ''}`,
      run: () => ctx.goDay(n),
    });
  }
  return list;
}

function openPalette() {
  const all = commands();
  let active = 0;
  let filtered = all.slice(0, 12);

  dialog(({ box, close }) => {
    const list = el('div.palette-list');
    const input = el('input.palette-input', {
      type: 'text', placeholder: 'Jump to a day or a section…', 'aria-label': 'Search',
    });

    function paint() {
      clearNode(list);
      filtered.forEach((c, i) => {
        list.append(el('button.palette-item', {
          type: 'button',
          dataset: { active: String(i === active) },
          onclick: () => { close(); c.run(); },
        }, [
          el('span', { text: c.label }),
          el('span.tiny.faint', { text: c.hint }),
        ]));
      });
      if (!filtered.length) list.append(el('div.small.faint', { style: { padding: '0.75rem' }, text: 'Nothing matches.' }));
    }

    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      filtered = (q
        ? all.filter((c) => `${c.label} ${c.hint}`.toLowerCase().includes(q))
        : all).slice(0, 12);
      active = 0;
      paint();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, filtered.length - 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); const c = filtered[active]; if (c) { close(); c.run(); } }
    });

    paint();
    box.append(input, list);
  }, { className: 'palette-box', scrimClass: 'palette' });
}

/* ---------------------------------------------------------------- render */

function render() {
  buildNav();
  clearNode(main);
  const notices = banner();
  const view = resolveView()(ctx);
  if (notices.length) {
    // Banners share the view's measure so they line up with it rather than
    // running the full width of the window above a centred column.
    const wide = view.classList.contains('view--wide') ? 'banners--wide'
      : view.classList.contains('view--today') ? 'banners--today' : '';
    main.append(el('div.banners', { class: wide }, notices));
  }
  main.append(view);
}

/* ------------------------------------------------------------- shortcuts */

function isTyping(e) {
  const t = e.target;
  return t instanceof HTMLElement
    && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
}

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); openPalette(); }
    return;
  }
  if (isTyping(e)) return;
  if (e.key === '/') { e.preventDefault(); openPalette(); }
  else if (e.key === 'j') ctx.goDay(viewDay + 1);
  else if (e.key === 'k') ctx.goDay(viewDay - 1);
  else if (e.key === 't') ctx.goDay(currentDay());
  else if (e.key === 'g') ctx.go('journey');
  else if (e.key === 'e') ctx.go('evidence');
});

/* ------------------------------------------------------------------ boot */

function boot() {
  initSettings();

  const app = el('div.app', {}, [railNav, main]);
  document.body.append(app, tabbar);

  const pos = position();
  if (pos.state === POSITION.AFTER) viewDay = TOTAL_DAYS;
  else if (pos.state === POSITION.BEFORE) viewDay = 1;

  render();

  // A day's work is worth more than a debounce window.
  window.addEventListener('beforeunload', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });

  // Crossing midnight mid-session should move the app to the new day.
  let lastKnownDay = currentDay();
  setInterval(() => {
    const now = currentDay();
    if (now === lastKnownDay) return;
    lastKnownDay = now;
    if (!state.settings.timeTravel) {
      viewDay = Math.min(Math.max(now, 1), TOTAL_DAYS);
      render();
      toast(`Day ${now}.`);
    }
  }, 60000);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
