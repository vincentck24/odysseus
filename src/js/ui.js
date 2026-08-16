/**
 * ui.js — DOM helpers and the small shared pieces: toasts, dialogs, the
 * countdown dials, the command palette, and the icon set.
 *
 * No framework. Views build elements and hand them back; the router swaps them.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** el('div.panel', {...}, [children]) — tag supports .class and #id shorthand. */
export function el(spec, props = null, children = null) {
  const [, tag = 'div', rest = ''] = /^([a-zA-Z0-9-]*)(.*)$/.exec(spec) || [];
  const node = document.createElement(tag || 'div');
  const classes = [];
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) {
    if (m[1] === '.') classes.push(m[2]);
    else node.id = m[2];
  }
  if (classes.length) node.className = classes.join(' ');
  applyProps(node, props);
  appendAll(node, children);
  return node;
}

export function svg(tag, props = null, children = null) {
  const node = document.createElementNS(SVG_NS, tag);
  applyProps(node, props, true);
  appendAll(node, children);
  return node;
}

function applyProps(node, props, isSvg = false) {
  if (!props) return;
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') {
      node.setAttribute('class', [node.getAttribute('class'), value].filter(Boolean).join(' '));
    } else if (key === 'text') {
      node.textContent = value;
    } else if (key === 'html') {
      node.innerHTML = value;
    } else if (key === 'style' && typeof value === 'object') {
      Object.assign(node.style, value);
    } else if (key === 'dataset') {
      for (const [k, v] of Object.entries(value)) {
        if (v !== null && v !== undefined) node.dataset[k] = v;
      }
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (!isSvg && key in node && key !== 'list' && key !== 'type') {
      node[key] = value;
    } else {
      node.setAttribute(key, value === true ? '' : value);
    }
  }
}

function appendAll(node, children) {
  if (children === null || children === undefined || children === false) return;
  if (Array.isArray(children)) {
    for (const c of children) appendAll(node, c);
    return;
  }
  node.append(children instanceof Node ? children : document.createTextNode(String(children)));
}

export function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

export function debounce(fn, ms = 300) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function vibrate(pattern) {
  try {
    if (document.documentElement.dataset.motion === 'off') return;
    navigator.vibrate?.(pattern);
  } catch { /* not supported, and it does not matter */ }
}

export function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}:${String(s % 60).padStart(2, '0')}` : String(s);
}

/* ------------------------------------------------------------------ icons */

const P = (d) => svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

export const ICONS = {
  today: () => svg('svg', { viewBox: '0 0 24 24', width: 24, height: 24 }, [
    P('M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1'),
    svg('circle', { cx: 12, cy: 12, r: 3.4, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6 }),
  ]),
  journey: () => svg('svg', { viewBox: '0 0 24 24', width: 24, height: 24 }, [
    svg('circle', { cx: 12, cy: 12, r: 8.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6 }),
    P('M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2'),
    P('M15.5 8.5l-2.2 5.3-5.3 2.2 2.2-5.3z'),
  ]),
  trials: () => svg('svg', { viewBox: '0 0 24 24', width: 24, height: 24 }, [
    P('M12 3l7 3v5.5c0 4.2-2.9 7.6-7 8.5-4.1-.9-7-4.3-7-8.5V6z'),
    P('M9.2 12.1l2 2 3.6-3.9'),
  ]),
  reading: () => svg('svg', { viewBox: '0 0 24 24', width: 24, height: 24 }, [
    P('M4 5.5h5.5A2.5 2.5 0 0 1 12 8v11a2 2 0 0 0-2-2H4z'),
    P('M20 5.5h-5.5A2.5 2.5 0 0 0 12 8v11a2 2 0 0 1 2-2h6z'),
  ]),
  evidence: () => svg('svg', { viewBox: '0 0 24 24', width: 24, height: 24 }, [
    P('M4 19.5h16'), P('M6.5 19.5V12M11 19.5V6.5M15.5 19.5v-5M20 19.5V9'),
  ]),
  ithaca: () => svg('svg', { viewBox: '0 0 24 24', width: 24, height: 24 }, [
    P('M4 20.5h16'), P('M6 20.5V10l6-5.5 6 5.5v10.5'), P('M10 20.5v-5h4v5'),
  ]),
  settings: () => svg('svg', { viewBox: '0 0 24 24', width: 24, height: 24 }, [
    svg('circle', { cx: 12, cy: 12, r: 3, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6 }),
    P('M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4L6 18M18 18l-1.6-1.6M7.6 7.6L6 6'),
  ]),
  prev: () => svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20 }, [P('M14.5 5.5L8 12l6.5 6.5')]),
  next: () => svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20 }, [P('M9.5 5.5L16 12l-6.5 6.5')]),
  close: () => svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20 }, [P('M6 6l12 12M18 6L6 18')]),
  mic: () => svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20 }, [
    P('M12 3.5a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-5 0V6A2.5 2.5 0 0 1 12 3.5z'),
    P('M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3'),
  ]),
  play: () => svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20 }, [P('M8 5.5l10 6.5-10 6.5z')]),
  check: () => svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20 }, [P('M5 12.5l4.5 4.5L19 7')]),
  knot: () => svg('svg', { viewBox: '0 0 32 32', class: 'mast-knot' }, [
    svg('path', { d: 'M8 11c4-4 12-4 16 0M8 21c4 4 12 4 16 0M11 8c-4 4-4 12 0 16M21 8c4 4 4 12 0 16' }),
  ]),
};

/* ----------------------------------------------------------------- toasts */

let toastHost = null;

export function toast(message, kind = '') {
  if (!toastHost) {
    toastHost = el('div.toasts', { role: 'status', 'aria-live': 'polite' });
    document.body.append(toastHost);
  }
  const node = el(`div.toast${kind ? ` toast--${kind}` : ''}`, { text: message });
  toastHost.append(node);
  setTimeout(() => {
    node.style.transition = 'opacity 200ms, transform 200ms';
    node.style.opacity = '0';
    node.style.transform = 'translateY(6px)';
    setTimeout(() => node.remove(), 220);
  }, 3400);
  return node;
}

/* ---------------------------------------------------------------- dialogs */

let openScrim = null;

export function dialog(build, { className = 'dialog', scrimClass = '' } = {}) {
  closeDialog();
  const box = el(`div.${className}`);
  const scrim = el(`div.scrim${scrimClass ? ` ${scrimClass}` : ''}`, {
    onclick: (e) => { if (e.target === scrim) closeDialog(); },
  }, box);
  const api = { box, scrim, close: closeDialog };
  build(api);
  document.body.append(scrim);
  document.body.style.overflow = 'hidden';
  openScrim = scrim;
  const focusable = box.querySelector('input, textarea, button, [tabindex]');
  focusable?.focus();
  return api;
}

export function closeDialog() {
  if (!openScrim) return;
  openScrim.remove();
  openScrim = null;
  document.body.style.overflow = '';
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDialog();
});

/** Replaces window.confirm, which the artifact sandbox may suppress. */
export function confirmAction({ title, body, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    dialog(({ box, close }) => {
      box.append(
        el('h3', { text: title }),
        el('p.small.muted', { text: body }),
        el('div.row', { style: { justifyContent: 'flex-end', gap: '0.5rem' } }, [
          el('button.btn.btn--ghost', { text: 'Cancel', onclick: () => { close(); resolve(false); } }),
          el(`button.btn${danger ? '.btn--danger' : '.btn--primary'}`, {
            text: confirmLabel,
            onclick: () => { close(); resolve(true); },
          }),
        ])
      );
    });
  });
}

/* --------------------------------------------------------------- the dial */

/**
 * A countdown dial. Used for the 10-second pause, the 90-second urge, the
 * ten-minute small-dread clock and the toast rehearsal — all the same object.
 */
export function countdown({ seconds, label, onDone, size = 84 }) {
  const r = size / 2 - 6;
  const circumference = 2 * Math.PI * r;
  const sweep = svg('circle', {
    class: 'timer-sweep', cx: size / 2, cy: size / 2, r,
    'stroke-dasharray': circumference, 'stroke-dashoffset': 0,
  });
  const readout = el('div.timer-readout', {}, [el('span', { text: fmtClock(seconds) })]);
  const dial = el('div.timer-dial', {}, [
    svg('svg', { viewBox: `0 0 ${size} ${size}` }, [
      svg('circle', { class: 'timer-track', cx: size / 2, cy: size / 2, r }),
      sweep,
    ]),
    readout,
  ]);
  // The caption sits under the dial: inside it, anything longer than a word
  // crowds the readout at this diameter.
  const root = el('div.timer', { dataset: { state: 'idle' } }, [
    dial,
    label ? el('span.timer-caption', { text: label }) : null,
  ]);

  let timer = null;
  let remaining = seconds;
  let running = false;

  function paint() {
    readout.firstChild.textContent = fmtClock(remaining);
    sweep.setAttribute('stroke-dashoffset', String(circumference * (1 - remaining / seconds)));
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    running = false;
  }

  function reset() {
    stop();
    remaining = seconds;
    root.dataset.state = 'idle';
    paint();
  }

  function start() {
    if (running) return reset();
    running = true;
    root.dataset.state = 'running';
    const endAt = Date.now() + remaining * 1000;
    timer = setInterval(() => {
      remaining = (endAt - Date.now()) / 1000;
      if (remaining <= 0) {
        remaining = 0;
        paint();
        stop();
        root.dataset.state = 'done';
        vibrate([28, 60, 28]);
        onDone?.();
        return;
      }
      paint();
    }, 100);
    paint();
  }

  dial.setAttribute('role', 'button');
  dial.setAttribute('tabindex', '0');
  dial.setAttribute('aria-label', `${label || 'Timer'}: ${seconds} seconds`);
  dial.style.cursor = 'pointer';
  dial.addEventListener('click', start);
  dial.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); }
  });

  paint();
  return { root, start, reset, stop, get running() { return running; } };
}

/* -------------------------------------------------------------- count up */

/** Counts a statistic up on first reveal. Skipped entirely if motion is off. */
export function countUp(node, target, { suffix = '', duration = 700 } = {}) {
  const reduced = document.documentElement.dataset.motion === 'off'
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || target === 0) {
    node.textContent = `${target}${suffix}`;
    return;
  }
  const start = performance.now();
  node.dataset.counting = 'true';
  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    node.textContent = `${Math.round(target * eased)}${suffix}`;
    if (t < 1) requestAnimationFrame(frame);
    else delete node.dataset.counting;
  }
  requestAnimationFrame(frame);
}

export function observeCountUp(root) {
  const targets = root.querySelectorAll('[data-countto]');
  if (!targets.length) return;
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const node = entry.target;
      countUp(node, Number(node.dataset.countto), { suffix: node.dataset.suffix || '' });
      io.unobserve(node);
    }
  }, { threshold: 0.4 });
  targets.forEach((t) => io.observe(t));
}

/** A stat that shows its true value immediately and animates up on reveal. */
export function countStat(value, label, suffix = '') {
  return el('div.stat', {}, [
    el('span.stat-value', { dataset: { countto: value, suffix }, text: `${value}${suffix}` }),
    el('span.stat-label', { text: label }),
  ]);
}

/* ------------------------------------------------------- form primitives */

export function field(label, control, hint = null) {
  return el('label.field', {}, [
    el('span.field-label', { text: label }),
    hint ? el('span.field-hint', { text: hint }) : null,
    control,
  ]);
}

/**
 * `onCommit` fires on change (blur or Enter), not on every keystroke. Anything
 * that would rebuild the view belongs there: re-rendering mid-sentence throws
 * the cursor out of the field the user is still typing in.
 */
export function textInput({ value = '', placeholder = '', onInput, onCommit, mono = false, readonly = false }) {
  return el(`input.input${mono ? '.input--log' : ''}`, {
    type: 'text', value, placeholder, readonly,
    oninput: (e) => onInput?.(e.target.value),
    onchange: (e) => onCommit?.(e.target.value),
  });
}

export function textArea({ value = '', placeholder = '', rows = 2, onInput, onCommit, mono = false, readonly = false }) {
  return el(`textarea.textarea${mono ? '.textarea--log' : ''}`, {
    value, placeholder, rows, readonly,
    oninput: (e) => onInput?.(e.target.value),
    onchange: (e) => onCommit?.(e.target.value),
  });
}

export function checkbox({ label, sub, checked, onChange, witnessed = false }) {
  const input = el('input', {
    type: 'checkbox', checked,
    onchange: (e) => { if (e.target.checked) vibrate(12); onChange?.(e.target.checked); },
  });
  return el(`label.check${witnessed ? '.check--witnessed' : ''}`, {}, [
    input,
    el('span.check-box', {}, svg('svg', { viewBox: '0 0 24 24' }, [
      svg('path', { d: 'M5.5 12.5l4 4 9-9.5' }),
    ])),
    el('span.check-body', {}, [
      el('span.check-label', { text: label }),
      sub ? el('span.check-sub', { text: sub }) : null,
    ]),
  ]);
}

export function binary({ value, onChange, yes = 'Held', no = 'Broken' }) {
  const make = (v, text) => el('button', {
    type: 'button',
    text,
    'aria-pressed': String(value === (v === 'yes')),
    dataset: { value: v },
    onclick: () => { vibrate(12); onChange?.(v === 'yes'); },
  });
  return el('div.binary', {}, [make('yes', yes), make('no', no)]);
}

export function tally({ won, lost, onChange, wonLabel = 'won', lostLabel = 'lost' }) {
  const cell = (kind, count, label) => el('div.row', {}, [
    el('span.tiny.faint', { style: { minWidth: '2.2rem' }, text: label }),
    el(`button.tally-btn.tally-btn--${kind}`, {
      type: 'button', text: '−', 'aria-label': `One fewer ${label}`,
      onclick: () => onChange(kind, -1),
    }),
    el(`span.tally-count.tally-count--${kind}`, { text: String(count) }),
    el(`button.tally-btn.tally-btn--${kind}`, {
      type: 'button', text: '+', 'aria-label': `One more ${label}`,
      onclick: () => { vibrate(10); onChange(kind, 1); },
    }),
  ]);
  return el('div.row.wrap', { style: { gap: '1rem' } }, [
    cell('won', won, wonLabel),
    cell('lost', lost, lostLabel),
  ]);
}
