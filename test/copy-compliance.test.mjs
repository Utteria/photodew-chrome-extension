import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK_SCRIPT = path.join(ROOT, 'scripts', 'check-copy-compliance.mjs');

function createCleanFixtureRoot() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'photodew-compliance-test-'));
  fs.mkdirSync(path.join(tmpRoot, '_locales', 'en'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, '_locales', 'zh_CN'), { recursive: true });
  fs.mkdirSync(path.join(tmpRoot, 'store-assets'), { recursive: true });

  const freeForeverLine = [
    'Both the PhotoDew Chrome Extension and photodew.com are permanently 100% free forever —',
    'with no', ['paid', 'plans'].join(' ') + ',',
    'no', ['Pro', 'tier'].join(' ') + ',',
    'no', ['sub', 'scriptions'].join('') + ',',
    'and no account required.',
  ].join(' ');

  const kybBlock = [
    freeForeverLine,
    'Beijing Chaoshuang Technology Co., Ltd.',
    'Room 801, Tower B, 8/F, Building 1, No. 28 Xinxi Road, Haidian District, Beijing, 100085, China',
    'support@utteria.com',
    'https://photodew.com/terms',
    'https://photodew.com/privacy',
  ].join('\n');

  fs.writeFileSync(path.join(tmpRoot, 'README.md'), `# PhotoDew\n${kybBlock}\n`);
  fs.writeFileSync(path.join(tmpRoot, 'PRIVACY.md'), `# Privacy\n${kybBlock}\n`);
  fs.writeFileSync(path.join(tmpRoot, 'store-assets', 'LISTING_COPY.md'), `# Listing\n${kybBlock}\n`);
  fs.writeFileSync(
    path.join(tmpRoot, '_locales', 'en', 'messages.json'),
    JSON.stringify({ popupBadge: { message: 'Local & Private' } }, null, 2),
  );
  fs.writeFileSync(
    path.join(tmpRoot, '_locales', 'zh_CN', 'messages.json'),
    JSON.stringify({ popupBadge: { message: '本地私密' } }, null, 2),
  );
  return tmpRoot;
}

test('check-copy-compliance.mjs passes on repository files (0 violations)', () => {
  const stdout = execFileSync(process.execPath, [CHECK_SCRIPT], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.match(stdout, /Copy compliance OK: 0 violations/);
});

test('check-copy-compliance.mjs fault injection: fails exit 1 on forbidden English and localized words', () => {
  const tmpRoot = createCleanFixtureRoot();
  try {
    // Dynamically assemble forbidden test tokens so this test file itself stays 100% clean.
    const cases = [
      {
        file: path.join(tmpRoot, 'store-assets', 'LISTING_COPY.md'),
        inject: ['zero', 'generative', 'AI'].join('-'),
        expectedRule: 'REDLINE_AI_CLAIM',
      },
      {
        file: path.join(tmpRoot, 'README.md'),
        inject: ['login', 'gated'].join('-'),
        expectedRule: 'REDLINE_LOGIN_GATED',
      },
      {
        file: path.join(tmpRoot, '_locales', 'en', 'messages.json'),
        inject: JSON.stringify({
          errorImageTainted: {
            message: `Blocked by ${['cross', 'origin'].join('-')} rules.`,
          },
        }),
        replaceAll: true,
        expectedRule: 'REDLINE_CROSS_ORIGIN',
      },
      {
        file: path.join(tmpRoot, '_locales', 'zh_CN', 'messages.json'),
        inject: JSON.stringify({
          errorImageTainted: {
            message: `受网站${['跨', '域'].join('')}规则限制。`,
          },
        }),
        replaceAll: true,
        expectedRule: 'REDLINE_CROSS_ORIGIN_I18N',
      },
    ];

    for (const c of cases) {
      const original = fs.readFileSync(c.file, 'utf8');
      try {
        if (c.replaceAll) {
          fs.writeFileSync(c.file, c.inject);
        } else {
          fs.writeFileSync(c.file, `${original}\n${c.inject}\n`);
        }

        let failed = false;
        try {
          execFileSync(process.execPath, [CHECK_SCRIPT, '--root', tmpRoot], {
            cwd: ROOT,
            encoding: 'utf8',
            stdio: 'pipe',
          });
        } catch (err) {
          failed = true;
          assert.equal(err.status, 1, `Expected exit 1 for ${c.expectedRule}`);
          assert.ok(
            String(err.stderr).includes(c.expectedRule),
            `Expected ${c.expectedRule} in stderr, got: ${err.stderr}`,
          );
        }
        assert.equal(failed, true, `check-copy-compliance.mjs must fail on ${c.expectedRule}`);
      } finally {
        fs.writeFileSync(c.file, original);
      }
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('check-copy-compliance.mjs fault injection: fails exit 1 on commercial monetization tokens (EN + i18n) while allowlisting the 3 open-source font names', () => {
  const tmpRoot = createCleanFixtureRoot();
  try {
    // Allowlist verification: 3 open-source font names must pass cleanly
    const readmePath = path.join(tmpRoot, 'README.md');
    const baseReadme = fs.readFileSync(readmePath, 'utf8');
    fs.writeFileSync(readmePath, `${baseReadme}\nFonts: Be Vietnam Pro, Crimson Pro, Source Code Pro.\n`);
    const okOut = execFileSync(process.execPath, [CHECK_SCRIPT, '--root', tmpRoot], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.match(okOut, /Copy compliance OK: 0 violations/);
    fs.writeFileSync(readmePath, baseReadme);

    const paidCases = [
      { token: ['PhotoDew', 'Pro'].join(' '), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['Pro', 'mode'].join(' '), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['switch', 'to', 'Pro'].join(' '), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['open', 'Pro'].join(' '), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['Upgrade', 'to', 'Pro'].join(' '), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['Sub', 'scription'].join(''), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['Pri', 'cing'].join(''), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['Paid', 'plan'].join(' '), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['Entitle', 'ment'].join(''), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['License', 'key'].join(' '), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['Free', 'trial'].join(' '), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['Free', 'mium'].join(''), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['Pay', 'wall'].join(''), expectedRule: 'REDLINE_PAID_PRO' },
      { token: ['专', '业', '版'].join(''), expectedRule: 'REDLINE_PAID_PRO_I18N' },
      { token: ['付', '费', '版'].join(''), expectedRule: 'REDLINE_PAID_PRO_I18N' },
      { token: ['订', '阅'].join(''), expectedRule: 'REDLINE_PAID_PRO_I18N' },
      { token: ['授', '权', '令', '牌'].join(''), expectedRule: 'REDLINE_PAID_PRO_I18N' },
      { token: ['授', '权', '码'].join(''), expectedRule: 'REDLINE_PAID_PRO_I18N' },
      { token: ['Pro', 'で'].join(' '), expectedRule: 'REDLINE_PAID_PRO_I18N' },
      { token: ['Pro', '에서'].join(''), expectedRule: 'REDLINE_PAID_PRO_I18N' },
    ];

    const listingPath = path.join(tmpRoot, 'store-assets', 'LISTING_COPY.md');
    const baseListing = fs.readFileSync(listingPath, 'utf8');

    for (const c of paidCases) {
      fs.writeFileSync(listingPath, `${baseListing}\n${c.token}\n`);
      let failed = false;
      try {
        execFileSync(process.execPath, [CHECK_SCRIPT, '--root', tmpRoot], {
          cwd: ROOT,
          encoding: 'utf8',
          stdio: 'pipe',
        });
      } catch (err) {
        failed = true;
        assert.equal(err.status, 1, `Expected exit 1 for ${c.token}`);
        assert.ok(
          String(err.stderr).includes(c.expectedRule),
          `Expected ${c.expectedRule} in stderr for ${c.token}, got: ${err.stderr}`,
        );
      } finally {
        fs.writeFileSync(listingPath, baseListing);
      }
      assert.equal(failed, true, `check-copy-compliance.mjs must reject ${c.token}`);
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('check-copy-compliance.mjs fault injection: fails exit 1 when required KYB truth or free-forever disclosure is missing', () => {
  const tmpRoot = createCleanFixtureRoot();
  try {
    fs.writeFileSync(path.join(tmpRoot, 'PRIVACY.md'), '# Privacy\nNo entity listed.\n');
    let failed = false;
    try {
      execFileSync(process.execPath, [CHECK_SCRIPT, '--root', tmpRoot], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (err) {
      failed = true;
      assert.equal(err.status, 1);
      assert.match(String(err.stderr), /KYB_MISSING/);
      assert.match(String(err.stderr), /FREE_FOREVER_MISSING/);
    }
    assert.equal(failed, true, 'check-copy-compliance.mjs must fail when KYB or free-forever details are missing');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('check-copy-compliance.mjs fault injection: rejects non-role @utteria.com emails while allowing support@utteria.com', () => {
  const tmpRoot = createCleanFixtureRoot();
  try {
    // Allowlist verification: role email support@utteria.com (any casing) must pass cleanly.
    const readmePath = path.join(tmpRoot, 'README.md');
    const baseReadme = fs.readFileSync(readmePath, 'utf8');
    fs.writeFileSync(readmePath, `${baseReadme}\nSupport: support@utteria.com / SUPPORT@UTTERIA.COM\n`);
    const okOut = execFileSync(process.execPath, [CHECK_SCRIPT, '--root', tmpRoot], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.match(okOut, /Copy compliance OK: 0 violations/);
    fs.writeFileSync(readmePath, baseReadme);

    // Dynamically assemble neutral synthetic non-role email so this test file itself stays 100% clean.
    const syntheticEmail = ['alice', 'utteria.com'].join('@');
    const targets = [
      path.join(tmpRoot, 'README.md'),
      path.join(tmpRoot, 'PRIVACY.md'),
      path.join(tmpRoot, 'store-assets', 'LISTING_COPY.md'),
    ];

    for (const file of targets) {
      const original = fs.readFileSync(file, 'utf8');
      try {
        fs.writeFileSync(file, `${original}\nContact: ${syntheticEmail}\n`);
        let failed = false;
        try {
          execFileSync(process.execPath, [CHECK_SCRIPT, '--root', tmpRoot], {
            cwd: ROOT,
            encoding: 'utf8',
            stdio: 'pipe',
          });
        } catch (err) {
          failed = true;
          assert.equal(err.status, 1, `Expected exit 1 for ${syntheticEmail} in ${path.basename(file)}`);
          assert.ok(
            String(err.stderr).includes('non-role-utteria-email'),
            `Expected non-role-utteria-email in stderr, got: ${err.stderr}`,
          );
          assert.ok(
            String(err.stderr).includes('non-role @utteria.com email (use support@utteria.com)'),
            `Expected rule label in stderr, got: ${err.stderr}`,
          );
        }
        assert.equal(failed, true, `check-copy-compliance.mjs must reject ${syntheticEmail}`);
      } finally {
        fs.writeFileSync(file, original);
      }
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
