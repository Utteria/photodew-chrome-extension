#!/usr/bin/env node
// Verify 100% 36-locale i18n completeness, placeholder parity, and anti-English-stuffing
// for PhotoDew Chrome Extension (Hard Lock #1).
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

const NON_LATIN_LOCALES = new Set([
  'zh_CN', 'zh_TW', 'ja', 'ko', 'ru', 'uk', 'bg', 'el',
  'ar', 'he', 'fa', 'hi', 'bn', 'th',
]);

// Minimal allowlist of non-translatable brand/proper tokens, URLs, units, and Chrome i18n placeholders.
const BRAND_ALLOWLIST_RE = /\b(PhotoDew|GitHub|Chrome|MB|KB|GB|PNG|WebP|PSD)\b/gi;
const ALLOWLISTED_LATIN_WORDS = new Set([
  'photodew', 'github', 'chrome', 'mb', 'kb', 'gb', 'png', 'webp', 'psd',
  'photodew.com', 'beta.photodew.com', 'com', 'beta', 'https', 'http',
]);
const URL_RE = /https?:\/\/[^\s)]+/gi;
const DOMAIN_RE = /\b(?:beta\.)?photodew\.com\b/gi;
const PLACEHOLDER_RE = /\$[A-Za-z0-9_]+\$|\$\d+/g;

// Unambiguously English UI words that do not occur naturally together in non-English Latin locales.
const STRICT_EN_UI_WORDS = new Set([
  'right-click', 'webpage', 'settings', 'choose', 'directly', 'device',
  'restricts', 'exceeds', 'expired', 'unavailable', 'please', 'again',
  'instead', 'cannot', 'cross-origin', 'handoff', 'saved', 'locally',
  'trigger', 'receive', 'took', 'environment', 'target', 'preview',
  'with', 'your', 'this', 'that', 'into', 'then', 'when', 'which',
  'stay', 'edit', 'save', 'try', 'first', 'reading', 'allow',
  'uploads', 'uploaded', 'capturing', 'rules', 'protected', 'opens',
  'found', 'could', 'private', 'standard',
]);

// High-signal multi-word English UI phrases that must never leak verbatim into non-en locales.
const ENGLISH_PHRASE_STUFFING_RE = [
  /\bcross-origin\b/i,
  /\bopen\s+source\b/i,
  /\blocal\s*&\s*private\b/i,
  /\blocal\s+handoff\b/i,
  /\btarget\s+environment\b/i,
  /\bright-click\b/i,
  /\bedit\s+with\b/i,
  /\btry\s+again\b/i,
  /\bsave\s+(?:it|the\s+image)\b/i,
  /\bvisible\s+page\b/i,
  /\b0\s*b\s+upload/i,
];

export function hasTranslatableContent(enMessage) {
  const stripped = String(enMessage)
    .replace(URL_RE, '')
    .replace(DOMAIN_RE, '')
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

function stripAllowlistedTokens(value) {
  return String(value)
    .replace(URL_RE, ' ')
    .replace(DOMAIN_RE, ' ')
    .replace(PLACEHOLDER_RE, ' ')
    .replace(BRAND_ALLOWLIST_RE, ' ');
}

function extractLatinWords(value) {
  const cleaned = stripAllowlistedTokens(value);
  const matches = cleaned.match(/[A-Za-z]+(?:-[A-Za-z]+)*/g) || [];
  return matches
    .map((w) => w.toLowerCase())
    .filter((w) => w.length >= 2 && !ALLOWLISTED_LATIN_WORDS.has(w));
}

function findSharedEnglishTrigram(enMsg, locMsg) {
  const enWords = extractLatinWords(enMsg);
  const locWords = extractLatinWords(locMsg);
  if (enWords.length < 3 || locWords.length < 3) return null;

  const enTrigrams = new Set();
  for (let i = 0; i <= enWords.length - 3; i += 1) {
    enTrigrams.add(`${enWords[i]} ${enWords[i + 1]} ${enWords[i + 2]}`);
  }
  for (let i = 0; i <= locWords.length - 3; i += 1) {
    const tri = `${locWords[i]} ${locWords[i + 1]} ${locWords[i + 2]}`;
    if (enTrigrams.has(tri)) return tri;
  }
  return null;
}

export function detectEnglishStuffing(locale, enMsg, locMsg) {
  if (locale === 'en') return null;

  if (hasTranslatableContent(enMsg) && normalizeMessage(locMsg) === normalizeMessage(enMsg)) {
    return `appears untranslated (identical to en: ${JSON.stringify(enMsg)})`;
  }

  for (const re of ENGLISH_PHRASE_STUFFING_RE) {
    const hit = String(locMsg).match(re);
    if (hit) {
      return `contains untranslated English UI phrase ${JSON.stringify(hit[0])}`;
    }
  }

  const sharedTrigram = findSharedEnglishTrigram(enMsg, locMsg);
  if (sharedTrigram) {
    return `contains verbatim 3+ English word sequence from en: ${JSON.stringify(sharedTrigram)}`;
  }

  const latinWords = extractLatinWords(locMsg);
  if (NON_LATIN_LOCALES.has(locale)) {
    if (latinWords.length >= 2) {
      return `contains ${latinWords.length} non-allowlisted English/Latin words (${latinWords.slice(0, 5).join(', ')})`;
    }
  } else {
    const strictHits = latinWords.filter((w) => STRICT_EN_UI_WORDS.has(w));
    const uniqueHits = [...new Set(strictHits)];
    if (uniqueHits.length >= 2) {
      return `contains ${uniqueHits.length} non-allowlisted common English UI words (${uniqueHits.slice(0, 5).join(', ')})`;
    }
  }

  return null;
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

        const stuffingIssue = detectEnglishStuffing(loc, enMsg, locMsg);
        if (stuffingIssue) {
          errors.push(`${loc}.${k} ${stuffingIssue}`);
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
  console.log(`Extension i18n OK: ${result.localeCount} locales x ${result.keyCount} keys (100% real-translation coverage, 0 English stuffing)`);
}
