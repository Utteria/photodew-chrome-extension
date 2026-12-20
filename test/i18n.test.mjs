import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERIFY_SCRIPT = path.join(ROOT, 'scripts', 'verify-i18n.mjs');
const REPO_LOCALES = path.join(ROOT, '_locales');

function copyLocalesToTemp() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'photodew-i18n-test-'));
  const target = path.join(tmpRoot, '_locales');
  fs.cpSync(REPO_LOCALES, target, { recursive: true });
  return { tmpRoot, target };
}

test('verify-i18n.mjs passes on repository 36-locale set', () => {
  const stdout = execFileSync(process.execPath, [VERIFY_SCRIPT], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.match(stdout, /Extension i18n OK: 36 locales x \d+ keys/);
});

test('verify-i18n.mjs fault injection: fails non-zero when a non-en translatable key is untranslated', () => {
  const { tmpRoot, target } = copyLocalesToTemp();
  try {
    const en = JSON.parse(fs.readFileSync(path.join(target, 'en', 'messages.json'), 'utf8'));
    const frPath = path.join(target, 'fr', 'messages.json');
    const fr = JSON.parse(fs.readFileSync(frPath, 'utf8'));
    fr.menuEditImage = { message: en.menuEditImage.message };
    fs.writeFileSync(frPath, JSON.stringify(fr, null, 2));

    let failed = false;
    try {
      execFileSync(process.execPath, [VERIFY_SCRIPT, '--locales-dir', target], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (err) {
      failed = true;
      assert.notEqual(err.status, 0);
      assert.match(String(err.stderr), /fr\.menuEditImage.*untranslated/i);
    }
    assert.equal(failed, true, 'verify-i18n.mjs must exit non-zero on untranslated non-en copy');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('verify-i18n.mjs fault injection: fails non-zero when a locale key is missing', () => {
  const { tmpRoot, target } = copyLocalesToTemp();
  try {
    const jaPath = path.join(target, 'ja', 'messages.json');
    const ja = JSON.parse(fs.readFileSync(jaPath, 'utf8'));
    delete ja.popupDesc;
    fs.writeFileSync(jaPath, JSON.stringify(ja, null, 2));

    let failed = false;
    try {
      execFileSync(process.execPath, [VERIFY_SCRIPT, '--locales-dir', target], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (err) {
      failed = true;
      assert.notEqual(err.status, 0);
      assert.match(String(err.stderr), /ja\.popupDesc.*missing/i);
    }
    assert.equal(failed, true, 'verify-i18n.mjs must exit non-zero on missing key');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
