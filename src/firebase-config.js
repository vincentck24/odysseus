/**
 * firebase-config.js — the six values that point the app at your Firestore.
 *
 * These are not secrets. A Firebase web API key identifies the project; it does
 * not grant access. Access is decided entirely by the Firestore rules, which is
 * why this file is committed rather than hidden.
 *
 * Until it is filled in, the app shows a setup screen that accepts the config
 * pasted straight from the Firebase console and remembers it on that device —
 * so you are never waiting on a rebuild to get started. Filling this in is what
 * makes every *future* device work with no setup at all.
 *
 * Get it from: Firebase console → Project settings → Your apps → Web app.
 */

export const FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

/** True once the committed config is real, rather than the placeholder above. */
export function configLooksReal(config = FIREBASE_CONFIG) {
  return !!(config && config.apiKey && config.projectId && config.appId);
}

/**
 * Accepts what the console hands you, in any of the shapes people paste:
 * a bare object, `const firebaseConfig = {...};`, or JSON. Returns null if it
 * cannot find the fields that matter, so the caller can say so plainly.
 */
export function parsePastedConfig(text) {
  if (!text || !text.trim()) return null;
  const raw = text.trim();

  const attempts = [];
  // Whole thing as JSON.
  attempts.push(raw);
  // The first {...} block, which covers `const firebaseConfig = { ... };`.
  const brace = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
  if (brace.length > 2) attempts.push(brace);

  for (const attempt of attempts) {
    const parsed = tryParseObject(attempt);
    if (parsed && parsed.apiKey && parsed.projectId && parsed.appId) return parsed;
  }
  return null;
}

function tryParseObject(text) {
  try {
    return JSON.parse(text);
  } catch { /* not strict JSON — the console gives JS object literal syntax */ }
  try {
    // Quote bare keys and switch single quotes to double, then parse as JSON.
    // Deliberately not eval: this string is pasted from outside the app.
    const jsonish = text
      .replace(/\/\/[^\n]*/g, '')
      .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":')
      .replace(/'/g, '"')
      .replace(/,(\s*})/g, '$1');
    return JSON.parse(jsonish);
  } catch {
    return null;
  }
}
