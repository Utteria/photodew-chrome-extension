#!/usr/bin/env node
// Real Chromium MV3 end-to-end tests for PhotoDew Chrome Extension.
// Exercises unmodified manifest.json (zero host_permissions, production ALLOWED_ORIGINS),
// background.js, and content-handoff.js across 3 real-world scenarios:
//   1. Standard webpage image 0-upload capture + ACK-gated session deletion
//   2. >8 MiB high-entropy random-pixel 4K PNG -> SW OffscreenCanvas WebP ladder under 8 MiB quota + resized metadata
//   3. 4-6s delayed receiver listener mount -> 15s retry window delivery + ACK-gated session deletion
//
// Note on context menu invocation:
// Playwright cannot click native OS Chrome context menu items directly. Instead, this suite
// grants real `activeTab` permission on the active source tab via Chrome DevTools Protocol
// `Extensions.triggerAction` and then dispatches `chrome.contextMenus.onClicked` in the SW
// with `{ menuItemId: 'photodew-edit-image', srcUrl, frameId: 0 }` and the active tab, so the
// real background.js -> chrome.scripting.executeScript -> OffscreenCanvas -> storage.session
// -> tabs.create -> content-handoff.js -> postMessage -> ack pipeline runs 100% unmodified.

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_HANDOFF_ENCODED_BYTES = 8 * 1024 * 1024;
const ONE_MIB = 1024 * 1024;

// --- Minimal zero-dependency valid PNG encoder (RGB, 8-bit) ---

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbPng(width, height, fillScanline) {
  const stride = 1 + width * 3;
  const raw = Buffer.allocUnsafe(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * stride;
    raw[rowOffset] = 0; // PNG filter type 0 (None)
    fillScanline(raw, rowOffset + 1, y, width);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: Truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idat = zlib.deflateSync(raw, { level: 1 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createSmallTestPng(width, height, seed) {
  let state = seed >>> 0;
  return encodeRgbPng(width, height, (buf, offset, y, w) => {
    for (let x = 0; x < w; x += 1) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      const p = offset + x * 3;
      buf[p] = (x + (state & 0x3f)) & 0xff;
      buf[p + 1] = (y + ((state >>> 8) & 0x3f)) & 0xff;
      buf[p + 2] = ((x ^ y) + ((state >>> 16) & 0x3f)) & 0xff;
    }
  });
}

// Genuine high-entropy random-pixel 4K PNG (3840x2160) whose zlib-compressed PNG size is >8 MiB.
// Uses photographic-style high-entropy random noise with slight spatial correlation (2x2 random
// micro-blocks + per-pixel noise) so zlib PNG stays well above 12 MiB while WebP VP8 can still
// compress it at full 3840x2160 resolution under the 8 MiB chrome.storage.session cap.
function createHighEntropy4kPng() {
  const width = 3840;
  const height = 2160;
  let state = 0x9e3779b9;
  const nextU32 = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };

  // Pre-compute random 2x2 tile colors per pair of rows so every pixel has high entropy
  // (defeats PNG DEFLATE) while preserving 4K spatial structure compressible by WebP.
  const blockCols = width / 2;
  const blockRow = new Uint8Array(blockCols * 3);

  return encodeRgbPng(width, height, (buf, offset, y, w) => {
    if ((y & 1) === 0) {
      for (let bx = 0; bx < blockCols; bx += 1) {
        const r = nextU32();
        const bi = bx * 3;
        blockRow[bi] = r & 0xff;
        blockRow[bi + 1] = (r >>> 8) & 0xff;
        blockRow[bi + 2] = (r >>> 16) & 0xff;
      }
    }
    for (let x = 0; x < w; x += 1) {
      const bi = (x >>> 1) * 3;
      const jitter = nextU32();
      const p = offset + x * 3;
      buf[p] = (blockRow[bi] + (jitter & 0x1f)) & 0xff;
      buf[p + 1] = (blockRow[bi + 1] + ((jitter >>> 5) & 0x1f)) & 0xff;
      buf[p + 2] = (blockRow[bi + 2] + ((jitter >>> 10) & 0x1f)) & 0xff;
    }
  });
}

function sha256Hex(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function receiverHtml({ mountDelayMs = 0 } = {}) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>PhotoDew Receiver Harness</title></head>
<body>
  <h1>PhotoDew Local E2E Receiver</h1>
  <script>
    window.__bootMs = performance.now();
    window.__mountDelayMs = ${Number(mountDelayMs)};
    window.__listenerMountedAtMs = null;
    window.__received = [];
    window.__pendingHandoffId = null;

    window.__sendAck = (handoffId) => {
      const id = handoffId || window.__pendingHandoffId;
      if (!id) throw new Error('No handoffId to ACK');
      window.postMessage(
        { type: 'photodew:open-image-ack', handoffId: id },
        window.location.origin
      );
      return id;
    };

    function mountListener() {
      window.__listenerMountedAtMs = performance.now() - window.__bootMs;
      window.addEventListener('message', async (event) => {
        if (event.source !== window || event.origin !== window.location.origin) return;
        const data = event.data;
        if (!data || data.type !== 'photodew:open-image') return;
        if (window.__received.some((item) => item.handoffId === data.handoffId)) return;

        const receivedAtMs = performance.now() - window.__bootMs;
        window.__pendingHandoffId = data.handoffId;

        const bytes = data.bytes instanceof Uint8Array ? data.bytes : new Uint8Array(data.bytes || []);
        const blob = new Blob([bytes], { type: data.mimeType || 'image/png' });
        const bitmap = await createImageBitmap(blob);
        const width = bitmap.width;
        const height = bitmap.height;
        bitmap.close();

        const digestBuf = await crypto.subtle.digest('SHA-256', bytes);
        const sha256 = Array.from(new Uint8Array(digestBuf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');

        window.__received.push({
          handoffId: data.handoffId,
          version: data.version,
          filename: data.filename,
          mimeType: data.mimeType,
          resized: data.resized,
          originalWidth: data.originalWidth,
          originalHeight: data.originalHeight,
          byteLength: bytes.byteLength,
          width,
          height,
          sha256,
          origin: event.origin,
          receivedAtMs,
          listenerMountedAtMs: window.__listenerMountedAtMs,
        });
      });
    }

    if (window.__mountDelayMs > 0) {
      window.setTimeout(mountListener, window.__mountDelayMs);
    } else {
      mountListener();
    }
  </script>
</body>
</html>`;
}

async function startServer(handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { server, port, origin: `http://127.0.0.1:${port}` };
}

async function waitForCondition(fn, { timeoutMs = 15000, intervalMs = 50, label = 'condition' } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${label}`);
}

async function triggerRealEditImageHandoff({ context, bcdp, sw, extId, sourcePage, srcUrl }) {
  const pageUrl = sourcePage.url();
  await sourcePage.bringToFront();

  // Grant genuine Chrome activeTab permission on this tab via Chrome's CDP Extensions.triggerAction
  // (using the unmodified manifest.json with zero host_permissions).
  const { targetInfos } = await bcdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  const tabTarget = targetInfos.find((t) => t.url === pageUrl);
  assert.ok(tabTarget, `Could not locate Chrome tab target for ${pageUrl}`);
  await bcdp.send('Extensions.triggerAction', { id: extId, targetId: tabTarget.targetId });

  const newPagePromise = context.waitForEvent('page', { timeout: 30000 });

  const dispatched = await sw.evaluate(async (targetSrcUrl) => {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab) throw new Error('No active tab found in SW');
    chrome.contextMenus.onClicked.dispatch(
      {
        menuItemId: 'photodew-edit-image',
        srcUrl: targetSrcUrl,
        frameId: 0,
        pageUrl: tab.url,
      },
      tab,
    );
    return { tabId: tab.id, tabUrl: tab.url };
  }, srcUrl);

  const receiverPage = await newPagePromise;
  await receiverPage.waitForLoadState('domcontentloaded');
  return { receiverPage, dispatched };
}

async function main() {
  console.log('Generating test images (including genuine high-entropy 4K PNG > 8 MiB)...');
  const smallPng = createSmallTestPng(320, 240, 0x12345678);
  const smallPngSha = sha256Hex(smallPng);
  const delayedPng = createSmallTestPng(256, 192, 0x87654321);
  const delayedPngSha = sha256Hex(delayedPng);
  const highEntropy4kPng = createHighEntropy4kPng();

  assert.ok(
    highEntropy4kPng.byteLength > 8 * ONE_MIB,
    `High-entropy 4K PNG must exceed 8 MiB, got ${highEntropy4kPng.byteLength} bytes`,
  );
  console.log(
    `Generated fixtures: small=${smallPng.byteLength} B, delayed=${delayedPng.byteLength} B, ` +
      `highEntropy4K=${highEntropy4kPng.byteLength} B (${(highEntropy4kPng.byteLength / ONE_MIB).toFixed(2)} MiB)`,
  );

  // Track requests to Source Server (no Access-Control header) and Receiver Server
  const sourceRequests = [];
  const receiverRequests = [];
  const interceptedProdRequests = [];
  let currentReceiverMountDelayMs = 0;

  const sourceServer = await startServer((req, res) => {
    sourceRequests.push({
      method: req.method,
      url: req.url,
      origin: req.headers.origin || null,
      secFetchSite: req.headers['sec-fetch-site'] || null,
      cookie: req.headers.cookie || null,
    });

    // Intentionally omit Access-Control-Allow-Origin on ALL responses!
    if (req.url === '/source-sample.html') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Set-Cookie': 'pd_session_token=ok; Path=/',
      });
      res.end('<!doctype html><html><body><img id="img" src="/sample-photo.png" alt="sample"></body></html>');
      return;
    }
    if (req.url === '/sample-photo.png') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      res.end(smallPng);
      return;
    }
    if (req.url === '/source-4k.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><body><img id="img4k" src="/noise-4k.png" alt="4k"></body></html>');
      return;
    }
    if (req.url === '/noise-4k.png') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      res.end(highEntropy4kPng);
      return;
    }
    if (req.url === '/source-delayed.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><body><img id="imgDelayed" src="/delayed-photo.png" alt="delayed"></body></html>');
      return;
    }
    if (req.url === '/delayed-photo.png') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      res.end(delayedPng);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  const receiverServer = await startServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const bodyBytes = Buffer.concat(chunks).byteLength;
      receiverRequests.push({
        method: req.method,
        url: req.url,
        bodyBytes,
      });

      if (req.url === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(receiverHtml({ mountDelayMs: currentReceiverMountDelayMs }));
    });
  });

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'photodew-mv3-e2e-'));
  let context = null;

  try {
    const headless = process.env.E2E_HEADED === '1' ? false : true;
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless,
      args: [
        `--disable-extensions-except=${ROOT}`,
        `--load-extension=${ROOT}`,
        '--enable-unsafe-extension-debugging',
        '--host-resolver-rules=MAP photodew.com 127.0.0.1, MAP www.photodew.com 127.0.0.1, MAP beta.photodew.com 127.0.0.1',
      ],
    });

    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
    }
    const extId = new URL(sw.url()).hostname;
    console.log(`Loaded MV3 extension service worker: ${sw.url()}`);

    // Browser-level CDP Fetch interception guarantees even the initial document request of
    // chrome.tabs.create('https://photodew.com/?source=extension#ext-handoff=...') is routed
    // to our local receiver server offline while exercising the unmodified production manifest.json.
    const bcdp = await context.browser().newBrowserCDPSession();
    await bcdp.send('Fetch.enable', {
      patterns: [
        { urlPattern: 'https://photodew.com/*' },
        { urlPattern: 'https://www.photodew.com/*' },
        { urlPattern: 'https://beta.photodew.com/*' },
      ],
    });

    bcdp.on('Fetch.requestPaused', async (ev) => {
      try {
        const reqUrl = new URL(ev.request.url);
        const postDataBytes = ev.request.postData ? Buffer.byteLength(ev.request.postData, 'utf8') : 0;
        interceptedProdRequests.push({
          method: ev.request.method,
          url: ev.request.url,
          pathname: reqUrl.pathname,
          search: reqUrl.search,
          postDataBytes,
        });

        const upstreamUrl = `${receiverServer.origin}${reqUrl.pathname}${reqUrl.search}`;
        const upstreamRes = await fetch(upstreamUrl, {
          method: ev.request.method,
          body: ev.request.postData || undefined,
        });
        const buf = Buffer.from(await upstreamRes.arrayBuffer());
        const contentType = upstreamRes.headers.get('content-type') || 'text/html; charset=utf-8';
        await bcdp.send('Fetch.fulfillRequest', {
          requestId: ev.requestId,
          responseCode: upstreamRes.status,
          responseHeaders: [{ name: 'Content-Type', value: contentType }],
          body: buf.toString('base64'),
        });
      } catch (err) {
        try {
          await bcdp.send('Fetch.failRequest', { requestId: ev.requestId, errorReason: 'Failed' });
        } catch {
          // Ignore if session closed during teardown.
        }
        console.error('Fetch.requestPaused proxy error:', err);
      }
    });

    // =========================================================================
    // Scenario 1: Standard webpage image 0-upload capture + ACK deletion
    // =========================================================================
    console.log('\n--- Scenario 1: Webpage image 0-upload capture + ACK-gated session deletion ---');
    currentReceiverMountDelayMs = 0;
    sourceRequests.length = 0;
    receiverRequests.length = 0;
    interceptedProdRequests.length = 0;

    const s1Page = await context.newPage();
    await s1Page.goto(`${sourceServer.origin}/source-sample.html`, { waitUntil: 'networkidle' });
    await s1Page.waitForFunction(() => {
      const img = document.getElementById('img');
      return Boolean(img && img.complete && img.naturalWidth === 320 && img.naturalHeight === 240);
    });

    const s1SrcUrl = `${sourceServer.origin}/sample-photo.png`;
    const { receiverPage: s1Receiver } = await triggerRealEditImageHandoff({
      context,
      bcdp,
      sw,
      extId,
      sourcePage: s1Page,
      srcUrl: s1SrcUrl,
    });

    const s1Url = new URL(s1Receiver.url());
    assert.equal(s1Url.origin, 'https://photodew.com');
    assert.equal(s1Url.searchParams.get('source'), 'extension');
    assert.equal(s1Url.searchParams.has('openUrl'), false, 'Must NEVER pass openUrl query parameter');
    const s1HashMatch = s1Url.hash.match(/ext-handoff=([^&]+)/);
    assert.ok(s1HashMatch, `Expected #ext-handoff=<id> in ${s1Receiver.url()}`);
    const s1HandoffId = decodeURIComponent(s1HashMatch[1]);

    // Wait for content-handoff.js to post photodew:open-image
    await s1Receiver.waitForFunction(() => window.__received.length === 1, null, { timeout: 10000 });
    const [s1Msg] = await s1Receiver.evaluate(() => window.__received);

    assert.equal(s1Msg.handoffId, s1HandoffId);
    assert.equal(s1Msg.origin, 'https://photodew.com');
    assert.equal(s1Msg.mimeType, 'image/png');
    assert.equal(s1Msg.width, 320);
    assert.equal(s1Msg.height, 240);
    assert.equal(s1Msg.byteLength, smallPng.byteLength);
    assert.equal(s1Msg.sha256, smallPngSha, 'Delivered bytes must match source PNG byte-for-byte');
    assert.equal(s1Msg.resized, undefined, 'Unmodified small image must not set resized metadata');
    assert.equal(s1Msg.originalWidth, undefined);
    assert.equal(s1Msg.originalHeight, undefined);

    // Verify 0 upload/proxy requests to photodew.com or receiver server
    for (const r of interceptedProdRequests) {
      assert.equal(r.pathname.includes('/api/fetch-image'), false, `Unexpected proxy request: ${r.url}`);
      assert.equal(r.method, 'GET', `Unexpected non-GET request to photodew.com: ${r.method} ${r.url}`);
      assert.equal(r.postDataBytes, 0, `Unexpected upload bytes to photodew.com: ${r.postDataBytes}`);
    }
    for (const r of receiverRequests) {
      assert.equal(r.url.includes('/api/fetch-image'), false, `Unexpected proxy request to receiver: ${r.url}`);
      assert.equal(r.bodyBytes, 0, `Unexpected upload body bytes to receiver: ${r.bodyBytes}`);
    }

    // Verify source image was captured in page context (same-origin + page credentials, zero SW external fetch)
    const imgFetches = sourceRequests.filter((r) => r.url === '/sample-photo.png');
    assert.ok(imgFetches.length >= 2, 'Expected initial <img> load + page-context fetch');
    assert.ok(
      imgFetches.every((r) => r.secFetchSite === 'same-origin' && !String(r.origin || '').startsWith('chrome-extension://')),
      `Expected only same-origin page-context fetches, saw: ${JSON.stringify(imgFetches)}`,
    );
    assert.ok(
      imgFetches.some((r) => String(r.cookie || '').includes('pd_session_token=ok')),
      'Expected page-context capture to include page credentials/cookies',
    );

    // Assert chrome.storage.session STILL holds the entry BEFORE receiver posts photodew:open-image-ack
    const s1BeforeAck = await sw.evaluate(async (id) => {
      const key = `handoff:${id}`;
      const items = await chrome.storage.session.get(key);
      return Boolean(items[key]);
    }, s1HandoffId);
    assert.equal(s1BeforeAck, true, 'Session handoff entry MUST remain stored until receiver sends ACK');

    // Now post ACK and assert deletion
    await s1Receiver.evaluate((id) => window.__sendAck(id), s1HandoffId);
    const s1DeletedAfterAck = await waitForCondition(
      () =>
        sw.evaluate(async (id) => {
          const key = `handoff:${id}`;
          const items = await chrome.storage.session.get(key);
          return !(key in items);
        }, s1HandoffId),
      { timeoutMs: 5000, label: 'Scenario 1 session deletion after ACK' },
    );
    assert.equal(s1DeletedAfterAck, true);

    console.log(
      `PASS Scenario 1: handoffId=${s1HandoffId}, bytes=${s1Msg.byteLength}, sha256=${s1Msg.sha256.slice(0, 12)}..., ` +
        `uploadRequests=0, heldBeforeAck=true, deletedAfterAck=true`,
    );
    await s1Receiver.close();
    await s1Page.close();

    // =========================================================================
    // Scenario 2: >8 MiB high-entropy random-pixel 4K PNG -> SW OffscreenCanvas WebP ladder
    // =========================================================================
    console.log('\n--- Scenario 2: >8 MiB high-entropy 4K PNG OffscreenCanvas WebP compression ---');
    currentReceiverMountDelayMs = 0;
    receiverRequests.length = 0;
    interceptedProdRequests.length = 0;

    const s2Page = await context.newPage();
    await s2Page.goto(`${sourceServer.origin}/source-4k.html`, { waitUntil: 'networkidle' });
    await s2Page.waitForFunction(() => {
      const img = document.getElementById('img4k');
      return Boolean(img && img.complete && img.naturalWidth === 3840 && img.naturalHeight === 2160);
    }, null, { timeout: 20000 });

    const s2SrcUrl = `${sourceServer.origin}/noise-4k.png`;
    const { receiverPage: s2Receiver } = await triggerRealEditImageHandoff({
      context,
      bcdp,
      sw,
      extId,
      sourcePage: s2Page,
      srcUrl: s2SrcUrl,
    });

    const s2Url = new URL(s2Receiver.url());
    const s2HashMatch = s2Url.hash.match(/ext-handoff=([^&]+)/);
    assert.ok(s2HashMatch, `Expected #ext-handoff=<id> in ${s2Receiver.url()}`);
    const s2HandoffId = decodeURIComponent(s2HashMatch[1]);

    await s2Receiver.waitForFunction(() => window.__received.length === 1, null, { timeout: 15000 });
    const [s2Msg] = await s2Receiver.evaluate(() => window.__received);

    // Inspect exact stored session entry size BEFORE ACK
    const s2StoredInfo = await sw.evaluate(async (id) => {
      const key = `handoff:${id}`;
      const items = await chrome.storage.session.get(key);
      const entry = items[key];
      if (!entry) return null;
      const encodedJsonBytes = new TextEncoder().encode(JSON.stringify(entry)).byteLength + key.length;
      return {
        mimeType: entry.mimeType,
        filename: entry.filename,
        resized: entry.resized,
        originalWidth: entry.originalWidth,
        originalHeight: entry.originalHeight,
        base64Length: entry.bytesBase64.length,
        encodedJsonBytes,
      };
    }, s2HandoffId);

    assert.ok(s2StoredInfo, 'Scenario 2 session entry must still exist prior to ACK');
    assert.equal(s2StoredInfo.mimeType, 'image/webp', 'Oversized >8 MiB PNG must be compressed to image/webp');
    assert.equal(s2StoredInfo.resized, true, 'Oversized compressed image must store resized: true');
    assert.equal(s2StoredInfo.originalWidth, 3840);
    assert.equal(s2StoredInfo.originalHeight, 2160);
    assert.ok(
      s2StoredInfo.encodedJsonBytes <= MAX_HANDOFF_ENCODED_BYTES,
      `Session entry (${s2StoredInfo.encodedJsonBytes} B) must fit under 8 MiB (${MAX_HANDOFF_ENCODED_BYTES} B) cap`,
    );
    assert.equal(s2Msg.handoffId, s2HandoffId);
    assert.equal(s2Msg.mimeType, 'image/webp');
    assert.equal(s2Msg.filename, 'noise-4k.webp');
    assert.equal(s2Msg.resized, true, 'Receiver postMessage must receive resized: true on compressed 4K image');
    assert.equal(s2Msg.originalWidth, 3840);
    assert.equal(s2Msg.originalHeight, 2160);
    assert.equal(s2Msg.width, 3840, `Expected 4K width 3840, got ${s2Msg.width}`);
    assert.equal(s2Msg.height, 2160, `Expected 4K height 2160, got ${s2Msg.height}`);
    assert.ok(s2Msg.byteLength > 0 && s2Msg.byteLength < 6 * ONE_MIB, `Unexpected compressed WebP size: ${s2Msg.byteLength}`);

    // Confirm zero uploads on Scenario 2 as well
    for (const r of interceptedProdRequests) {
      assert.equal(r.pathname.includes('/api/fetch-image'), false);
      assert.equal(r.postDataBytes, 0);
    }

    await s2Receiver.evaluate((id) => window.__sendAck(id), s2HandoffId);
    await waitForCondition(
      () =>
        sw.evaluate(async (id) => {
          const key = `handoff:${id}`;
          const items = await chrome.storage.session.get(key);
          return !(key in items);
        }, s2HandoffId),
      { timeoutMs: 5000, label: 'Scenario 2 session deletion after ACK' },
    );

    console.log(
      `PASS Scenario 2: rawPngBytes=${highEntropy4kPng.byteLength} (${(highEntropy4kPng.byteLength / ONE_MIB).toFixed(2)} MiB) -> ` +
        `compressedWebpBytes=${s2Msg.byteLength} (${(s2Msg.byteLength / ONE_MIB).toFixed(2)} MiB), ` +
        `sessionEntryBytes=${s2StoredInfo.encodedJsonBytes} (${(s2StoredInfo.encodedJsonBytes / ONE_MIB).toFixed(2)} MiB <= 8 MiB), ` +
        `decoded=${s2Msg.width}x${s2Msg.height}`,
    );
    await s2Receiver.close();
    await s2Page.close();

    // =========================================================================
    // Scenario 3: 4-6s delayed receiver listener mount + 15s retry window
    // =========================================================================
    console.log('\n--- Scenario 3: 5s delayed receiver mount + 15s retry window + ACK deletion ---');
    currentReceiverMountDelayMs = 5000;
    receiverRequests.length = 0;
    interceptedProdRequests.length = 0;

    const s3Page = await context.newPage();
    await s3Page.goto(`${sourceServer.origin}/source-delayed.html`, { waitUntil: 'networkidle' });
    await s3Page.waitForFunction(() => {
      const img = document.getElementById('imgDelayed');
      return Boolean(img && img.complete && img.naturalWidth === 256 && img.naturalHeight === 192);
    });

    const s3SrcUrl = `${sourceServer.origin}/delayed-photo.png`;
    const { receiverPage: s3Receiver } = await triggerRealEditImageHandoff({
      context,
      bcdp,
      sw,
      extId,
      sourcePage: s3Page,
      srcUrl: s3SrcUrl,
    });

    const s3Url = new URL(s3Receiver.url());
    const s3HashMatch = s3Url.hash.match(/ext-handoff=([^&]+)/);
    assert.ok(s3HashMatch, `Expected #ext-handoff=<id> in ${s3Receiver.url()}`);
    const s3HandoffId = decodeURIComponent(s3HashMatch[1]);

    // Wait 2.5s while receiver listener is STILL NOT MOUNTED and verify:
    //  - receiver has not received anything yet
    //  - chrome.storage.session entry has NOT been prematurely deleted despite multiple retry attempts
    await new Promise((r) => setTimeout(r, 2500));
    const midState = await s3Receiver.evaluate(() => ({
      listenerMountedAtMs: window.__listenerMountedAtMs,
      receivedCount: window.__received.length,
    }));
    assert.equal(midState.listenerMountedAtMs, null, 'Listener must still be unmounted at 2.5s');
    assert.equal(midState.receivedCount, 0, 'Receiver must not have received message before mounting');

    const s3HeldMidDelay = await sw.evaluate(async (id) => {
      const key = `handoff:${id}`;
      const items = await chrome.storage.session.get(key);
      return Boolean(items[key]);
    }, s3HandoffId);
    assert.equal(
      s3HeldMidDelay,
      true,
      'Session entry must NOT be prematurely deleted while receiver listener is delayed',
    );

    // Wait for delayed mount (~5s) and retry delivery within the 15s retry window
    await s3Receiver.waitForFunction(() => window.__received.length === 1, null, { timeout: 12000 });
    const [s3Msg] = await s3Receiver.evaluate(() => window.__received);

    assert.equal(s3Msg.handoffId, s3HandoffId);
    assert.equal(s3Msg.byteLength, delayedPng.byteLength);
    assert.equal(s3Msg.sha256, delayedPngSha);
    assert.equal(s3Msg.width, 256);
    assert.equal(s3Msg.height, 192);
    assert.ok(
      s3Msg.receivedAtMs >= 4500 && s3Msg.receivedAtMs < 15000,
      `Expected delayed delivery between 4500ms and 15000ms, got ${s3Msg.receivedAtMs.toFixed(1)}ms`,
    );

    // Verify session entry is STILL held right after delivery before ACK
    const s3HeldBeforeAck = await sw.evaluate(async (id) => {
      const key = `handoff:${id}`;
      const items = await chrome.storage.session.get(key);
      return Boolean(items[key]);
    }, s3HandoffId);
    assert.equal(s3HeldBeforeAck, true, 'Session entry must remain held until explicit ACK');

    // Post ACK and confirm deletion
    await s3Receiver.evaluate((id) => window.__sendAck(id), s3HandoffId);
    const s3DeletedAfterAck = await waitForCondition(
      () =>
        sw.evaluate(async (id) => {
          const key = `handoff:${id}`;
          const items = await chrome.storage.session.get(key);
          return !(key in items);
        }, s3HandoffId),
      { timeoutMs: 5000, label: 'Scenario 3 session deletion after ACK' },
    );
    assert.equal(s3DeletedAfterAck, true);

    console.log(
      `PASS Scenario 3: handoffId=${s3HandoffId}, listenerMountedAtMs=${s3Msg.listenerMountedAtMs.toFixed(1)}ms, ` +
        `deliveredAtMs=${s3Msg.receivedAtMs.toFixed(1)}ms, heldMidDelay=true, heldBeforeAck=true, deletedAfterAck=true`,
    );
    await s3Receiver.close();
    await s3Page.close();

    console.log('\nALL 3 REAL CHROMIUM MV3 E2E SCENARIOS PASSED.');
  } finally {
    if (context) {
      await context.close();
    }
    sourceServer.server.close();
    receiverServer.server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('MV3 E2E FAILED:', err);
  process.exit(1);
});
