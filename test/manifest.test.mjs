import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = path.join(ROOT, 'manifest.json');

test('manifest.json meets 0.2.0 permission hygiene and scripting requirements', () => {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, '0.2.0');
  assert.equal('host_permissions' in manifest, false, 'host_permissions must be removed');

  assert.ok(Array.isArray(manifest.permissions));
  assert.ok(manifest.permissions.includes('scripting'), 'permissions must include scripting');
  assert.ok(manifest.permissions.includes('activeTab'), 'permissions must include activeTab');
  assert.ok(manifest.permissions.includes('contextMenus'), 'permissions must include contextMenus');
  assert.ok(manifest.permissions.includes('storage'), 'permissions must include storage');

  const matches = (manifest.content_scripts || []).flatMap((cs) => cs.matches || []);
  assert.deepEqual(matches, [
    'https://photodew.com/*',
    'https://www.photodew.com/*',
    'https://beta.photodew.com/*',
  ]);
  for (const m of matches) {
    assert.ok(!m.includes('localhost'), 'content_scripts.matches must not include localhost');
    assert.ok(!m.includes('127.0.0.1'), 'content_scripts.matches must not include 127.0.0.1');
    assert.notEqual(m, '<all_urls>', 'content_scripts.matches must not include <all_urls>');
  }
});
