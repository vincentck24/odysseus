#!/usr/bin/env node
/**
 * build.js — src/ → docs/index.html, one self-contained file, zero dependencies.
 *
 * The output has to run from file://, from GitHub Pages, and inside an artifact
 * viewer whose CSP blocks every external host — so nothing may be fetched at
 * runtime. Modules are concatenated in dependency order with their import and
 * export keywords stripped, which is safe because the app deliberately keeps
 * every top-level name unique; the build fails loudly if that ever stops being
 * true rather than emitting a file that is subtly wrong.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const SRC = join(root, 'src');
const OUT = join(root, 'docs');

const read = (p) => readFileSync(p, 'utf8');

/* ------------------------------------------------- module graph resolution */

const IMPORT_RE = /^\s*import\s+(?:[\s\S]*?)\s+from\s+['"](\.[^'"]+)['"];?\s*$/gm;
const BARE_IMPORT_RE = /^\s*import\s+['"](\.[^'"]+)['"];?\s*$/gm;

function depsOf(file) {
  const src = read(file);
  const out = new Set();
  for (const re of [IMPORT_RE, BARE_IMPORT_RE]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(src))) out.add(resolve(dirname(file), m[1]));
  }
  return [...out];
}

function topoSort(entry) {
  const order = [];
  const seen = new Map(); // 0 = visiting, 1 = done
  (function visit(file, stack) {
    const st = seen.get(file);
    if (st === 1) return;
    if (st === 0) {
      throw new Error(`Import cycle: ${[...stack, file].map((f) => relative(root, f)).join(' → ')}`);
    }
    seen.set(file, 0);
    for (const dep of depsOf(file)) visit(dep, [...stack, file]);
    seen.set(file, 1);
    order.push(file);
  })(entry, []);
  return order;
}

/** Strip module syntax. Re-exports (`export { x }` with no declaration) vanish. */
function stripModuleSyntax(src) {
  return src
    .replace(IMPORT_RE, '')
    .replace(BARE_IMPORT_RE, '')
    .replace(/^\s*export\s+\{[^}]*\}\s*(?:from\s*['"][^'"]+['"]\s*)?;?\s*$/gm, '')
    .replace(/^(\s*)export\s+default\s+/gm, '$1')
    .replace(/^(\s*)export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '$1');
}

/** Top-level declarations, so collisions across modules are caught at build. */
function topLevelNames(src) {
  const names = new Set();
  const re = /^(?:export\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;
  let m;
  while ((m = re.exec(src))) names.add(m[1]);
  return names;
}

/* ---------------------------------------------------------------- bundle */

const entry = join(SRC, 'js', 'main.js');
const files = topoSort(entry);

const owner = new Map();
for (const file of files) {
  for (const name of topLevelNames(read(file))) {
    if (owner.has(name)) {
      throw new Error(
        `Duplicate top-level name "${name}" in ${relative(root, file)} and ` +
        `${relative(root, owner.get(name))}. Rename one — the bundle flattens scope.`
      );
    }
    owner.set(name, file);
  }
}

const js = files
  .map((f) => `\n/* ── ${relative(SRC, f)} ─────────────────────────────── */\n` + stripModuleSyntax(read(f)))
  .join('\n');

/* ------------------------------------------------------------------- css */

const CSS_ORDER = ['tokens.css', 'base.css', 'components.css', 'views.css', 'motion.css'];
const cssDir = join(SRC, 'css');
const cssFiles = readdirSync(cssDir).filter((f) => f.endsWith('.css'));
const missing = cssFiles.filter((f) => !CSS_ORDER.includes(f));
if (missing.length) throw new Error(`CSS not in CSS_ORDER: ${missing.join(', ')}`);
const css = CSS_ORDER
  .map((f) => `/* ── ${f} ── */\n` + read(join(cssDir, f)))
  .join('\n\n');

/* ------------------------------------------------------------------ html */

const shell = read(join(SRC, 'index.html'));
const html = shell
  .replace('<!--{{STYLES}}-->', `<style>\n${css}\n</style>`)
  .replace('<!--{{SCRIPT}}-->', `<script>\n(function(){\n'use strict';\n${js}\n})();\n</script>`);

if (html.includes('{{STYLES}}') || html.includes('{{SCRIPT}}')) {
  throw new Error('Placeholder not substituted — check src/index.html markers.');
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'index.html'), html);

const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
console.log(`docs/index.html  ${kb} kB  (${files.length} modules, ${CSS_ORDER.length} stylesheets)`);
if (Buffer.byteLength(html) > 16 * 1024 * 1024) {
  throw new Error('Over the 16 MB artifact limit.');
}
