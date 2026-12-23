import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKGROUND_SRC = fs.readFileSync(path.join(ROOT, 'background.js'), 'utf8');

function createBackgroundHarness(options = {}) {
  const syncStore = { ...(options.syncStore || {}) };
  const sessionStore = { ...(options.sessionStore || {}) };
  const calls = [];
  const createdTabs = [];
  const badgeUpdates = [];
  const titleUpdates = [];
  const listeners = {
    onClicked: null,
    onMessage: null,
    onInstalled: null,
    onStartup: null,
  };

  const extensionId = options.extensionId || 'test-photodew-ext-id';
  const sessionQuotaBytes = options.sessionQuotaBytes ?? 10 * 1024 * 1024;

  const chrome = {
    runtime: {
      id: extensionId,
      lastError: null,
      getURL: (p = '') => `chrome-extension://${extensionId}/${String(p).replace(/^\/+/, '')}`,
      onInstalled: { addListener: (fn) => { listeners.onInstalled = fn; } },
      onStartup: { addListener: (fn) => { listeners.onStartup = fn; } },
      onMessage: { addListener: (fn) => { listeners.onMessage = fn; } },
    },
    i18n: {
      getUILanguage: () => options.uiLanguage || 'en',
      getMessage: (key) => options.i18n?.[key] || key,
    },
    contextMenus: {
      removeAll: (cb) => { cb?.(); },
      create: () => {},
      onClicked: { addListener: (fn) => { listeners.onClicked = fn; } },
    },
    storage: {
      sync: {
        get: async (defaults) => {
          if (typeof defaults === 'string') return { [defaults]: syncStore[defaults] };
          const out = { ...defaults };
          for (const k of Object.keys(out)) {
            if (k in syncStore) out[k] = syncStore[k];
          }
          return out;
        },
        set: async (items) => { Object.assign(syncStore, items); },
      },
      session: {
        QUOTA_BYTES: sessionQuotaBytes,
        get: async (keys) => {
          calls.push({ api: 'session.get', keys });
          if (keys === null || keys === undefined) return { ...sessionStore };
          if (typeof keys === 'string') {
            return keys in sessionStore ? { [keys]: sessionStore[keys] } : {};
          }
          const out = {};
          for (const k of Array.isArray(keys) ? keys : Object.keys(keys)) {
            if (k in sessionStore) out[k] = sessionStore[k];
          }
          return out;
        },
        set: async (items) => {
          calls.push({ api: 'session.set', keys: Object.keys(items) });
          if (options.failSessionSetWith) {
            throw options.failSessionSetWith;
          }
          const candidate = { ...sessionStore, ...items };
          const totalBytes = Buffer.byteLength(JSON.stringify(candidate), 'utf8');
          if (totalBytes > sessionQuotaBytes) {
            throw new Error('Resource::kQuotaBytes quota exceeded');
          }
          Object.assign(sessionStore, items);
        },
        remove: async (keys) => {
          const list = Array.isArray(keys) ? keys : [keys];
          calls.push({ api: 'session.remove', keys: list });
          for (const k of list) delete sessionStore[k];
        },
      },
    },
    scripting: {
      executeScript: async (injection) => {
        calls.push({ api: 'scripting.executeScript', target: injection.target, args: injection.args });
        if (options.onExecuteScript) {
          return options.onExecuteScript(injection);
        }
        return [{ result: { ok: false, errorCode: 'IMAGE_UNAVAILABLE' } }];
      },
    },
    tabs: {
      create: async (props) => {
        calls.push({ api: 'tabs.create', url: props.url });
        createdTabs.push(props);
        return { id: 100 + createdTabs.length, ...props };
      },
      query: async () => options.activeTabs || [{ id: 10, windowId: 1 }],
      captureVisibleTab: async (windowId, opts) => {
        calls.push({ api: 'tabs.captureVisibleTab', windowId, opts });
        if (options.onCaptureVisibleTab) return options.onCaptureVisibleTab(windowId, opts);
        return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=';
      },
    },
    action: {
      setBadgeText: async (details) => {
        calls.push({ api: 'action.setBadgeText', details });
        badgeUpdates.push(details);
      },
      setBadgeBackgroundColor: async (details) => {
        calls.push({ api: 'action.setBadgeBackgroundColor', details });
      },
      setTitle: async (details) => {
        calls.push({ api: 'action.setTitle', details });
        titleUpdates.push(details);
      },
    },
  };

  let uuidCounter = 0;
  const sandbox = {
    chrome,
    console,
    URL,
    TextEncoder,
    Uint8Array,
    ArrayBuffer,
    Blob,
    btoa,
    atob,
    Date,
    Math,
    Promise,
    Set,
    Map,
    Error,
    setTimeout: (fn) => {
      // Do not keep event loop open in unit tests.
      return { unref: () => {}, fn };
    },
    clearTimeout: () => {},
    crypto: {
      randomUUID: () => `handoff-uuid-${++uuidCounter}`,
    },
    fetch: options.fetch || (async (url) => {
      if (String(url).startsWith('data:')) {
        const [, meta, data] = String(url).match(/^data:([^;]+);base64,(.*)$/) || [];
        const buf = Buffer.from(data || '', 'base64');
        return {
          ok: true,
          blob: async () => new Blob([buf], { type: meta || 'image/png' }),
        };
      }
      throw new TypeError('Failed to fetch (blocked by site policy)');
    }),
  };

  if (options.createImageBitmap) sandbox.createImageBitmap = options.createImageBitmap;
  if (options.OffscreenCanvas) sandbox.OffscreenCanvas = options.OffscreenCanvas;

  vm.createContext(sandbox);
  vm.runInContext(BACKGROUND_SRC, sandbox, { filename: 'background.js' });

  function dispatchMessage(message, sender) {
    return new Promise((resolve) => {
      let responded = false;
      const ret = listeners.onMessage(message, sender, (resp) => {
        responded = true;
        resolve(resp);
      });
      if (!ret && !responded) {
        resolve(undefined);
      }
    });
  }

  return {
    chrome,
    syncStore,
    sessionStore,
    calls,
    createdTabs,
    badgeUpdates,
    titleUpdates,
    listeners,
    extensionId,
    dispatchMessage,
  };
}

test('MENU_EDIT_IMAGE captures image via chrome.scripting.executeScript in target tab/frame with zero URL query fallback', async () => {
  const sampleBase64 = Buffer.from('fake-png-bytes-1234').toString('base64');
  const h = createBackgroundHarness({
    onExecuteScript: async () => [{
      result: {
        ok: true,
        bytesBase64: sampleBase64,
        mimeType: 'image/png',
      },
    }],
  });

  await h.listeners.onClicked(
    { menuItemId: 'photodew-edit-image', srcUrl: 'https://images.example.test/sample/photo.png', frameId: 7 },
    { id: 42, windowId: 1 },
  );

  const scriptCall = h.calls.find((c) => c.api === 'scripting.executeScript');
  assert.ok(scriptCall, 'must call chrome.scripting.executeScript');
  assert.deepEqual(JSON.parse(JSON.stringify(scriptCall.target)), { tabId: 42, frameIds: [7] });

  assert.equal(h.createdTabs.length, 1);
  assert.equal(new URL(h.createdTabs[0].url).search, '?source=extension', 'must only pass ?source=extension and never forward image URLs in query params');
  assert.match(h.createdTabs[0].url, /^https:\/\/photodew\.com\/\?source=extension#ext-handoff=handoff-uuid-1$/);

  const stored = h.sessionStore['handoff:handoff-uuid-1'];
  assert.ok(stored);
  assert.equal(stored.bytesBase64, sampleBase64);
  assert.equal(stored.filename, 'photo.png');
  assert.equal(stored.resized, undefined, 'unmodified image must not set resized metadata');
  assert.equal(stored.originalWidth, undefined);
  assert.equal(stored.originalHeight, undefined);
});

test('MENU_EDIT_IMAGE shows local error feedback and never opens blank tab or forwards URL on tainted/uncapturable image', async () => {
  const h = createBackgroundHarness({
    onExecuteScript: async (inj) => {
      // First call is capture; second call (if any) may be toast injection.
      if (inj.args?.[0] === 'https://restricted.example.test/tainted.jpg') {
        return [{ result: { ok: false, errorCode: 'IMAGE_TAINTED' } }];
      }
      return [{ result: null }];
    },
  });

  await h.listeners.onClicked(
    { menuItemId: 'photodew-edit-image', srcUrl: 'https://restricted.example.test/tainted.jpg', frameId: 0 },
    { id: 55, windowId: 1 },
  );

  assert.equal(h.createdTabs.length, 0, 'must not open a PhotoDew tab on uncapturable image');
  assert.ok(
    h.badgeUpdates.some((b) => b.text === '!' && b.tabId === 55),
    'must show explicit local badge error on source tab',
  );
  assert.ok(
    h.titleUpdates.some((t) => t.tabId === 55 && typeof t.title === 'string' && t.title.length > 0),
    'must set informative error tooltip on action badge',
  );
});

test('storeAndOpenHandoff prunes expired and old handoff entries BEFORE chrome.storage.session.set', async () => {
  const now = Date.now();
  const expiredPayload = { bytesBase64: 'A'.repeat(1024), createdAt: now - 10 * 60 * 1000 };
  const oldLargePayload = { bytesBase64: 'B'.repeat(5 * 1024 * 1024), createdAt: now - 30_000 };
  const freshBase64 = Buffer.alloc(3.5 * 1024 * 1024, 0x55).toString('base64'); // ~4.67 MiB encoded

  const h = createBackgroundHarness({
    sessionStore: {
      'handoff:expired-1': expiredPayload,
      'handoff:old-large': oldLargePayload,
    },
    onCaptureVisibleTab: async () => `data:image/png;base64,${freshBase64}`,
  });

  const resp = await h.dispatchMessage(
    { type: 'photodew:capture-active-tab' },
    { id: h.extensionId, url: `chrome-extension://${h.extensionId}/popup.html` },
  );

  assert.equal(resp.ok, true);
  const removeIdx = h.calls.findIndex((c) => c.api === 'session.remove');
  const setIdx = h.calls.findIndex((c) => c.api === 'session.set');
  assert.ok(removeIdx !== -1, 'must prune existing handoff entries');
  assert.ok(setIdx !== -1, 'must call session.set');
  assert.ok(removeIdx < setIdx, `session.remove (idx ${removeIdx}) must execute BEFORE session.set (idx ${setIdx})`);
  assert.equal('handoff:expired-1' in h.sessionStore, false);
  assert.equal('handoff:old-large' in h.sessionStore, false);
});

test('oversized image (>8 MiB encoded) is compressed via OffscreenCanvas WebP to stay under 8 MiB quota', async () => {
  const rawOversized = Buffer.alloc(7 * 1024 * 1024, 0xAB); // >9.3 MiB base64
  const compressedBytes = Buffer.alloc(1.2 * 1024 * 1024, 0xCD); // ~1.6 MiB base64
  let closed = false;
  const qualitiesTried = [];

  class FakeOffscreenCanvas {
    constructor(w, h) {
      this.width = w;
      this.height = h;
    }
    getContext() {
      return { drawImage: () => {} };
    }
    async convertToBlob({ type, quality }) {
      qualitiesTried.push({ type, quality, width: this.width, height: this.height });
      return new Blob([compressedBytes], { type });
    }
  }

  const h = createBackgroundHarness({
    createImageBitmap: async () => ({
      width: 3840,
      height: 2160,
      close: () => { closed = true; },
    }),
    OffscreenCanvas: FakeOffscreenCanvas,
    onCaptureVisibleTab: async () => `data:image/png;base64,${rawOversized.toString('base64')}`,
  });

  const resp = await h.dispatchMessage(
    { type: 'photodew:capture-active-tab' },
    { id: h.extensionId, url: `chrome-extension://${h.extensionId}/popup.html` },
  );

  assert.equal(resp.ok, true);
  assert.equal(closed, true, 'bitmap must be closed after compression');
  assert.ok(qualitiesTried.length >= 1 && qualitiesTried[0].type === 'image/webp');
  const stored = h.sessionStore['handoff:handoff-uuid-1'];
  assert.ok(stored);
  assert.equal(stored.mimeType, 'image/webp');
  assert.ok(stored.bytesBase64.length < 8 * 1024 * 1024);
  assert.equal(stored.resized, true, 'compressed/downscaled image must attach resized: true');
  assert.equal(stored.originalWidth, 3840);
  assert.equal(stored.originalHeight, 2160);
});

test('oversized image that cannot fit < 8 MiB returns structured { ok: false, errorCode: IMAGE_TOO_LARGE }', async () => {
  const rawOversized = Buffer.alloc(7 * 1024 * 1024, 0xEF);
  const h = createBackgroundHarness({
    onCaptureVisibleTab: async () => `data:image/png;base64,${rawOversized.toString('base64')}`,
  });

  const resp = await h.dispatchMessage(
    { type: 'photodew:capture-active-tab' },
    { id: h.extensionId, url: `chrome-extension://${h.extensionId}/popup.html` },
  );

  assert.deepEqual(JSON.parse(JSON.stringify(resp)), { ok: false, errorCode: 'IMAGE_TOO_LARGE' });
  assert.equal(h.calls.some((c) => c.api === 'session.set'), false);
  assert.equal(h.createdTabs.length, 0);
});

test('storage.session.set failure is caught and returns structured { ok: false, errorCode }', async () => {
  const h = createBackgroundHarness({
    failSessionSetWith: new Error('QUOTA_BYTES quota exceeded'),
  });

  const resp = await h.dispatchMessage(
    { type: 'photodew:capture-active-tab' },
    { id: h.extensionId, url: `chrome-extension://${h.extensionId}/popup.html` },
  );

  assert.equal(resp.ok, false);
  assert.equal(resp.errorCode, 'STORAGE_QUOTA_EXCEEDED');
  assert.equal(h.createdTabs.length, 0);
});

test('consume-handoff reads WITHOUT deleting; ack-handoff deletes the handoff entry', async () => {
  const h = createBackgroundHarness({
    sessionStore: {
      'handoff:abc-123': {
        bytesBase64: 'AQID',
        mimeType: 'image/png',
        filename: 'test.png',
        createdAt: Date.now(),
      },
    },
  });

  const validContentSender = {
    id: h.extensionId,
    tab: { id: 9 },
    url: 'https://photodew.com/?source=extension#ext-handoff=abc-123',
    origin: 'https://photodew.com',
  };

  const firstRead = await h.dispatchMessage(
    { type: 'photodew:consume-handoff', handoffId: 'abc-123' },
    validContentSender,
  );
  assert.equal(firstRead.ok, true);
  assert.equal(firstRead.payload.bytesBase64, 'AQID');
  assert.ok('handoff:abc-123' in h.sessionStore, 'consume-handoff must NOT delete session entry');

  // A retry read before ACK must still succeed.
  const secondRead = await h.dispatchMessage(
    { type: 'photodew:consume-handoff', handoffId: 'abc-123' },
    validContentSender,
  );
  assert.equal(secondRead.ok, true);

  // ACK deletes the entry.
  const ackResp = await h.dispatchMessage(
    { type: 'photodew:ack-handoff', handoffId: 'abc-123' },
    validContentSender,
  );
  assert.equal(ackResp.ok, true);
  assert.equal('handoff:abc-123' in h.sessionStore, false, 'ack-handoff must delete session entry');

  const thirdRead = await h.dispatchMessage(
    { type: 'photodew:consume-handoff', handoffId: 'abc-123' },
    validContentSender,
  );
  assert.equal(thirdRead.ok, false);
  assert.equal(thirdRead.payload, null);
});

test('invalid persisted targetOrigin (e.g., stale http://localhost:5173) falls back to https://photodew.com', async () => {
  const h = createBackgroundHarness({
    syncStore: { targetOrigin: 'http://localhost:5173/' },
  });

  const resp = await h.dispatchMessage(
    { type: 'photodew:capture-active-tab' },
    { id: h.extensionId, url: `chrome-extension://${h.extensionId}/popup.html` },
  );

  assert.equal(resp.ok, true);
  assert.equal(h.createdTabs.length, 1);
  assert.ok(
    h.createdTabs[0].url.startsWith('https://photodew.com/?source=extension#ext-handoff='),
    `Expected fallback to https://photodew.com, got ${h.createdTabs[0].url}`,
  );
});

test('valid persisted targetOrigin https://beta.photodew.com is respected', async () => {
  const h = createBackgroundHarness({
    syncStore: { targetOrigin: 'https://beta.photodew.com/' },
  });

  const resp = await h.dispatchMessage(
    { type: 'photodew:capture-active-tab' },
    { id: h.extensionId, url: `chrome-extension://${h.extensionId}/popup.html` },
  );

  assert.equal(resp.ok, true);
  assert.ok(h.createdTabs[0].url.startsWith('https://beta.photodew.com/?source=extension#ext-handoff='));
});

test('chrome.runtime.onMessage rejects spoofed sender.id and unauthorized sender origins', async () => {
  const h = createBackgroundHarness({
    sessionStore: {
      'handoff:secret-id': {
        bytesBase64: 'AQID',
        mimeType: 'image/png',
        filename: 'secret.png',
        createdAt: Date.now(),
      },
    },
  });

  // Wrong extension ID
  const wrongId = await h.dispatchMessage(
    { type: 'photodew:consume-handoff', handoffId: 'secret-id' },
    { id: 'attacker-extension-id', url: 'https://photodew.com/' },
  );
  assert.equal(wrongId.ok, false);
  assert.equal(wrongId.errorCode, 'UNAUTHORIZED_SENDER');

  // Untrusted web origin trying to steal handoff
  const evilOrigin = await h.dispatchMessage(
    { type: 'photodew:consume-handoff', handoffId: 'secret-id' },
    { id: h.extensionId, tab: { id: 1 }, url: 'https://evil.example.com/steal', origin: 'https://evil.example.com' },
  );
  assert.equal(evilOrigin.ok, false);
  assert.equal(evilOrigin.errorCode, 'UNAUTHORIZED_ORIGIN');
  assert.ok('handoff:secret-id' in h.sessionStore);

  // Untrusted web origin trying to ACK/delete handoff
  const evilAck = await h.dispatchMessage(
    { type: 'photodew:ack-handoff', handoffId: 'secret-id' },
    { id: h.extensionId, tab: { id: 1 }, url: 'https://evil.example.com/steal', origin: 'https://evil.example.com' },
  );
  assert.equal(evilAck.ok, false);
  assert.equal(evilAck.errorCode, 'UNAUTHORIZED_ORIGIN');
  assert.ok('handoff:secret-id' in h.sessionStore);

  // Content script trying to invoke popup-only capture-active-tab
  const spoofedCapture = await h.dispatchMessage(
    { type: 'photodew:capture-active-tab' },
    { id: h.extensionId, tab: { id: 1 }, url: 'https://photodew.com/', origin: 'https://photodew.com' },
  );
  assert.equal(spoofedCapture.ok, false);
  assert.equal(spoofedCapture.errorCode, 'UNAUTHORIZED_ORIGIN');
});

test('injected page-context capture function supports credentials:include fetch, <img> canvas fallback, and taint detection', async () => {
  let injectedFn = null;
  const h = createBackgroundHarness({
    onExecuteScript: async (inj) => {
      if (!injectedFn) injectedFn = inj.func;
      return [{ result: { ok: false, errorCode: 'IMAGE_UNAVAILABLE' } }];
    },
  });

  await h.listeners.onClicked(
    { menuItemId: 'photodew-edit-image', srcUrl: 'https://images.example.test/sample/a.png', frameId: 0 },
    { id: 1, windowId: 1 },
  );
  assert.equal(typeof injectedFn, 'function');

  // Re-evaluate function source in an isolated page realm (just like chrome.scripting.executeScript)
  const fnSource = `(${injectedFn.toString()})`;

  // 1. Page fetch with credentials: 'include'
  const fetchInits = [];
  const page1 = vm.createContext({
    Uint8Array,
    btoa,
    URL,
    fetch: async (_url, init) => {
      fetchInits.push(init);
      return {
        ok: true,
        blob: async () => new Blob([Buffer.from('sample-img-bytes')], { type: 'image/png' }),
      };
    },
    document: { images: [], baseURI: 'https://images.example.test/' },
  });
  const res1 = await vm.runInContext(fnSource, page1)('https://images.example.test/sample/a.png');
  assert.equal(res1.ok, true);
  assert.equal(fetchInits[0].credentials, 'include');
  assert.equal(res1.bytesBase64, Buffer.from('sample-img-bytes').toString('base64'));

  // 2. Fallback to loaded <img> -> canvas when fetch fails
  const canvasB64 = Buffer.from('canvas-png').toString('base64');
  const page2 = vm.createContext({
    Uint8Array,
    btoa,
    URL,
    fetch: async () => { throw new TypeError('blocked'); },
    document: {
      baseURI: 'https://example.com/',
      images: [{
        currentSrc: 'https://cdn.example.com/pic.png',
        src: 'https://cdn.example.com/pic.png',
        complete: true,
        naturalWidth: 10,
        naturalHeight: 10,
        getAttribute: () => 'https://cdn.example.com/pic.png',
      }],
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ drawImage: () => {} }),
        toDataURL: () => `data:image/png;base64,${canvasB64}`,
      }),
    },
  });
  const res2 = await vm.runInContext(fnSource, page2)('https://cdn.example.com/pic.png');
  assert.equal(res2.ok, true);
  assert.equal(res2.bytesBase64, canvasB64);

  // 3. Restricted tainted canvas returns IMAGE_TAINTED
  const page3 = vm.createContext({
    Uint8Array,
    btoa,
    URL,
    fetch: async () => { throw new TypeError('blocked'); },
    document: {
      baseURI: 'https://example.com/',
      images: [{
        currentSrc: 'https://other.example.net/tainted.png',
        src: 'https://other.example.net/tainted.png',
        complete: true,
        naturalWidth: 10,
        naturalHeight: 10,
        getAttribute: () => 'https://other.example.net/tainted.png',
      }],
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ drawImage: () => {} }),
        toDataURL: () => { throw new Error('SecurityError: Tainted canvases may not be exported.'); },
      }),
    },
  });
  const res3 = await vm.runInContext(fnSource, page3)('https://other.example.net/tainted.png');
  assert.deepEqual(JSON.parse(JSON.stringify(res3)), { ok: false, errorCode: 'IMAGE_TAINTED' });
});

test('showPageErrorToast applies dir=rtl, left/logical margin, and comfortable line-height for ar/he/fa', async () => {
  let toastInjection = null;
  const h = createBackgroundHarness({
    uiLanguage: 'ar',
    i18n: { errorImageTainted: 'رسالة خطأ تجريبية' },
    onExecuteScript: async (inj) => {
      if (inj.args?.[0] === 'https://restricted.example.test/sample.jpg') {
        return [{ result: { ok: false, errorCode: 'IMAGE_TAINTED' } }];
      }
      toastInjection = inj;
      return [{ result: null }];
    },
  });

  await h.listeners.onClicked(
    { menuItemId: 'photodew-edit-image', srcUrl: 'https://restricted.example.test/sample.jpg', frameId: 0 },
    { id: 77, windowId: 1 },
  );

  assert.ok(toastInjection && typeof toastInjection.func === 'function');
  assert.equal(toastInjection.args[1], true);
  assert.equal(toastInjection.args[2], 'ar');

  const appended = [];
  const pageRealm = vm.createContext({
    document: {
      getElementById: () => null,
      createElement: () => ({
        id: '',
        dir: '',
        lang: '',
        textContent: '',
        style: {},
        setAttribute: () => {},
        remove: () => {},
      }),
      body: {
        appendChild: (node) => {
          appended.push(node);
          return node;
        },
      },
    },
    setTimeout: () => 0,
  });

  vm.runInContext(`(${toastInjection.func.toString()})`, pageRealm)(...toastInjection.args);
  assert.equal(appended.length, 1);
  assert.equal(appended[0].dir, 'rtl');
  assert.equal(appended[0].lang, 'ar');
  assert.equal(appended[0].style.left, '16px');
  assert.equal(appended[0].style.marginInlineEnd, '16px');
  assert.equal(appended[0].style.lineHeight, '1.65');
});

