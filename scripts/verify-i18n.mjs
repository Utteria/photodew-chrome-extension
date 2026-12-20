#!/usr/bin/env node
// Verify 100% 36-locale i18n completeness AND real translations for PhotoDew Chrome Extension.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const EXPECTED_LOCALES = [
  'en', 'zh_CN', 'zh_TW', 'ja', 'ko', 'es', 'fr', 'de', 'pt_BR', 'ru',
  'it', 'vi', 'th', 'ar', 'id', 'tr', 'pl', 'nl', 'uk', 'cs',
  'sv', 'ro', 'hu', 'el', 'he', 'fa', 'hi', 'bn', 'ms', 'da',
  'fi', 'nb', 'sk', 'bg', 'hr', 'ca',
];

// Minimal allowlist of non-translatable brand/proper tokens, URLs, and Chrome i18n placeholders.
// A message is exempt from identical-to-en checks ONLY if removing these leaves no translatable letters.
const BRAND_ALLOWLIST_RE = /\b(PhotoDew|GitHub|MIT)\b/gi;
const URL_RE = /https?:\/\/[^\s)]+/gi;
const PLACEHOLDER_RE = /\$[A-Za-z0-9_]+\$|\$\d+/g;

export function hasTranslatableContent(enMessage) {
  const stripped = String(enMessage)
    .replace(URL_RE, '')
    .replace(PLACEHOLDER_RE, '')
    .replace(BRAND_ALLOWLIST_RE, '')
    .replace(/[^\p{L}]+/gu, '');
  return stripped.length > 0;
}

function normalizeMessage(value) {
  return String(value).trim().replace(/\s+/g, ' ').toLowerCase();
}

function extractPlaceholders(value) {
  const matches = String(value).match(PLACEHOLDER_RE);
  return matches ? [...new Set(matches)].sort() : [];
}

function collectReferencedKeys(repoRoot) {
  const referenced = new Set();
  const manifestPath = path.join(repoRoot, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    const raw = fs.readFileSync(manifestPath, 'utf8');
    for (const m of raw.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) {
      referenced.add(m[1]);
    }
  }
  for (const htmlName of ['popup.html', 'options.html']) {
    const htmlPath = path.join(repoRoot, htmlName);
    if (fs.existsSync(htmlPath)) {
      const raw = fs.readFileSync(htmlPath, 'utf8');
      for (const m of raw.matchAll(/data-i18n="([A-Za-z0-9_]+)"/g)) {
        referenced.add(m[1]);
      }
    }
  }
  return referenced;
}

export function verifyLocales({ localesDir = path.join(ROOT, '_locales'), checkRepoRefs = false } = {}) {
  const errors = [];
  const enPath = path.join(localesDir, 'en', 'messages.json');
  if (!fs.existsSync(enPath)) {
    return { ok: false, errors: [`Missing base English locale: ${enPath}`], localeCount: 0, keyCount: 0 };
  }

  let en;
  try {
    en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
  } catch (err) {
    return { ok: false, errors: [`Invalid JSON in en/messages.json: ${err.message}`], localeCount: 0, keyCount: 0 };
  }
  const enKeys = Object.keys(en);
  const enKeySet = new Set(enKeys);

  if (checkRepoRefs) {
    for (const refKey of collectReferencedKeys(ROOT)) {
      if (!enKeySet.has(refKey)) {
        errors.push(`Referenced i18n key missing in en: ${refKey}`);
      }
    }
  }

  for (const loc of EXPECTED_LOCALES) {
    const p = path.join(localesDir, loc, 'messages.json');
    if (!fs.existsSync(p)) {
      errors.push(`Missing locale file: ${loc}`);
      continue;
    }
    let dict;
    try {
      dict = JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch (err) {
      errors.push(`Invalid JSON in ${loc}/messages.json: ${err.message}`);
      continue;
    }

    for (const k of enKeys) {
      if (!dict[k] || typeof dict[k].message !== 'string' || !dict[k].message.trim()) {
        errors.push(`${loc}.${k} missing or empty`);
        continue;
      }

      if (loc !== 'en') {
        const enMsg = en[k].message;
        const locMsg = dict[k].message;

        if (hasTranslatableContent(enMsg) && normalizeMessage(locMsg) === normalizeMessage(enMsg)) {
          errors.push(`${loc}.${k} appears untranslated (identical to en: ${JSON.stringify(enMsg)})`);
        }

        const expectedPlaceholders = extractPlaceholders(enMsg);
        if (expectedPlaceholders.length > 0) {
          const actualPlaceholders = extractPlaceholders(locMsg);
          if (expectedPlaceholders.join(',') !== actualPlaceholders.join(',')) {
            errors.push(`${loc}.${k} placeholder mismatch (expected ${expectedPlaceholders.join(', ')}, got ${actualPlaceholders.join(', ') || 'none'})`);
          }
        }
      }
    }

    for (const extraKey of Object.keys(dict)) {
      if (!enKeySet.has(extraKey)) {
        errors.push(`${loc}.${extraKey} is an unknown key not present in en`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    localeCount: EXPECTED_LOCALES.length,
    keyCount: enKeys.length,
  };
}

function parseCliArgs(argv) {
  let localesDir = process.env.PHOTODEW_LOCALES_DIR || path.join(ROOT, '_locales');
  let customDir = Boolean(process.env.PHOTODEW_LOCALES_DIR);
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--locales-dir' && argv[i + 1]) {
      localesDir = path.resolve(argv[i + 1]);
      customDir = true;
      i += 1;
    }
  }
  return { localesDir, checkRepoRefs: !customDir };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const opts = parseCliArgs(process.argv.slice(2));
  const result = verifyLocales(opts);
  if (!result.ok) {
    console.error(`Extension i18n check FAILED (${result.errors.length} issues):\n${result.errors.join('\n')}`);
    process.exit(1);
  }
  console.log(`Extension i18n OK: ${result.localeCount} locales x ${result.keyCount} keys (100% real-translation coverage)`);
}
