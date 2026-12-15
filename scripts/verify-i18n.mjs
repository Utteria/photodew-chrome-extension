#!/usr/bin/env node
// Verify 100% 36-locale i18n completeness for PhotoDew Chrome Extension.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED_LOCALES = [
  'en', 'zh_CN', 'zh_TW', 'ja', 'ko', 'es', 'fr', 'de', 'pt_BR', 'ru',
  'it', 'vi', 'th', 'ar', 'id', 'tr', 'pl', 'nl', 'uk', 'cs',
  'sv', 'ro', 'hu', 'el', 'he', 'fa', 'hi', 'bn', 'ms', 'da',
  'fi', 'nb', 'sk', 'bg', 'hr', 'ca',
];

const enPath = path.join(ROOT, '_locales', 'en', 'messages.json');
const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const enKeys = Object.keys(en);

const errors = [];
for (const loc of EXPECTED_LOCALES) {
  const p = path.join(ROOT, '_locales', loc, 'messages.json');
  if (!fs.existsSync(p)) {
    errors.push(`Missing locale file: ${loc}`);
    continue;
  }
  const dict = JSON.parse(fs.readFileSync(p, 'utf8'));
  for (const k of enKeys) {
    if (!dict[k] || typeof dict[k].message !== 'string' || !dict[k].message.trim()) {
      errors.push(`${loc}.${k} missing or empty`);
    }
  }
}

if (errors.length > 0) {
  console.error('Extension i18n check FAILED:\n' + errors.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log(`Extension i18n OK: ${EXPECTED_LOCALES.length} locales x ${enKeys.length} keys (100% coverage)`);
