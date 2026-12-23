import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_SRC = fs.readFileSync(path.join(ROOT, 'content-handoff.js'), 'utf8');

function createContentHarness(options = {}) {
  const origin = options.origin || 'https://photodew.com';
  const hash = options.hash ?? '#ext-handoff=test-id-1';
  const sentRuntimeMessages = [];
  const postedWindowMessages = [];
  const messageListeners = new Set();
  const appendedNodes = [];

  let now = 0;
  let nextTimerId = 1;
  const timers = new Map();

  function fakeSetTimeout(fn, delay = 0) {
    const id = nextTimerId++;
    timers.set(id, { fn, runAt: now + delay });
    return id;
  }

  function fakeClearTimeout(id) {
    timers.delete(id);
  }

  function advanceTime(ms) {
    const target = now + ms;
    while (true) {
      let nextEntry = null;
      for (const [id, entry] of timers.entries()) {
        if (entry.runAt <= target && (!nextEntry || entry.runAt < nextEntry.entry.runAt)) {
          nextEntry = { id, entry };
        }
      }
      if (!nextEntry) break;
      timers.delete(nextEntry.id);
      now = nextEntry.entry.runAt;
      nextEntry.entry.fn();
    }
    now = target;
  }

  function createFakeElement(tag) {
    const attrs = {};
    const children = [];
    const elListeners = {};
    const el = {
      tagName: tag.toUpperCase(),
      textContent: '',
      style: {},
      children,
      parentNode: null,
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getAttribute: (k) => attrs[k] ?? null,
      appendChild: (child) => {
        child.parentNode = el;
        children.push(child);
        return child;
      },
      remove: () => {
        const idx = appendedNodes.indexOf(el);
        if (idx >= 0) appendedNodes.splice(idx, 1);
      },
      addEventListener: (type, fn) => {
        elListeners[type] = fn;
      },
    };
    return el;
  }

  const document = {
    body: {
      appendChild: (node) => {
        appendedNodes.push(node);
        return node;
      },
    },
    documentElement: {
      appendChild: (node) => {
        appendedNodes.push(node);
        return node;
      },
    },
    getElementById: () => null,
    createElement: createFakeElement,
  };

  const windowObj = {
    location: { origin, hash },
    addEventListener: (type, fn) => {
      if (type === 'message') messageListeners.add(fn);
    },
    removeEventListener: (type, fn) => {
      if (type === 'message') messageListeners.delete(fn);
    },
    postMessage: (data, targetOrigin) => {
      postedWindowMessages.push({ data, targetOrigin, at: now });
    },
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
  };

  const chrome = {
    runtime: {
      lastError: options.lastError || null,
      sendMessage: (msg, cb) => {
        sentRuntimeMessages.push(msg);
        if (msg.type === 'photodew:consume-handoff') {
          cb?.(
            options.consumeResponse !== undefined
              ? options.consumeResponse
              : {
                  ok: true,
                  payload: {
                    bytesBase64: Buffer.from('hello-png').toString('base64'),
                    filename: 'sample.png',
                    mimeType: 'image/png',
                  },
                },
          );
          return;
        }
        if (msg.type === 'photodew:ack-handoff') {
          cb?.({ ok: true });
        }
      },
    },
    i18n: {
      getUILanguage: () => options.uiLanguage || 'en',
      getMessage: (key) => options.i18n?.[key] || `i18n:${key}`,
    },
  };

  const sandbox = {
    window: windowObj,
    document,
    chrome,
    atob,
    Uint8Array,
    decodeURIComponent,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    Date: { now: () => now },
    console,
  };

  vm.createContext(sandbox);
  vm.runInContext(CONTENT_SRC, sandbox, { filename: 'content-handoff.js' });

  function dispatchPageMessage(data, { eventOrigin = origin, eventSource = windowObj } = {}) {
    for (const fn of [...messageListeners]) {
      fn({ data, origin: eventOrigin, source: eventSource });
    }
  }

  return {
    windowObj,
    sentRuntimeMessages,
    postedWindowMessages,
    messageListeners,
    appendedNodes,
    advanceTime,
    dispatchPageMessage,
    getNow: () => now,
  };
}

test('malformed URI encoding in hash does not throw uncaught URIError', () => {
  assert.doesNotThrow(() => {
    const h = createContentHarness({ hash: '#ext-handoff=%E0%A4%A' });
    assert.equal(h.sentRuntimeMessages.length, 0);
  });
});

test('retries past 5s (up to 15s) and sends photodew:ack-handoff ONLY after valid photodew:open-image-ack', () => {
  const h = createContentHarness({ hash: '#ext-handoff=slow-load-1' });

  // Advance 8 seconds (well past old 5s limit)
  h.advanceTime(8000);
  assert.ok(h.postedWindowMessages.length > 25, 'must still be retrying past 5s');
  assert.equal(
    h.sentRuntimeMessages.some((m) => m.type === 'photodew:ack-handoff'),
    false,
    'must NOT send ack-handoff before web page acknowledges',
  );

  // Spoofed origin or mismatched handoffId must be ignored
  h.dispatchPageMessage({ type: 'photodew:open-image-ack', handoffId: 'slow-load-1' }, { eventOrigin: 'https://evil.example' });
  h.dispatchPageMessage({ type: 'photodew:open-image-ack', handoffId: 'wrong-id' });
  assert.equal(h.sentRuntimeMessages.some((m) => m.type === 'photodew:ack-handoff'), false);
  assert.equal(h.messageListeners.size, 1);

  // Valid ACK arrives at t=8000ms
  h.dispatchPageMessage({ type: 'photodew:open-image-ack', handoffId: 'slow-load-1' });
  const ackMsg = h.sentRuntimeMessages.find((m) => m.type === 'photodew:ack-handoff');
  assert.deepEqual(JSON.parse(JSON.stringify(ackMsg)), { type: 'photodew:ack-handoff', handoffId: 'slow-load-1' });
  assert.equal(h.messageListeners.size, 0, 'message listener must be removed after ACK');

  const countAtAck = h.postedWindowMessages.length;
  h.advanceTime(10000);
  assert.equal(h.postedWindowMessages.length, countAtAck, 'must stop retrying after ACK');
});

test('on 15s timeout, removes message listener (no leak), does not ACK, and displays localized error notice', () => {
  const h = createContentHarness({
    hash: '#ext-handoff=timeout-id',
    i18n: { handoffErrorTimeout: 'Localized timeout message' },
  });

  // Still active at 14.5s
  h.advanceTime(14500);
  assert.equal(h.messageListeners.size, 1);
  assert.equal(h.appendedNodes.length, 0);

  // Crosses 15s window
  h.advanceTime(1000);
  assert.equal(h.messageListeners.size, 0, 'must remove message listener on timeout to prevent leak');
  assert.equal(
    h.sentRuntimeMessages.some((m) => m.type === 'photodew:ack-handoff'),
    false,
    'must not ACK on timeout',
  );
  assert.ok(h.appendedNodes.length >= 1, 'must render a localized error notice on timeout');
  const noticeText = JSON.stringify(h.appendedNodes[0]);
  assert.ok(noticeText.includes('Localized timeout message'), `Expected timeout message in notice, got: ${noticeText}`);

  // No further postMessages after timeout
  const countAtTimeout = h.postedWindowMessages.length;
  h.advanceTime(5000);
  assert.equal(h.postedWindowMessages.length, countAtTimeout);
});

test('forwards resized, originalWidth, originalHeight metadata only when payload.resized === true', () => {
  const hResized = createContentHarness({
    hash: '#ext-handoff=resized-1',
    consumeResponse: {
      ok: true,
      payload: {
        bytesBase64: Buffer.from('webp-bytes').toString('base64'),
        filename: 'photo.webp',
        mimeType: 'image/webp',
        resized: true,
        originalWidth: 4000,
        originalHeight: 3000,
      },
    },
  });
  assert.equal(hResized.postedWindowMessages.length, 1);
  assert.equal(hResized.postedWindowMessages[0].data.resized, true);
  assert.equal(hResized.postedWindowMessages[0].data.originalWidth, 4000);
  assert.equal(hResized.postedWindowMessages[0].data.originalHeight, 3000);

  const hPlain = createContentHarness({ hash: '#ext-handoff=plain-1' });
  assert.equal(hPlain.postedWindowMessages.length, 1);
  assert.equal(hPlain.postedWindowMessages[0].data.resized, undefined);
  assert.equal(hPlain.postedWindowMessages[0].data.originalWidth, undefined);
  assert.equal(hPlain.postedWindowMessages[0].data.originalHeight, undefined);
});

test('showNotice applies RTL direction, left/logical side margin, and comfortable line-height for he/ar/fa', () => {
  const h = createContentHarness({
    hash: '#ext-handoff=expired-rtl',
    uiLanguage: 'he',
    consumeResponse: { ok: false, payload: null, errorCode: 'HANDOFF_EXPIRED' },
    i18n: { handoffErrorExpired: 'העברת התמונה פגה' },
  });
  assert.equal(h.appendedNodes.length, 1);
  assert.equal(h.appendedNodes[0].dir, 'rtl');
  assert.equal(h.appendedNodes[0].lang, 'he');
  assert.equal(h.appendedNodes[0].style.left, '16px');
  assert.equal(h.appendedNodes[0].style.marginInlineEnd, '16px');
  assert.equal(h.appendedNodes[0].style.lineHeight, '1.65');
});
