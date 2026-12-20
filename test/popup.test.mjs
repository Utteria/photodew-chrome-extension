import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POPUP_SRC = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
const POPUP_HTML = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');

function createPopupHarness(options = {}) {
  const elements = new Map();
  let windowClosed = false;

  function makeEl(id, hidden = false) {
    const listeners = {};
    const el = {
      id,
      textContent: '',
      hidden,
      disabled: false,
      getAttribute: () => null,
      addEventListener: (type, fn) => { listeners[type] = fn; },
      click: () => listeners.click?.(),
    };
    elements.set(id, el);
    return el;
  }

  makeEl('target-label');
  makeEl('capture-btn');
  makeEl('open-btn');
  makeEl('options-btn');
  makeEl('error-banner', true);

  const chrome = {
    runtime: {
      lastError: null,
      sendMessage: (msg, cb) => {
        if (options.sendMessage) {
          options.sendMessage(msg, cb, chrome.runtime);
          return;
        }
        cb?.({ ok: true });
      },
      openOptionsPage: () => {},
    },
    storage: {
      sync: {
        get: async (defaults) => ({ ...defaults, ...(options.syncStore || {}) }),
      },
    },
    tabs: {
      create: () => {},
    },
    i18n: {
      getUILanguage: () => 'en',
      getMessage: (key) => options.i18n?.[key] || `msg:${key}`,
    },
  };

  const sandbox = {
    chrome,
    URL,
    Set,
    String,
    console,
    window: {
      close: () => { windowClosed = true; },
    },
    document: {
      documentElement: { dir: 'ltr' },
      querySelectorAll: () => [],
      getElementById: (id) => elements.get(id) || null,
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(POPUP_SRC, sandbox, { filename: 'popup.js' });

  return {
    elements,
    isClosed: () => windowClosed,
  };
}

test('popup.html contains #error-banner element for error feedback', () => {
  assert.match(POPUP_HTML, /id="error-banner"/);
});

test('popup.js renders localized error when chrome.runtime.lastError occurs and keeps popup open', async () => {
  const h = createPopupHarness({
    i18n: { errorCaptureFailed: 'Capture failed localized' },
    sendMessage: (_msg, cb, runtime) => {
      runtime.lastError = { message: 'Could not establish connection.' };
      cb(undefined);
      runtime.lastError = null;
    },
  });

  await new Promise((r) => setImmediate(r));
  h.elements.get('capture-btn').click();

  assert.equal(h.isClosed(), false, 'popup must stay open on runtime.lastError');
  const banner = h.elements.get('error-banner');
  assert.equal(banner.hidden, false);
  assert.equal(banner.textContent, 'Capture failed localized');
});

test('popup.js renders localized error when response.ok is false (e.g. IMAGE_TOO_LARGE)', async () => {
  const h = createPopupHarness({
    i18n: { errorImageTooLarge: 'Image too large localized' },
    sendMessage: (_msg, cb) => {
      cb({ ok: false, errorCode: 'IMAGE_TOO_LARGE' });
    },
  });

  await new Promise((r) => setImmediate(r));
  h.elements.get('capture-btn').click();

  assert.equal(h.isClosed(), false, 'popup must stay open when response.ok is false');
  const banner = h.elements.get('error-banner');
  assert.equal(banner.hidden, false);
  assert.equal(banner.textContent, 'Image too large localized');
});

test('popup.js closes popup when capture succeeds (response.ok === true)', async () => {
  const h = createPopupHarness({
    sendMessage: (_msg, cb) => {
      cb({ ok: true });
    },
  });

  await new Promise((r) => setImmediate(r));
  h.elements.get('capture-btn').click();

  assert.equal(h.isClosed(), true, 'popup should close on successful capture');
});
