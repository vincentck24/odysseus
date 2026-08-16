/**
 * audio.js — one unscripted minute.
 *
 * Two behaviours, and the difference between them is the point:
 *
 *   kept      the Day 1 baseline and the Day 30 re-record, held in IndexedDB
 *             so they can be played back to back at the end.
 *   destroyed the daily memo. Recorded, played exactly once, then deleted —
 *             not hidden, not archived. `playOnce` deletes the blob when
 *             playback ends, and the card it lives in dissolves with it.
 *
 * Nothing here uploads anything. The recording never leaves the device.
 */

import { audio } from './storage.js';
import { el, svg, toast, vibrate, fmtClock } from './ui.js';

export const MEMO_SECONDS = 60;

export function recordingSupported() {
  return !!(navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined');
}

function pickMimeType() {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const type of candidates) {
    try { if (MediaRecorder.isTypeSupported(type)) return type; } catch { /* older browser */ }
  }
  return '';
}

/**
 * Starts a recording and paints a live waveform onto `canvas`.
 * Resolves with { stop } — `stop()` yields the finished Blob.
 */
async function startRecording(canvas) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

  let ctx = null;
  let raf = null;
  if (canvas) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const draw = canvas.getContext('2d');
      const paint = () => {
        raf = requestAnimationFrame(paint);
        const w = canvas.width = canvas.clientWidth * (window.devicePixelRatio || 1);
        const h = canvas.height = canvas.clientHeight * (window.devicePixelRatio || 1);
        analyser.getByteTimeDomainData(data);
        const styles = getComputedStyle(document.documentElement);
        draw.clearRect(0, 0, w, h);
        draw.lineWidth = 1.5 * (window.devicePixelRatio || 1);
        draw.strokeStyle = styles.getPropertyValue('--bronze').trim() || '#c7952f';
        draw.beginPath();
        const step = w / data.length;
        for (let i = 0; i < data.length; i++) {
          const y = (data[i] / 128) * (h / 2);
          const x = i * step;
          if (i === 0) draw.moveTo(x, y);
          else draw.lineTo(x, y);
        }
        draw.stroke();
      };
      paint();
    } catch { /* waveform is decoration; recording matters more */ }
  }

  recorder.start();

  return {
    stop: () =>
      new Promise((resolve) => {
        recorder.onstop = () => {
          cancelAnimationFrame(raf);
          ctx?.close?.();
          stream.getTracks().forEach((t) => t.stop());
          resolve(new Blob(chunks, { type: mimeType || 'audio/webm' }));
        };
        if (recorder.state !== 'inactive') recorder.stop();
        else recorder.onstop();
      }),
  };
}

/**
 * The recorder card. `mode: 'keep'` stores under `id` and offers replay;
 * `mode: 'destroy'` offers exactly one playback and then deletes the clip.
 */
export function recorder({
  id,
  mode = 'destroy',
  seconds = MEMO_SECONDS,
  label = 'One unscripted minute',
  onChange,
}) {
  const canvas = el('canvas.wave', { 'aria-hidden': 'true' });
  const status = el('span.small.muted', { text: label });
  const dot = el('span.rec-dot', { dataset: { recording: 'false' } });
  const clock = el('span.mono.small.faint', { text: fmtClock(seconds) });
  const actions = el('div.row.wrap', { style: { gap: '0.5rem' } });
  const card = el('div.wave-card.stack-sm', {}, [
    el('div.row', {}, [dot, status, el('span.grow'), clock]),
    canvas,
    actions,
  ]);
  const root = el('div.recorder', {}, card);

  let session = null;
  let countdownTimer = null;
  let remaining = seconds;

  function setActions(...nodes) {
    actions.replaceChildren(...nodes.filter(Boolean));
  }

  function unsupported() {
    status.textContent = 'Recording is not available in this browser.';
    canvas.remove();
    setActions(el('span.small.faint', {
      text: 'Record on your phone instead, then tick it off.',
    }));
  }

  async function begin() {
    try {
      session = await startRecording(canvas);
    } catch {
      status.textContent = 'Microphone permission was declined.';
      setActions(el('button.btn.btn--sm', { text: 'Try again', onclick: begin }));
      return;
    }
    remaining = seconds;
    dot.dataset.recording = 'true';
    status.textContent = 'Recording';
    vibrate(16);
    countdownTimer = setInterval(() => {
      remaining -= 1;
      clock.textContent = fmtClock(remaining);
      if (remaining <= 0) finish();
    }, 1000);
    setActions(el('button.btn.btn--sm', { text: 'Stop', onclick: finish }));
  }

  async function finish() {
    clearInterval(countdownTimer);
    dot.dataset.recording = 'false';
    if (!session) return;
    const blob = await session.stop();
    session = null;
    const stored = await audio.put(id, blob);
    if (!stored) {
      status.textContent = 'Recorded, but this browser would not store it.';
      setActions(el('button.btn.btn--sm', { text: 'Record again', onclick: begin }));
      return;
    }
    onChange?.({ recorded: true, destroyed: false });
    renderStored();
  }

  function renderStored() {
    clock.textContent = '—';
    if (mode === 'keep') {
      status.textContent = 'Kept. You will hear this again on Day 30.';
      setActions(
        el('button.btn.btn--sm', { text: 'Play', onclick: () => play(false) }),
        el('button.btn.btn--sm.btn--ghost', { text: 'Record over it', onclick: begin }),
      );
    } else {
      status.textContent = 'Recorded. One playback, then it is gone.';
      setActions(el('button.btn.btn--sm.btn--primary', { text: 'Listen once', onclick: () => play(true) }));
    }
  }

  async function play(destroyAfter) {
    const blob = await audio.get(id);
    if (!blob) {
      status.textContent = 'That recording is gone.';
      setActions();
      return;
    }
    const url = URL.createObjectURL(blob);
    const player = new Audio(url);
    status.textContent = destroyAfter ? 'Playing — this is the only time' : 'Playing';
    setActions(el('span.small.faint', { text: 'Listening…' }));
    player.onended = async () => {
      URL.revokeObjectURL(url);
      if (!destroyAfter) return renderStored();
      await audio.del(id);
      onChange?.({ recorded: true, destroyed: true, listened: true });
      card.dataset.destroying = 'true';
      vibrate([10, 40, 10]);
      setTimeout(() => {
        card.replaceChildren(el('div.row', {}, [
          el('span.small.faint', { text: 'Listened to once. Deleted.' }),
        ]));
        card.dataset.destroying = 'false';
      }, 560);
    };
    player.play().catch(() => {
      status.textContent = 'Playback was blocked. Tap again.';
      setActions(el('button.btn.btn--sm', { text: 'Play', onclick: () => play(destroyAfter) }));
    });
  }

  (async function init() {
    if (!recordingSupported()) return unsupported();
    const existing = await audio.get(id);
    if (existing) return renderStored();
    setActions(el('button.btn.btn--sm.btn--primary', {}, [
      svg('svg', { viewBox: '0 0 24 24', width: 16, height: 16 }, [
        svg('path', {
          d: 'M12 3.5a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-5 0V6A2.5 2.5 0 0 1 12 3.5zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3',
          fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6,
          'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        }),
      ]),
      'Record',
    ].map((x) => x)));
    actions.firstChild.addEventListener('click', begin);
  })();

  return root;
}

/** A plain player for a kept clip, used side by side on Day 30. */
export function keptPlayer({ id, label, missing = 'Not recorded.' }) {
  const status = el('span.small.muted', { text: 'Loading…' });
  const row = el('div.row.wrap', { style: { gap: '0.5rem' } }, [status]);
  const root = el('div.stack-sm', {}, [el('span.field-label', { text: label }), row]);

  audio.get(id).then((blob) => {
    if (!blob) {
      status.textContent = missing;
      return;
    }
    status.textContent = '';
    const url = URL.createObjectURL(blob);
    row.replaceChildren(el('audio', { controls: true, src: url, style: { width: '100%' } }));
  });

  return root;
}

export async function hasClip(id) {
  return !!(await audio.get(id));
}

export function memoId(dayNumber) {
  return `memo-day-${dayNumber}`;
}

export const BASELINE_ID = 'baseline-day-1';
export const BASELINE_30_ID = 'baseline-day-30';
