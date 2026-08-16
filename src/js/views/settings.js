/**
 * views/settings.js — theme, motion, backup, and the storage truth.
 *
 * The export block sits near the top rather than buried at the bottom: this
 * app holds thirty days of work in one browser, and that is worth being
 * blunt about.
 */

import {
  el, field, textInput, textArea, toast, dialog, confirmAction, checkbox,
} from '../ui.js';
import {
  state, save, resetAll, storageHealth, tier, TIER, currentDay,
} from '../state.js';
import { exportJSON, exportMarkdown, importJSON, daysSinceExport, toJSON } from '../export.js';
import { TOTAL_DAYS, formatDate, dateOfDay } from '../schedule.js';
import { audio } from '../storage.js';
import { syncStatus, disconnect, markAllDirty, flushDirty, SYNC } from '../sync.js';

function applyTheme(value) {
  state.settings.theme = value;
  if (value === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = value;
  save();
}

function applyMotion(off) {
  state.settings.reduceMotion = off;
  if (off) document.documentElement.dataset.motion = 'off';
  else delete document.documentElement.dataset.motion;
  save();
}

export function initSettings() {
  if (state.settings.theme && state.settings.theme !== 'system') {
    document.documentElement.dataset.theme = state.settings.theme;
  }
  if (state.settings.reduceMotion) document.documentElement.dataset.motion = 'off';
}

function syncBlock(ctx) {
  const { status, code, detail } = syncStatus();
  const live = status === SYNC.LIVE;

  return el(`div.panel${live ? '.panel--held' : ''}`, {}, [
    el('div.row-between', {}, [
      el('span.panel-title', { text: 'Sync' }),
      el('span.sync-pill', { dataset: { state: status } }, [
        el('span.sync-dot'),
        el('span', {
          text: live ? `Synced · ${code}`
            : status === SYNC.LOCAL ? 'This device only'
              : 'Not connected',
        }),
      ]),
    ]),
    el('p.panel-note', {
      text: live
        ? 'Changes appear on your other devices within a second or two, and are queued if you go offline.'
        : detail || 'The log is kept on this device. Enter your code to sync it.',
    }),
    live
      ? el('div.row.wrap', { style: { gap: '0.5rem' } }, [
        el('button.btn.btn--sm', {
          text: 'Push everything now',
          onclick: async () => {
            markAllDirty();
            await flushDirty();
            toast('Pushed.', 'good');
          },
        }),
        el('button.btn.btn--sm.btn--danger', {
          text: 'Use a different code',
          onclick: async () => {
            const ok = await confirmAction({
              title: 'Disconnect this device?',
              body: 'The log stays on the server under the current code. This device stops syncing until you enter a code again.',
              confirmLabel: 'Disconnect',
              danger: true,
            });
            if (!ok) return;
            disconnect();
            ctx.rerender();
          },
        }),
      ])
      : null,
    live
      ? el('span.tiny.faint', {
        text: 'Anyone with this code can read the log. Four digits is ten thousand guesses — keep it to yourself.',
      })
      : null,
  ]);
}

function storageBlock() {
  const h = storageHealth;
  const cls = h.verdict === 'ok' ? 'storage-note storage-note--ok'
    : h.verdict === 'unproven' ? 'storage-note storage-note--unproven'
      : 'storage-note';
  return el('div.panel', {}, [
    el('span.panel-title', { text: 'Where this is saved' }),
    el(`div.${cls.split(' ').join('.')}`, {}, [
      el('div.stack-sm', {}, [
        el('strong', {
          text: h.verdict === 'ok' ? 'Saved on this device'
            : h.verdict === 'unproven' ? 'Writable — not yet confirmed'
              : h.verdict === 'session' ? 'Session only'
                : 'Not saving',
        }),
        el('span.small', { text: h.message }),
      ]),
    ]),
    el('span.tiny.faint', {
      text: 'Storage is per-site. If you also open this from another address, the two keep separate logs — pick one and stay on it for the thirty days.',
    }),
  ]);
}

function backupBlock(ctx) {
  const since = daysSinceExport();
  const stale = since >= 7;

  const showText = (title, text) => dialog(({ box, close }) => {
    box.append(
      el('h3', { text: title }),
      el('p.small.muted', { text: 'Select all and copy, then save it somewhere.' }),
      el('textarea.textarea.textarea--log', { value: text, rows: 14, readonly: true }),
      el('button.btn', { text: 'Close', onclick: close }),
    );
  });

  return el(`div.panel${stale ? '.panel--warn' : ''}`, {}, [
    el('span.panel-title', { text: 'Backup' }),
    el('p.panel-note', {
      text: stale
        ? `No export in ${since === Infinity ? 'this protocol' : `${since} days`}. A month of work living in one browser is one cleared cache away from gone.`
        : `Last export ${since === 0 ? 'today' : `${since} day${since === 1 ? '' : 's'} ago`}.`,
    }),
    el('div.row.wrap', { style: { gap: '0.5rem' } }, [
      el('button.btn.btn--primary', {
        text: 'Export everything (JSON)',
        onclick: async () => {
          const { route, text } = await exportJSON();
          if (route === 'download') toast('Exported.', 'good');
          else if (route === 'clipboard') toast('Copied to the clipboard.', 'good');
          else showText('Your data', text);
          ctx.rerender();
        },
      }),
      el('button.btn', {
        text: 'The log as Markdown',
        onclick: async () => {
          const { route, text } = await exportMarkdown();
          if (route === 'download') toast('Exported.', 'good');
          else if (route === 'clipboard') toast('Copied to the clipboard.', 'good');
          else showText('The log', text);
        },
      }),
      el('button.btn.btn--ghost', {
        text: 'Show the raw data',
        onclick: () => showText('Your data', toJSON()),
      }),
    ]),
    el('hr.divider'),
    el('span.field-label', { text: 'Restore' }),
    el('div.row.wrap', { style: { gap: '0.5rem' } }, [
      el('label.btn', {}, [
        'Import a file',
        el('input', {
          type: 'file', accept: 'application/json,.json',
          style: { display: 'none' },
          onchange: async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const parsed = importJSON(await file.text());
              const ok = await confirmAction({
                title: 'Replace everything?',
                body: 'The current log is overwritten by the file. This cannot be undone.',
                confirmLabel: 'Replace',
                danger: true,
              });
              if (!ok) return;
              Object.assign(state, parsed);
              save({ immediate: true });
              markAllDirty();
              await flushDirty();
              toast('Restored.', 'good');
              ctx.rerender();
            } catch (err) {
              toast(err.message || 'That file could not be read.', 'bad');
            }
          },
        }),
      ]),
      el('button.btn.btn--ghost', {
        text: 'Paste it instead',
        onclick: () => dialog(({ box, close }) => {
          let text = '';
          box.append(
            el('h3', { text: 'Paste an export' }),
            el('textarea.textarea.textarea--log', {
              rows: 12, placeholder: '{ "version": 1, … }',
              oninput: (e) => { text = e.target.value; },
            }),
            el('button.btn.btn--primary', {
              text: 'Restore',
              onclick: async () => {
                try {
                  const parsed = importJSON(text);
                  Object.assign(state, parsed);
                  save({ immediate: true });
                  markAllDirty();
                  await flushDirty();
                  close();
                  toast('Restored.', 'good');
                  ctx.rerender();
                } catch (err) {
                  toast(err.message || 'That is not valid JSON.', 'bad');
                }
              },
            }),
          );
        }),
      }),
    ]),
  ]);
}

export function settingsView(ctx) {
  const s = state.settings;
  const themeBtn = (value, label) => el('button.btn.btn--sm', {
    text: label,
    'aria-pressed': String(s.theme === value),
    class: s.theme === value ? 'btn--primary' : '',
    onclick: () => { applyTheme(value); ctx.rerender(); },
  });

  return el('div.view', {}, [
    el('h2', { text: 'Settings' }),

    syncBlock(ctx),
    storageBlock(),
    backupBlock(ctx),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'Appearance' }),
      el('div.row.wrap', { style: { gap: '0.5rem' } }, [
        themeBtn('system', 'System'), themeBtn('dark', 'Dark'), themeBtn('light', 'Light'),
      ]),
      checkbox({
        label: 'Reduce motion',
        sub: 'Turns off every animation, independent of your system setting.',
        checked: !!s.reduceMotion,
        onChange: (v) => { applyMotion(v); ctx.rerender(); },
      }),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'Preview another day' }),
      el('p.panel-note', {
        text: 'Look ahead at what a day asks for, without pretending it is that day. Anything you write while previewing is still written to that day.',
      }),
      el('div.row.wrap', { style: { gap: '0.5rem' } }, [
        el('input.input', {
          type: 'number', min: 1, max: TOTAL_DAYS,
          value: String(s.timeTravel || ''),
          placeholder: 'Day 1–30',
          style: { maxWidth: '8rem' },
          oninput: (e) => {
            const v = Number(e.target.value);
            s.timeTravel = v >= 1 && v <= TOTAL_DAYS ? v : null;
            save();
          },
        }),
        el('button.btn.btn--sm', {
          text: 'Preview',
          onclick: () => { ctx.goDay(s.timeTravel || 1); ctx.go('today'); },
        }),
        s.timeTravel
          ? el('button.btn.btn--sm.btn--ghost', {
            text: 'Back to the real date',
            onclick: () => { s.timeTravel = null; save(); ctx.rerender(); },
          })
          : null,
      ]),
      s.timeTravel
        ? el('span.tiny', {
          style: { color: 'var(--bronze)' },
          text: `Previewing day ${s.timeTravel} — ${formatDate(dateOfDay(s.timeTravel))}. Turn this off before you log for real.`,
        })
        : null,
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'The protocol' }),
      el('p.panel-note', {
        text: `Day 1 · ${formatDate(dateOfDay(1), { year: true })}. Day 30 · ${formatDate(dateOfDay(30), { year: true })}. Retest: the solo trip, 8–18 Oct.`,
      }),
      el('span.tiny.faint', {
        text: 'Recordings stay on this device and are never uploaded. The app makes no network requests.',
      }),
    ]),

    el('div.panel', {}, [
      el('span.panel-title', { text: 'Start over' }),
      el('p.panel-note', { text: 'Deletes the whole log and every kept recording. Export first.' }),
      el('button.btn.btn--danger', {
        text: 'Erase everything',
        onclick: async () => {
          const ok = await confirmAction({
            title: 'Erase the whole protocol?',
            body: 'Every day, every trial, every recording. There is no undo and no copy anywhere else.',
            confirmLabel: 'Erase it',
            danger: true,
          });
          if (!ok) return;
          const keys = await audio.keys();
          for (const k of keys || []) await audio.del(k);
          resetAll();
          toast('Erased.', 'bad');
          ctx.go('today');
        },
      }),
    ]),
  ]);
}
