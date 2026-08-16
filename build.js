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

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = dirname(fileURLToPath(import.meta.url));
const SRC = join(root, 'src');
const OUT = join(root, 'docs');

const read = (p) => readFileSync(p, 'utf8');

/* ------------------------------------------------- module graph resolution */

const IMPORT_RE = /^\s*import\s+(?:[\s\S]*?)\s+from\s+['"](\.[^'"]+)['"];?\s*$/gm;
const BARE_IMPORT_RE = /^\s*import\s+['"](\.[^'"]+)['"];?\s*$/gm;
/** Imports of a URL (the Firebase SDK) are kept and hoisted, not stripped. */
const URL_IMPORT_RE = /^\s*import\s+[\s\S]*?\s+from\s+['"](https?:\/\/[^'"]+)['"];?\s*$/gm;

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

/** Collects `import … from 'https://…'` lines, which survive into the bundle. */
function collectUrlImports(src) {
  URL_IMPORT_RE.lastIndex = 0;
  return src.match(URL_IMPORT_RE)?.map((line) => line.trim()) || [];
}

/** Strip module syntax. Re-exports (`export { x }` with no declaration) vanish. */
function stripModuleSyntax(src) {
  return src
    .replace(IMPORT_RE, '')
    .replace(BARE_IMPORT_RE, '')
    .replace(URL_IMPORT_RE, '')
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

// URL imports (the Firebase SDK) are hoisted to the top of the bundle and
// de-duplicated. ESM hoists them anyway, but keeping them together makes the
// output readable and makes the SDK version obvious at a glance.
const urlImports = [...new Set(files.flatMap((f) => collectUrlImports(read(f))))];

const js = urlImports.join('\n') + '\n' + files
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
// A module, not an IIFE: the Firebase SDK is loaded with static `import`.
const html = shell
  .replace('<!--{{STYLES}}-->', `<style>\n${css}\n</style>`)
  .replace('<!--{{SCRIPT}}-->', `<script type="module">\n${js}\n</script>`);

if (html.includes('{{STYLES}}') || html.includes('{{SCRIPT}}')) {
  throw new Error('Placeholder not substituted — check src/index.html markers.');
}
// Pages serves this file as-is, with nothing wrapping it. A missing charset
// turns every umlaut and em-dash in the log into mojibake, so assert it rather
// than trusting the server to guess right.
if (!/^[\s\S]{0,1024}<meta charset="utf-8"/i.test(html)) {
  throw new Error('No <meta charset="utf-8"> in the first 1024 bytes.');
}
for (const tag of ['<!doctype html>', '<html', '<body']) {
  if (!html.toLowerCase().includes(tag)) throw new Error(`Built page is missing ${tag}`);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'index.html'), html);

// The PWA shell ships alongside: Pages serves a directory, so unlike the old
// single-file artifact these can be real files.
const STATIC = ['manifest.webmanifest', 'sw.js', 'icon.svg'];
for (const name of STATIC) {
  const from = join(SRC, 'static', name);
  if (!existsSync(from)) throw new Error(`Missing src/static/${name}`);
  let contents = read(from);
  // The service worker caches by version; tie that to the built HTML so a
  // deploy can never leave a device serving yesterday's app.
  if (name === 'sw.js') {
    const stamp = createHash('sha256').update(html).digest('hex').slice(0, 12);
    contents = contents.replace('__BUILD__', stamp);
  }
  writeFileSync(join(OUT, name), contents);
}
// Pages runs Jekyll by default, which skips files it does not understand.
writeFileSync(join(OUT, '.nojekyll'), '');

/*
 * The Firebase SDK is vendored rather than fetched from a CDN, so the app has
 * no third-party host to depend on in a Yerevan flat. Upstream's auth and
 * firestore bundles reference firebase-app.js by its absolute gstatic URL, so
 * that reference is rewritten here — keeping src/vendor as untouched upstream
 * files that can simply be re-downloaded.
 */
const VENDOR_SRC = join(SRC, 'vendor');
const VENDOR_OUT = join(OUT, 'vendor');
const GSTATIC_RE = /https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\//g;

mkdirSync(VENDOR_OUT, { recursive: true });
const vendorFiles = readdirSync(VENDOR_SRC).filter((f) => f.endsWith('.js'));
if (!vendorFiles.length) throw new Error('src/vendor is empty — see README for how to fetch the SDK.');

let rewrites = 0;
for (const name of vendorFiles) {
  const source = read(join(VENDOR_SRC, name));
  const rewritten = source.replace(GSTATIC_RE, './');
  if (rewritten !== source) rewrites++;
  writeFileSync(join(VENDOR_OUT, name), rewritten);
}
// firebase-auth and firebase-firestore both point at firebase-app; if neither
// needed rewriting the vendored copies are not what this build expects.
if (rewrites < 2) {
  throw new Error(`Expected to rewrite gstatic references in 2+ vendor files, did ${rewrites}.`);
}
for (const name of vendorFiles) {
  if (GSTATIC_RE.test(read(join(VENDOR_OUT, name)))) {
    throw new Error(`${name} still references gstatic after rewriting.`);
  }
}

const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
console.log(
  `docs/index.html  ${kb} kB  (${files.length} modules, ${CSS_ORDER.length} stylesheets, ` +
  `${urlImports.length} CDN imports) + ${STATIC.length} static files`
);
