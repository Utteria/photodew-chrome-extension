import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POPUP_SRC = fs.readFileSync(path.join(ROOT, 'popup.js'), 'utf8');
const POPUP_HTML = fs.readFileSync(path.join(ROOT, 'popup.html'), 'utf8');
const OPTIONS_SRC = fs.readFileSync(path.join(ROOT, 'options.js'), 'utf8');
const OPTIONS_HTML = fs.readFileSync(path.join(ROOT, 'options.html'), 'utf8');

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
      getUILanguage: () => options.uiLanguage || 'en',
      getMessage: (key) => options.i18n?.[key] || `msg:${key}`,
    },
  };

  const docElement = { dir: 'ltr', lang: 'en' };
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
      documentElement: docElement,
      querySelectorAll: () => [],
      getElementById: (id) => elements.get(id) || null,
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(POPUP_SRC, sandbox, { filename: 'popup.js' });

  return {
    elements,
    docElement,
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

test('popup.js and options.js set documentElement.lang and dir=rtl for RTL UI languages', async () => {
  const hPopup = createPopupHarness({ uiLanguage: 'fa' });
  await new Promise((r) => setImmediate(r));
  assert.equal(hPopup.docElement.lang, 'fa');
  assert.equal(hPopup.docElement.dir, 'rtl');

  assert.match(OPTIONS_HTML, /<title data-i18n="optionsPageTitle">/);
  assert.doesNotMatch(OPTIONS_HTML, /optionsBadge/);

  const optDocEl = { dir: 'ltr', lang: 'en' };
  const titleEl = {
    getAttribute: (k) => (k === 'data-i18n' ? 'optionsPageTitle' : null),
    textContent: '',
  };
  const optSandbox = {
    chrome: {
      storage: { sync: { get: async (d) => d, set: async () => {} } },
      i18n: {
        getUILanguage: () => 'ar',
        getMessage: (k) => (k === 'optionsPageTitle' ? 'إعدادات إضافة PhotoDew' : k),
      },
    },
    Set,
    String,
    setTimeout: () => 0,
    document: {
      documentElement: optDocEl,
      querySelectorAll: () => [titleEl],
      getElementById: () => null,
    },
  };
  vm.createContext(optSandbox);
  vm.runInContext(OPTIONS_SRC, optSandbox, { filename: 'options.js' });
  await new Promise((r) => setImmediate(r));
  assert.equal(optDocEl.lang, 'ar');
  assert.equal(optDocEl.dir, 'rtl');
  assert.equal(titleEl.textContent, 'إعدادات إضافة PhotoDew');
});
