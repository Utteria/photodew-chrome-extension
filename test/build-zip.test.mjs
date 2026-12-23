import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD_SCRIPT = path.join(ROOT, 'scripts', 'build-zip.sh');

test('build-zip.sh excludes node_modules, test, package.json, package-lock.json, .github, .git, and .DS_Store', () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'photodew-zip-build-'));
  try {
    const stdout = execFileSync('bash', [BUILD_SCRIPT], {
      cwd: ROOT,
      env: { ...process.env, PHOTODEW_ZIP_OUT_DIR: outDir },
      encoding: 'utf8',
    });
    assert.match(stdout, /Chrome Web Store zip verification OK/);

    const zipFiles = fs.readdirSync(outDir).filter((f) => f.endsWith('.zip'));
    assert.equal(zipFiles.length, 1, 'Expected exactly one release zip');
    const zipPath = path.join(outDir, zipFiles[0]);

    const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean);

    assert.ok(entries.includes('manifest.json'));
    assert.ok(entries.includes('background.js'));
    assert.ok(entries.includes('content-handoff.js'));

    const forbidden = [
      /(^|\/)node_modules(\/|$)/,
      /(^|\/)test(\/|$)/,
      /(^|\/)docs(\/|$)/,
      /(^|\/)store-assets(\/|$)/,
      /(^|\/)scripts(\/|$)/,
      /(^|\/)package\.json$/,
      /(^|\/)package-lock\.json$/,
      /(^|\/)\.github(\/|$)/,
      /(^|\/)\.git(\/|$)/,
      /(^|\/)\.DS_Store$/,
      /(^|\/)__MACOSX(\/|$)/,
    ];
    for (const entry of entries) {
      for (const re of forbidden) {
        assert.equal(re.test(entry), false, `Forbidden entry leaked into zip: ${entry}`);
      }
    }
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('build-zip.sh excludes nested forbidden files injected inside allowlisted directories', () => {
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'photodew-zip-nested-'));
  try {
    for (const item of [
      'manifest.json',
      'background.js',
      'content-handoff.js',
      'popup.html',
      'popup.css',
      'popup.js',
      'options.html',
      'options.js',
      'styles.css',
      'icons',
      '_locales',
      'scripts',
    ]) {
      fs.cpSync(path.join(ROOT, item), path.join(tmpRepo, item), { recursive: true });
    }

    fs.mkdirSync(path.join(tmpRepo, 'icons', 'node_modules', 'leak'), { recursive: true });
    fs.writeFileSync(path.join(tmpRepo, 'icons', 'node_modules', 'leak', 'index.js'), 'leak');
    fs.mkdirSync(path.join(tmpRepo, 'icons', 'docs'), { recursive: true });
    fs.writeFileSync(path.join(tmpRepo, 'icons', 'docs', 'COPY-COMPLIANCE-REDLINES.md'), '# doc');
    fs.writeFileSync(path.join(tmpRepo, 'icons', 'package.json'), '{}');
    fs.writeFileSync(path.join(tmpRepo, 'icons', '.DS_Store'), 'junk');

    execFileSync('bash', ['scripts/build-zip.sh'], { cwd: tmpRepo, encoding: 'utf8' });
    const zipPath = path.join(tmpRepo, 'dist', 'photodew-chrome-extension-v0.2.0.zip');
    const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean);

    assert.equal(entries.some((e) => e.includes('node_modules')), false);
    assert.equal(entries.some((e) => e.includes('docs/')), false);
    assert.equal(entries.some((e) => e.includes('package.json')), false);
    assert.equal(entries.some((e) => e.includes('.DS_Store')), false);
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

test('build-zip.sh self-check fault injection: fails non-zero when forbidden entries are present in a zip', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'photodew-zip-fault-'));
  try {
    execFileSync('bash', [BUILD_SCRIPT], {
      cwd: ROOT,
      env: { ...process.env, PHOTODEW_ZIP_OUT_DIR: tmpDir },
      encoding: 'utf8',
    });
    const zipName = fs.readdirSync(tmpDir).find((f) => f.endsWith('.zip'));
    assert.ok(zipName);
    const baseZip = path.join(tmpDir, zipName);

    const forbiddenPayloads = [
      { relPath: 'node_modules/playwright/index.js', content: 'module.exports = {};' },
      { relPath: 'test/e2e-mv3.mjs', content: '// test' },
      { relPath: 'docs/COPY-COMPLIANCE-REDLINES.md', content: '# redlines' },
      { relPath: 'store-assets/LISTING_COPY.md', content: '# listing' },
      { relPath: 'scripts/check-copy-compliance.mjs', content: '// script' },
      { relPath: 'package.json', content: '{}' },
      { relPath: 'package-lock.json', content: '{}' },
      { relPath: '.github/workflows/ci.yml', content: 'name: CI' },
      { relPath: '.DS_Store', content: 'junk' },
    ];

    for (const payload of forbiddenPayloads) {
      const caseDir = fs.mkdtempSync(path.join(tmpDir, 'case-'));
      const taintedZip = path.join(caseDir, 'tainted.zip');
      fs.copyFileSync(baseZip, taintedZip);

      const injectedFile = path.join(caseDir, payload.relPath);
      fs.mkdirSync(path.dirname(injectedFile), { recursive: true });
      fs.writeFileSync(injectedFile, payload.content);

      execFileSync('zip', ['-q', '-u', taintedZip, payload.relPath], { cwd: caseDir });

      let failed = false;
      try {
        execFileSync('bash', [BUILD_SCRIPT, '--verify-zip', taintedZip], {
          cwd: ROOT,
          encoding: 'utf8',
          stdio: 'pipe',
        });
      } catch (err) {
        failed = true;
        assert.notEqual(err.status, 0);
        assert.match(String(err.stderr), /Forbidden zip entry detected/);
        assert.ok(String(err.stderr).includes(payload.relPath), `Expected stderr to name ${payload.relPath}`);
      }
      assert.equal(failed, true, `build-zip.sh --verify-zip must reject ${payload.relPath}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
