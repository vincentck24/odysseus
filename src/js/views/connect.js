/**
 * views/connect.js — the only screen you see before the log.
 *
 * Two states, and which one shows depends on what the device is missing:
 *   no Firebase config → the one-time setup, with the console checklist
 *   no code            → four digits, entered once and remembered after
 *
 * Deliberately blunt about what the code does, because it is the only thing
 * between this log and anyone who guesses it.
 */

import { el, field, textInput, textArea, toast, vibrate } from '../ui.js';
import { SYNC, syncStatus, connect, saveConfig, initSync } from '../sync.js';
import { randomCode, normaliseCode } from '../mapping.js';
import { ONE_RULE } from '../content.js';

const RULES_BLOCK = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /protocols/{code} {
      allow get, create, update: if request.auth != null;
      allow list: if false;
      match /{document=**} {
        allow read, write: if request.auth != null;
      }
    }
  }
}`;

function shell(children) {
  return el('div.view.connect', {}, [
    el('div.stack-sm', {}, [
      el('span.eyebrow', { text: 'The Odysseus Protocol' }),
      el('h1', { text: 'Thirty days' }),
      el('p.quote', { text: ONE_RULE }),
    ]),
    ...children,
  ]);
}

/* ------------------------------------------------------- first-time setup */

function configView(ctx) {
  let pasted = '';
  const box = textArea({
    value: '',
    rows: 8,
    mono: true,
    placeholder: 'const firebaseConfig = {\n  apiKey: "…",\n  authDomain: "…",\n  projectId: "…",\n  appId: "…"\n};',
    onInput: (v) => { pasted = v; go.disabled = !v.trim(); },
  });

  const go = el('button.btn.btn--primary', {
    text: 'Connect',
    disabled: true,
    onclick: async () => {
      const saved = saveConfig(pasted);
      if (!saved) {
        toast('That does not look like a Firebase config.', 'bad');
        return;
      }
      toast('Config saved. Connecting…', 'good');
      await initSync();
      ctx.rerender();
    },
  });

  const step = (n, text, detail) => el('div.step', { dataset: { filled: 'true' } }, [
    el('span.step-n', { text: String(n) }),
    el('div.stack-sm', {}, [
      el('span.small', { text }),
      detail ? el('span.tiny.faint', { text: detail }) : null,
    ]),
  ]);

  return shell([
    el('div.panel', {}, [
      el('span.panel-title', { text: 'One-time setup' }),
      el('p.panel-note', {
        text: 'This app keeps your log in your own Firebase project. It takes about five minutes, once, and then no device ever asks again.',
      }),
      el('div.steps', {}, [
        step(1, 'console.firebase.google.com → Add project', 'Call it odysseus-protocol.'),
        step(2, 'Build → Firestore Database → Create', 'Production mode. Region eur3 (Europe).'),
        step(3, 'Build → Authentication → Sign-in method → Anonymous → Enable',
          'This is what lets the app read anything at all.'),
        step(4, 'Firestore → Rules → paste the block below → Publish'),
        step(5, 'Authentication → Settings → Authorized domains → Add vincentck24.github.io'),
        step(6, 'Project settings → Your apps → Web → copy the firebaseConfig block'),
      ]),
    ]),

    el('div.panel', {}, [
      el('div.row-between', {}, [
        el('span.field-label', { text: 'Step 4 — the rules' }),
        el('button.btn.btn--sm', {
          text: 'Copy',
          onclick: async () => {
            try {
              await navigator.clipboard.writeText(RULES_BLOCK);
              toast('Rules copied.', 'good');
            } catch {
              toast('Select the text and copy it.', 'bad');
            }
          },
        }),
      ]),
      el('pre.rules-block', {}, el('code', { text: RULES_BLOCK })),
      el('span.tiny.faint', {
        text: 'The line that denies list is deliberate: without it, anyone could ask Firestore for every code at once.',
      }),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'Step 6 — paste the config' }),
      el('p.panel-note', {
        text: 'Paste the whole block from the console. These values are not secrets — a web API key names the project, it does not open it. The rules above do the protecting.',
      }),
      box,
      el('div.row', {}, [go]),
    ]),
  ]);
}

/* ----------------------------------------------------------- the four digits */

function codeView(ctx) {
  let value = '';
  const help = el('span.tiny.faint', { text: 'Four digits. You enter this once on each device.' });

  const input = el('input.code-input', {
    type: 'text',
    inputmode: 'numeric',
    autocomplete: 'one-time-code',
    maxlength: 4,
    'aria-label': 'Four-digit code',
    placeholder: '– – – –',
    oninput: (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
      value = e.target.value;
      go.disabled = value.length !== 4;
      help.textContent = value.length === 4
        ? 'Ready.'
        : 'Four digits. You enter this once on each device.';
    },
  });

  const go = el('button.btn.btn--primary.btn--block', {
    text: 'Open the log',
    disabled: true,
    onclick: async () => {
      const codeValue = normaliseCode(value);
      if (!codeValue) return;
      go.disabled = true;
      go.textContent = 'Connecting…';
      const result = await connect(codeValue);
      if (!result.ok) {
        toast(result.error, 'bad');
        go.disabled = false;
        go.textContent = 'Open the log';
        return;
      }
      vibrate([14, 50, 14]);
      ctx.onConnected();
    },
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && value.length === 4) go.click();
  });

  return shell([
    el('div.panel', {}, [
      el('span.panel-title', { text: 'Your code' }),
      el('p.panel-note', {
        text: 'The same four digits on your phone and your laptop open the same log. Enter it once here and this device remembers it.',
      }),
      el('div.code-row', {}, [
        input,
        el('button.btn.btn--ghost', {
          text: 'Suggest one',
          onclick: () => {
            const suggestion = randomCode();
            input.value = suggestion;
            value = suggestion;
            go.disabled = false;
            help.textContent = `Write ${suggestion} down somewhere. Losing it loses the log.`;
          },
        }),
      ]),
      help,
      go,
    ]),

    el('div.panel.panel--warn', {}, [
      el('span.panel-title', { text: 'What the code protects' }),
      el('p.panel-note', {
        text: 'The code is the only lock on this log — there are ten thousand of them, and anyone who has yours can read everything in it. Do not reuse your matrix codename, and treat it like the log itself.',
      }),
    ]),
  ]);
}

/* ---------------------------------------------------------------- offline */

function localView(ctx, detail) {
  return shell([
    el('div.panel.panel--trial', {}, [
      el('span.panel-title', { text: 'Firebase is not answering' }),
      el('p.panel-note', { text: detail || 'Could not reach Firebase.' }),
      el('p.panel-note', {
        text: 'You can still work — the log is kept on this device and will sync once the connection returns. Export from Settings if you would rather not rely on that.',
      }),
      el('div.row.wrap', { style: { gap: '0.5rem' } }, [
        el('button.btn.btn--primary', {
          text: 'Try again',
          onclick: async () => { await initSync(); ctx.rerender(); },
        }),
        el('button.btn', { text: 'Work offline', onclick: () => ctx.onConnected() }),
      ]),
    ]),
  ]);
}

export function connectView(ctx) {
  const { status, detail } = syncStatus();
  if (status === SYNC.NEEDS_CONFIG) return configView(ctx);
  if (status === SYNC.LOCAL) return localView(ctx, detail);
  return codeView(ctx);
}
