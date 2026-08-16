/**
 * export.js — getting the record out, in three ways that cover every host.
 *
 * The artifact viewer's sandbox makes `<a download>` inert, so a save is tried
 * against the runtime downloads capability first, then a real anchor, then the
 * clipboard. Something always works, and the caller is told which happened.
 */

import { state, VERSION, auditEvidence, save } from './state.js';
import { DRILLS, TRIALS, DOMAINS, BOOKS, CONSTANTS } from './content.js';
import { planFor, TOTAL_DAYS, formatDate, dateOfDay } from './schedule.js';

/* -------------------------------------------------------------- delivery */

async function viaCapability(filename, text) {
  try {
    if (typeof window === 'undefined' || !window.claude?.use) return false;
    const downloads = await window.claude.use('downloads');
    if (!downloads) return false;
    await downloads.save({ filename, data: text });
    return true;
  } catch {
    return false;
  }
}

function viaAnchor(filename, text, type) {
  try {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return true;
  } catch {
    return false;
  }
}

async function viaClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Hands the file over by whatever route this host allows.
 * Returns the route used so the UI can tell the truth about what happened.
 */
export async function deliver(filename, text, type = 'application/json') {
  if (await viaCapability(filename, text)) return 'download';
  if (viaAnchor(filename, text, type)) return 'download';
  if (await viaClipboard(text)) return 'clipboard';
  return 'manual';
}

/* ------------------------------------------------------------------ JSON */

export function toJSON() {
  return JSON.stringify({ ...state, exportedAt: Date.now(), version: VERSION }, null, 2);
}

export async function exportJSON() {
  const stamp = new Date().toISOString().slice(0, 10);
  const text = toJSON();
  const route = await deliver(`odysseus-${stamp}.json`, text, 'application/json');
  state.meta.lastExport = Date.now();
  save();
  return { route, text };
}

export function importJSON(text) {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || !('days' in parsed)) {
    throw new Error('That file is not an Odysseus export.');
  }
  return parsed;
}

/** Days since the last export — the weekly nudge reads this. */
export function daysSinceExport() {
  if (!state.meta.lastExport) return Infinity;
  return Math.floor((Date.now() - state.meta.lastExport) / 86400000);
}

/* -------------------------------------------------------------- Markdown */

const yn = (v) => (v === true ? 'Y' : v === false ? 'N' : '—');
const mdLine = (label, value) => (value ? `${label}: ${value}` : null);

function dayMarkdown(n) {
  const d = state.days[n];
  const plan = planFor(n, { restDays: state.settings.restDays });
  if (!plan) return '';
  const head = `### Day ${n} · ${formatDate(plan.date)} · ${plan.place}`;
  if (!d) return `${head}\n\n_No entry._\n`;

  const parts = [head, ''];
  if (plan.trial) parts.push(`**Trial ${plan.trial} — ${TRIALS.find((t) => t.n === plan.trial).name}**`, '');

  parts.push('```');
  parts.push(`Day ${n}   Rotating drill: ${plan.drill ? `#${plan.drill.id}` : '—'}   Done: ${yn(plan.drill ? d.drill.done : null)}`);
  parts.push(`Mast rule: ${d.mast.rule || '______'}   Held: ${yn(d.mast.held)}`);
  parts.push(`10s / 90s:   won ${d.pause.won10 + d.pause.won90} / lost ${d.pause.lost10 + d.pause.lost90}`);
  parts.push(`Read the room: ${d.log.roomRead || '—'}`);
  parts.push(`Beggar: ${yn(d.beggar.done)}     Small dread: ${d.dread.text || '—'}     Book: ${plan.book ?? '—'}`);
  parts.push(`Polyphemus line: ${d.log.polyphemus || '—'}`);
  parts.push(`Force line: ${d.log.force || '—'}`);
  parts.push('```');

  if (plan.drill && Object.keys(d.drill.fields || {}).length) {
    const meta = DRILLS.find((x) => x.id === plan.drill.id);
    parts.push('', `**Drill ${meta.id} — ${meta.name}** (pass ${plan.drill.pass} of ${plan.drill.ofPasses})`, '');
    for (const f of meta.fields) {
      const v = d.drill.fields[f.id];
      if (v) parts.push(`- _${f.label}_ — ${v}`);
    }
  }
  const extras = [
    mdLine('No preamble', d.noPreamble ? 'Y' : null),
    mdLine('Beggar note', d.beggar.untilAsked),
    mdLine('Dread domain', d.dread.domain ? DOMAINS.find((x) => x.id === d.dread.domain)?.label : null),
    d.amendedAt?.length ? `Amended ${d.amendedAt.length}× after the day closed` : null,
  ].filter(Boolean);
  if (extras.length) parts.push('', ...extras.map((e) => `- ${e}`));
  return parts.join('\n') + '\n';
}

export function toMarkdown() {
  const ev = auditEvidence();
  const s = state.setup;
  const out = [];

  out.push('# The Odysseus Protocol — the record', '');
  out.push(`Day 1: ${formatDate(dateOfDay(1), { year: true })} · Day 30: ${formatDate(dateOfDay(30), { year: true })}`, '');
  out.push('> Do not optimize for appearing clever. Optimize for achieving the objective.', '');

  out.push('## Ithaca', '');
  for (const dom of DOMAINS) {
    const key = dom.id;
    if (s.ithaca[key]) out.push(`- **${dom.label}** — ${s.ithaca[key]}`);
  }
  if (s.ithaca.honestLine) out.push('', `_Which weekly behaviours actually move these:_ ${s.ithaca.honestLine}`);

  const fears = s.fears.filter((f) => f.text.trim()).sort((a, b) => b.cost - a.cost);
  if (fears.length) {
    out.push('', '## The fear inventory', '', '_Ranked by the cost of continuing to avoid._', '');
    fears.forEach((f, i) => out.push(`${i + 1}. ${f.text}${i < 3 ? '  ← the real protocol' : ''}`));
  }

  const sirens = s.sirens.filter((x) => x.temptation.trim());
  if (sirens.length) {
    out.push('', '## The sirens', '');
    for (const x of sirens) out.push(`- **${x.temptation}** — binding: ${x.binding || '_none written_'}`);
  }

  out.push('', '## The log', '');
  for (let n = 1; n <= TOTAL_DAYS; n++) {
    const md = dayMarkdown(n);
    if (md) out.push(md);
  }

  out.push('## The trials', '');
  for (const t of TRIALS) {
    const st = state.trials[t.n];
    const stat = ev.trials.find((x) => x.n === t.n);
    out.push(`### Trial ${t.n} — ${t.name} (Day ${t.day})`, '');
    out.push(`Completed: ${yn(stat.done)}${stat.witnesses.length ? ` · Witnesses: ${stat.witnesses.join(', ')}` : ' · **No witnesses recorded**'}`, '');
    for (const f of t.fields || []) {
      const v = st.fields?.[f.id];
      if (v) out.push(`- _${f.label}_ — ${typeof v === 'boolean' ? yn(v) : v}`);
    }
    if (t.n === 3) for (const b of t.structure) {
      if (st.structure?.[b.id]) out.push(`- _${b.label}_ — ${st.structure[b.id]}`);
    }
    out.push('');
  }

  out.push('## The evidence', '');
  out.push(`- Mast rule written ${ev.mast.written}/${TOTAL_DAYS}, held ${ev.mast.held}, broken ${ev.mast.broken} (${Math.round(ev.mast.rate * 100)}%)`);
  out.push(`- 10s / 90s: won ${ev.pause.won}, lost ${ev.pause.lost} (${Math.round(ev.pause.rate * 100)}%)`);
  out.push(`- Beggar: ${ev.beggar.count} conversations`);
  out.push(`- Books: ${ev.reading.done}/24`);
  out.push(`- Drills: ${ev.drills.done}/${ev.drills.total} (pass 1: ${ev.drills.pass1}, pass 2: ${ev.drills.pass2})`);
  out.push(`- Trials: ${ev.trials.filter((t) => t.done).length}/4`);

  if (ev.dread.total) {
    out.push('', '### Avoidance by domain', '');
    for (const row of ev.dread.byDomain.filter((r) => r.count)) {
      out.push(`- **${row.label}** — ${row.count} named, ${row.faced} faced`);
    }
    if (ev.dread.leader) out.push('', `Most avoidance: **${ev.dread.leader.label}**.`);
  }

  if (ev.lines.force.length) {
    out.push('', '### Force where guile would have done', '');
    for (const l of ev.lines.force) out.push(`- Day ${l.day} — ${l.text}`);
  }
  if (ev.lines.polyphemus.length) {
    out.push('', '### Already won, and kept talking', '');
    for (const l of ev.lines.polyphemus) out.push(`- Day ${l.day} — ${l.text}`);
  }

  const d30 = state.day30;
  if (d30.q1 || d30.q2 || d30.q3 || d30.rules.some(Boolean)) {
    out.push('', '## Day 30 — the audit', '');
    if (d30.q1) out.push(`**Most avoidance:** ${d30.q1}`, '');
    if (d30.q2) out.push(`**By force, could have been by design:** ${d30.q2}`, '');
    if (d30.q3) out.push(`**The retest (8–18 Oct):** ${d30.q3}`, '');
    const rules = d30.rules.filter(Boolean);
    if (rules.length) {
      out.push('### Five permanent rules', '');
      rules.forEach((r, i) => out.push(`${i + 1}. ${r}`));
    }
  }

  return out.join('\n') + '\n';
}

export async function exportMarkdown() {
  const stamp = new Date().toISOString().slice(0, 10);
  const text = toMarkdown();
  const route = await deliver(`odysseus-log-${stamp}.md`, text, 'text/markdown');
  return { route, text };
}
