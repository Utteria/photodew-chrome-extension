// SPDX-License-Identifier: MIT
// PhotoDew Chrome Extension (Manifest V3) — Zero-upload local image handoff.

const MENU_EDIT_IMAGE = 'photodew-edit-image';
const MENU_CAPTURE_TAB = 'photodew-capture-tab';
const DEFAULT_TARGET_ORIGIN = 'https://photodew.com';
const ALLOWED_ORIGINS = new Set([
  'https://photodew.com',
  'https://beta.photodew.com',
]);
const ALLOWED_CONTENT_ORIGINS = new Set([
  'https://photodew.com',
  'https://www.photodew.com',
  'https://beta.photodew.com',
]);
const HANDOFF_TTL_MS = 2 * 60 * 1000;
const MAX_HANDOFF_ENCODED_BYTES = 8 * 1024 * 1024;
const METADATA_RESERVE_BYTES = 2048;
const MAX_BASE64_BYTES = MAX_HANDOFF_ENCODED_BYTES - METADATA_RESERVE_BYTES;
const MAX_RAW_FETCH_BYTES = 50 * 1024 * 1024;

const ERROR_CODE_TO_I18N_KEY = {
  IMAGE_TAINTED: 'errorImageTainted',
  IMAGE_UNAVAILABLE: 'errorImageTainted',
  IMAGE_TOO_LARGE: 'errorImageTooLarge',
  STORAGE_QUOTA_EXCEEDED: 'errorImageTooLarge',
  CAPTURE_RESTRICTED: 'errorCaptureRestricted',
  NO_ACTIVE_TAB: 'errorCaptureRestricted',
  STORAGE_ERROR: 'errorCaptureFailed',
};

const ERROR_FALLBACK_TEXT = {
  errorImageTainted:
    'This website restricts reading this image directly. Save the image to your computer first, then drag it into PhotoDew.',
  errorImageTooLarge:
    'This image is too large to send directly from the webpage. Save the image to your computer first, then drag it into PhotoDew.',
  errorCaptureRestricted:
    'The browser does not allow capturing system or store pages. Please try again on a regular webpage.',
  errorCaptureFailed: 'Could not capture the image locally. Please try again.',
};

const RTL_LANGS = new Set(['ar', 'he', 'fa']);

function getUiLanguageTag() {
  return String(chrome.i18n?.getUILanguage?.() || 'en').replace(/_/g, '-');
}

function isRtlLanguage(langTag) {
  return RTL_LANGS.has(String(langTag || '').split(/[-_]/)[0].toLowerCase());
}

async function getTargetOrigin() {
  const { targetOrigin } = await chrome.storage.sync.get({
    targetOrigin: DEFAULT_TARGET_ORIGIN,
  });
  const normalized = String(targetOrigin || DEFAULT_TARGET_ORIGIN).replace(/\/+$/, '');
  return ALLOWED_ORIGINS.has(normalized) ? normalized : DEFAULT_TARGET_ORIGIN;
}

function getLocalizedError(errorCode) {
  const key = ERROR_CODE_TO_I18N_KEY[errorCode] || 'errorCaptureFailed';
  return chrome.i18n?.getMessage?.(key) || ERROR_FALLBACK_TEXT[key] || ERROR_FALLBACK_TEXT.errorCaptureFailed;
}

function inferFilename(srcUrl, mimeType) {
  try {
    if (srcUrl && !srcUrl.startsWith('data:') && !srcUrl.startsWith('blob:')) {
      const url = new URL(srcUrl);
      const last = url.pathname.split('/').filter(Boolean).pop();
      if (last && last.length <= 120) {
        return decodeURIComponent(last);
      }
    }
  } catch {
    // Fall back to MIME-derived filename.
  }
  const ext = (mimeType || 'image/png').split('/')[1]?.split(';')[0] || 'png';
  return `web-image.${ext === 'jpeg' ? 'jpg' : ext}`;
}

function replaceExtension(filename, newExt) {
  const base = String(filename || 'web-image').replace(/\.[a-z0-9]{1,8}$/i, '');
  return `${base}.${newExt}`;
}

function arrayBufferToBase64(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodedBase64Length(byteLength) {
  return Math.ceil(byteLength / 3) * 4;
}

function estimateEntryBytes(key, value) {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).byteLength + String(key).length;
  } catch {
    return MAX_HANDOFF_ENCODED_BYTES + 1;
  }
}

// Executed inside the source page/frame via chrome.scripting.executeScript.
// Must remain strictly self-contained with no outer closure references.
async function captureImageInPageContext(srcUrl) {
  function bufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunk = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  for (const init of [
    { credentials: 'include', cache: 'force-cache' },
    { credentials: 'include' },
    { credentials: 'omit' },
  ]) {
    try {
      const res = await fetch(srcUrl, init);
      if (!res.ok) continue;
      const blob = await res.blob();
      if (blob.size === 0 || blob.size > 50 * 1024 * 1024) continue;
      return {
        ok: true,
        bytesBase64: bufferToBase64(await blob.arrayBuffer()),
        mimeType: blob.type || 'image/png',
      };
    } catch {
      // Try next strategy.
    }
  }

  // Fallback: draw the already-loaded <img> element onto an in-page canvas.
  let sawTaint = false;
  try {
    const imgs = Array.from(document.images || []);
    let targetImg = null;
    for (const img of imgs) {
      if (img.currentSrc === srcUrl || img.src === srcUrl) {
        targetImg = img;
        break;
      }
      const rawAttr = img.getAttribute('src');
      if (rawAttr) {
        try {
          if (new URL(rawAttr, document.baseURI).href === srcUrl) {
            targetImg = img;
            break;
          }
        } catch {
          // Ignore malformed src attribute.
        }
      }
    }

    if (targetImg && targetImg.complete && targetImg.naturalWidth > 0 && targetImg.naturalHeight > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = targetImg.naturalWidth;
      canvas.height = targetImg.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(targetImg, 0, 0);
        try {
          const dataUrl = canvas.toDataURL('image/png');
          const commaIdx = dataUrl.indexOf(',');
          if (commaIdx > 0) {
            return {
              ok: true,
              bytesBase64: dataUrl.slice(commaIdx + 1),
              mimeType: 'image/png',
            };
          }
        } catch {
          sawTaint = true;
        }
      }
    }
  } catch {
    sawTaint = true;
  }

  return {
    ok: false,
    errorCode: sawTaint ? 'IMAGE_TAINTED' : 'IMAGE_UNAVAILABLE',
  };
}

// Lightweight self-contained page toast for explicit local error feedback.
function showPageErrorToast(messageText, isRtl = false, langTag = 'en') {
  const id = 'photodew-ext-error-toast';
  const existing = document.getElementById(id);
  if (existing) existing.remove();

  const rtl = Boolean(isRtl);
  const el = document.createElement('div');
  el.id = id;
  el.dir = rtl ? 'rtl' : 'ltr';
  if (langTag) el.lang = langTag;
  el.setAttribute('role', 'alert');
  el.textContent = messageText;
  Object.assign(el.style, {
    position: 'fixed',
    top: '16px',
    ...(rtl
      ? { left: '16px', marginInlineEnd: '16px', textAlign: 'right' }
      : { right: '16px', marginInlineStart: '16px', textAlign: 'left' }),
    zIndex: '2147483647',
    maxWidth: '360px',
    padding: '12px 16px',
    borderRadius: '10px',
    background: '#1E2328',
    color: '#F8F7F4',
    border: '1px solid #D93025',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: '13px',
    lineHeight: rtl ? '1.65' : '1.45',
  });
  (document.body || document.documentElement)?.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 6000);
}

async function clearActionError(tabId) {
  if (tabId == null) return;
  try {
    await chrome.action.setBadgeText({ text: '', tabId });
    await chrome.action.setTitle({
      title: chrome.i18n?.getMessage?.('extName') || 'Edit with PhotoDew',
      tabId,
    });
  } catch {
    // Ignore if tab closed or action unavailable.
  }
}

async function reportLocalError(tabId, errorCode) {
  const message = getLocalizedError(errorCode);
  if (tabId != null) {
    try {
      await chrome.action.setBadgeBackgroundColor({ color: '#D93025', tabId });
      await chrome.action.setBadgeText({ text: '!', tabId });
      await chrome.action.setTitle({ title: message, tabId });
    } catch {
      // Ignore if tab closed.
    }

    if (chrome.scripting?.executeScript) {
      const langTag = getUiLanguageTag();
      const rtl = isRtlLanguage(langTag);
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          func: showPageErrorToast,
          args: [message, rtl, langTag],
        });
      } catch {
        // Restricted browser pages disallow scripting; badge/title still displays.
      }
    }
  }
  return { ok: false, errorCode };
}

async function fetchDataUrlLocally(dataUrl) {
  const res = await fetch(dataUrl);
  if (!res.ok) return null;
  const blob = await res.blob();
  if (blob.size === 0 || blob.size > MAX_RAW_FETCH_BYTES) return null;
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    mimeType: blob.type || 'image/png',
    filename: inferFilename(dataUrl, blob.type),
  };
}

async function fetchImageInWorkerLocally(srcUrl) {
  if (srcUrl.startsWith('data:')) {
    return fetchDataUrlLocally(srcUrl);
  }
  for (const credentials of ['include', 'omit']) {
    try {
      const res = await fetch(srcUrl, { credentials, cache: 'force-cache' });
      if (!res.ok) continue;
      const blob = await res.blob();
      if (blob.size === 0 || blob.size > MAX_RAW_FETCH_BYTES) continue;
      return {
        bytes: new Uint8Array(await blob.arrayBuffer()),
        mimeType: blob.type || 'image/png',
        filename: inferFilename(srcUrl, blob.type),
      };
    } catch {
      // Try next strategy.
    }
  }
  return null;
}

async function captureImageFromTab(info, tab) {
  const { srcUrl } = info;
  if (srcUrl.startsWith('data:')) {
    try {
      const local = await fetchDataUrlLocally(srcUrl);
      if (local) return { ok: true, payload: local };
    } catch {
      return { ok: false, errorCode: 'IMAGE_UNAVAILABLE' };
    }
  }

  let pageErrorCode = 'IMAGE_UNAVAILABLE';
  if (tab?.id != null && chrome.scripting?.executeScript) {
    const target = { tabId: tab.id };
    if (typeof info.frameId === 'number' && info.frameId >= 0) {
      target.frameIds = [info.frameId];
    }
    try {
      const results = await chrome.scripting.executeScript({
        target,
        func: captureImageInPageContext,
        args: [srcUrl],
      });
      const res = results?.[0]?.result;
      if (res?.ok && typeof res.bytesBase64 === 'string' && res.bytesBase64.length > 0) {
        const mimeType = res.mimeType || 'image/png';
        return {
          ok: true,
          payload: {
            bytesBase64: res.bytesBase64,
            mimeType,
            filename: inferFilename(srcUrl, mimeType),
          },
        };
      }
      if (res?.errorCode) {
        pageErrorCode = res.errorCode;
      }
    } catch {
      // Scripting blocked on restricted pages; fall through to local worker fetch.
    }
  }

  // Secondary 100% local fetch fallback in SW (works for public CDNs even on restricted frames).
  const workerFetched = await fetchImageInWorkerLocally(srcUrl);
  if (workerFetched) {
    return { ok: true, payload: workerFetched };
  }

  return { ok: false, errorCode: pageErrorCode };
}

async function fitPayloadWithinQuota(rawPayload) {
  const mimeType = rawPayload.mimeType || 'image/png';
  const filename = rawPayload.filename || 'web-image.png';

  // Fast path: already base64 and fits under 8 MiB encoded cap.
  if (typeof rawPayload.bytesBase64 === 'string' && rawPayload.bytesBase64.length <= MAX_BASE64_BYTES) {
    return {
      ok: true,
      payload: {
        bytesBase64: rawPayload.bytesBase64,
        mimeType,
        filename,
      },
    };
  }

  const rawBytes =
    rawPayload.bytes instanceof Uint8Array
      ? rawPayload.bytes
      : typeof rawPayload.bytesBase64 === 'string'
        ? base64ToUint8Array(rawPayload.bytesBase64)
        : null;

  if (!rawBytes || rawBytes.byteLength === 0) {
    return { ok: false, errorCode: 'IMAGE_UNAVAILABLE' };
  }

  if (encodedBase64Length(rawBytes.byteLength) <= MAX_BASE64_BYTES) {
    return {
      ok: true,
      payload: {
        bytesBase64: arrayBufferToBase64(rawBytes),
        mimeType,
        filename,
      },
    };
  }

  // Oversized for chrome.storage.session 10 MB quota: compress locally via OffscreenCanvas WebP.
  if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function') {
    let bitmap = null;
    try {
      bitmap = await createImageBitmap(new Blob([rawBytes], { type: mimeType }));
      const steps = [
        { scale: 1, quality: 0.95 },
        { scale: 1, quality: 0.88 },
        { scale: 1, quality: 0.8 },
        { scale: 1, quality: 0.72 },
        { scale: 1, quality: 0.62 },
        { scale: 1, quality: 0.5 },
        { scale: 0.75, quality: 0.85 },
        { scale: 0.5, quality: 0.8 },
      ];
      for (const step of steps) {
        const w = Math.max(1, Math.round(bitmap.width * step.scale));
        const h = Math.max(1, Math.round(bitmap.height * step.scale));
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext('2d');
        if (!ctx) break;
        ctx.drawImage(bitmap, 0, 0, w, h);
        const webpBlob = await canvas.convertToBlob({ type: 'image/webp', quality: step.quality });
        if (webpBlob.size > 0 && encodedBase64Length(webpBlob.size) <= MAX_BASE64_BYTES) {
          return {
            ok: true,
            payload: {
              bytesBase64: arrayBufferToBase64(await webpBlob.arrayBuffer()),
              mimeType: 'image/webp',
              filename: replaceExtension(filename, 'webp'),
              resized: true,
              originalWidth: bitmap.width,
              originalHeight: bitmap.height,
            },
          };
        }
      }
    } catch {
      // Compression failed; fall through to clean rejection.
    } finally {
      bitmap?.close?.();
    }
  }

  return { ok: false, errorCode: 'IMAGE_TOO_LARGE' };
}

async function pruneHandoffsBeforeSet(newEntryBytes) {
  const all = await chrome.storage.session.get(null);
  const now = Date.now();
  const keysToRemove = [];
  const activeEntries = [];

  for (const [k, v] of Object.entries(all || {})) {
    if (!k.startsWith('handoff:')) continue;
    if (now - (v?.createdAt ?? 0) > HANDOFF_TTL_MS) {
      keysToRemove.push(k);
    } else {
      activeEntries.push({
        key: k,
        createdAt: v?.createdAt ?? 0,
        size: estimateEntryBytes(k, v),
      });
    }
  }

  activeEntries.sort((a, b) => a.createdAt - b.createdAt);
  let remainingBytes = activeEntries.reduce((sum, item) => sum + item.size, 0);

  while (activeEntries.length > 0 && remainingBytes + newEntryBytes > MAX_HANDOFF_ENCODED_BYTES) {
    const oldest = activeEntries.shift();
    keysToRemove.push(oldest.key);
    remainingBytes -= oldest.size;
  }

  if (keysToRemove.length > 0) {
    await chrome.storage.session.remove(keysToRemove);
  }
}

async function storeAndOpenHandoff(rawPayload) {
  const fitted = await fitPayloadWithinQuota(rawPayload);
  if (!fitted.ok) {
    return { ok: false, errorCode: fitted.errorCode };
  }

  const handoffId = crypto.randomUUID();
  const key = `handoff:${handoffId}`;
  const entry = { ...fitted.payload, createdAt: Date.now() };
  const newEntryBytes = estimateEntryBytes(key, entry);

  if (newEntryBytes > MAX_HANDOFF_ENCODED_BYTES) {
    return { ok: false, errorCode: 'IMAGE_TOO_LARGE' };
  }

  try {
    await pruneHandoffsBeforeSet(newEntryBytes);
    await chrome.storage.session.set({ [key]: entry });
  } catch (err) {
    const msg = String(err?.message || err || '');
    const errorCode = /quota/i.test(msg) ? 'STORAGE_QUOTA_EXCEEDED' : 'STORAGE_ERROR';
    return { ok: false, errorCode };
  }

  const origin = await getTargetOrigin();
  await chrome.tabs.create({
    url: `${origin}/?source=extension#ext-handoff=${encodeURIComponent(handoffId)}`,
  });
  return { ok: true, handoffId };
}

function getSenderOrigin(sender) {
  const candidate = sender?.url || sender?.origin;
  if (typeof candidate !== 'string' || !candidate) return null;
  try {
    return new URL(candidate).origin;
  } catch {
    return null;
  }
}

function isAuthorizedExtensionSender(sender) {
  if (!sender || sender.id !== chrome.runtime.id) return false;
  const senderOrigin = getSenderOrigin(sender);
  if (!senderOrigin) return false;
  try {
    const extOrigin = new URL(chrome.runtime.getURL('')).origin;
    return senderOrigin === extOrigin;
  } catch {
    return false;
  }
}

function isAuthorizedContentSender(sender) {
  if (!sender || sender.id !== chrome.runtime.id) return false;
  const senderOrigin = getSenderOrigin(sender);
  return Boolean(senderOrigin && ALLOWED_CONTENT_ORIGINS.has(senderOrigin));
}

function isValidHandoffId(id) {
  return typeof id === 'string' && id.length > 0 && id.length <= 128;
}

function registerMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_EDIT_IMAGE,
      title: chrome.i18n.getMessage('menuEditImage') || 'Edit with PhotoDew',
      contexts: ['image'],
    });
    chrome.contextMenus.create({
      id: MENU_CAPTURE_TAB,
      title: chrome.i18n.getMessage('menuCaptureTab') || 'Capture visible page to PhotoDew',
      contexts: ['page'],
    });
  });
}

chrome.runtime.onInstalled.addListener(registerMenus);
chrome.runtime.onStartup.addListener(registerMenus);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === MENU_EDIT_IMAGE && info.srcUrl) {
    await clearActionError(tab?.id);
    const captured = await captureImageFromTab(info, tab);
    if (!captured.ok) {
      await reportLocalError(tab?.id, captured.errorCode);
      return;
    }
    const stored = await storeAndOpenHandoff(captured.payload);
    if (!stored.ok) {
      await reportLocalError(tab?.id, stored.errorCode);
    }
    return;
  }

  if (info.menuItemId === MENU_CAPTURE_TAB && tab?.windowId != null) {
    await clearActionError(tab?.id);
    try {
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      const fetched = await fetchDataUrlLocally(dataUrl);
      if (!fetched) {
        await reportLocalError(tab?.id, 'STORAGE_ERROR');
        return;
      }
      const stored = await storeAndOpenHandoff({
        ...fetched,
        filename: `screenshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`,
      });
      if (!stored.ok) {
        await reportLocalError(tab?.id, stored.errorCode);
      }
    } catch {
      await reportLocalError(tab?.id, 'CAPTURE_RESTRICTED');
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!sender || sender.id !== chrome.runtime.id) {
    sendResponse({ ok: false, errorCode: 'UNAUTHORIZED_SENDER' });
    return false;
  }

  if (message?.type === 'photodew:consume-handoff' && isValidHandoffId(message.handoffId)) {
    if (!isAuthorizedContentSender(sender)) {
      sendResponse({ ok: false, payload: null, errorCode: 'UNAUTHORIZED_ORIGIN' });
      return false;
    }
    const key = `handoff:${message.handoffId}`;
    (async () => {
      try {
        const items = await chrome.storage.session.get(key);
        const payload = items[key] ?? null;
        if (!payload) {
          sendResponse({ ok: false, payload: null, errorCode: 'HANDOFF_NOT_FOUND' });
          return;
        }
        if (Date.now() - (payload.createdAt ?? 0) > HANDOFF_TTL_MS) {
          await chrome.storage.session.remove(key);
          sendResponse({ ok: false, payload: null, errorCode: 'HANDOFF_EXPIRED' });
          return;
        }
        // Do NOT delete on consume — deletion happens strictly on photodew:ack-handoff.
        sendResponse({ ok: true, payload });
      } catch {
        sendResponse({ ok: false, payload: null, errorCode: 'STORAGE_ERROR' });
      }
    })();
    return true;
  }

  if (message?.type === 'photodew:ack-handoff' && isValidHandoffId(message.handoffId)) {
    if (!isAuthorizedContentSender(sender)) {
      sendResponse({ ok: false, errorCode: 'UNAUTHORIZED_ORIGIN' });
      return false;
    }
    const key = `handoff:${message.handoffId}`;
    (async () => {
      try {
        await chrome.storage.session.remove(key);
        sendResponse({ ok: true });
      } catch {
        sendResponse({ ok: false, errorCode: 'STORAGE_ERROR' });
      }
    })();
    return true;
  }

  if (message?.type === 'photodew:capture-active-tab') {
    if (!isAuthorizedExtensionSender(sender)) {
      sendResponse({ ok: false, errorCode: 'UNAUTHORIZED_ORIGIN' });
      return false;
    }
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || tab.windowId == null) {
          sendResponse({ ok: false, errorCode: 'NO_ACTIVE_TAB' });
          return;
        }
        let dataUrl;
        try {
          dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
        } catch {
          sendResponse({ ok: false, errorCode: 'CAPTURE_RESTRICTED' });
          return;
        }
        const fetched = await fetchDataUrlLocally(dataUrl);
        if (!fetched) {
          sendResponse({ ok: false, errorCode: 'IMAGE_UNAVAILABLE' });
          return;
        }
        const result = await storeAndOpenHandoff({
          ...fetched,
          filename: `screenshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`,
        });
        sendResponse(result);
      } catch {
        sendResponse({ ok: false, errorCode: 'STORAGE_ERROR' });
      }
    })();
    return true;
  }

  sendResponse({ ok: false, errorCode: 'UNKNOWN_MESSAGE' });
  return false;
});
