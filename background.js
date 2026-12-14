// SPDX-License-Identifier: MIT
// PhotoDew Chrome Extension (Manifest V3) — Zero-upload local image handoff.

const MENU_EDIT_IMAGE = 'photodew-edit-image';
const MENU_CAPTURE_TAB = 'photodew-capture-tab';
const DEFAULT_TARGET_ORIGIN = 'https://photodew.com';
const HANDOFF_TTL_MS = 2 * 60 * 1000;

async function getTargetOrigin() {
  const { targetOrigin } = await chrome.storage.sync.get({
    targetOrigin: DEFAULT_TARGET_ORIGIN,
  });
  return String(targetOrigin || DEFAULT_TARGET_ORIGIN).replace(/\/+$/, '');
}

function inferFilename(srcUrl, mimeType) {
  try {
    if (srcUrl && !srcUrl.startsWith('data:')) {
      const url = new URL(srcUrl);
      const last = url.pathname.split('/').filter(Boolean).pop();
      if (last && last.length <= 120) {
        return decodeURIComponent(last);
      }
    }
  } catch {}
  const ext = (mimeType || 'image/png').split('/')[1]?.split(';')[0] || 'png';
  return `web-image.${ext === 'jpeg' ? 'jpg' : ext}`;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function fetchImageLocally(srcUrl) {
  // Data URLs decode locally without network access.
  if (srcUrl.startsWith('data:')) {
    const res = await fetch(srcUrl);
    const blob = await res.blob();
    return {
      bytesBase64: arrayBufferToBase64(await blob.arrayBuffer()),
      mimeType: blob.type || 'image/png',
      filename: inferFilename(srcUrl, blob.type),
    };
  }
  // Try with credentials first (works for login-gated / intranet images), then anonymous.
  for (const credentials of ['include', 'omit']) {
    try {
      const res = await fetch(srcUrl, { credentials, cache: 'force-cache' });
      if (!res.ok) continue;
      const blob = await res.blob();
      if (blob.size === 0 || blob.size > 50 * 1024 * 1024) continue;
      return {
        bytesBase64: arrayBufferToBase64(await blob.arrayBuffer()),
        mimeType: blob.type || 'image/png',
        filename: inferFilename(srcUrl, blob.type),
      };
    } catch {
      // Try next strategy.
    }
  }
  return null;
}

async function storeAndOpenHandoff(payload) {
  const handoffId = crypto.randomUUID();
  const key = `handoff:${handoffId}`;
  await chrome.storage.session.set({
    [key]: { ...payload, createdAt: Date.now() },
  });
  // Best-effort cleanup of stale handoffs.
  const all = await chrome.storage.session.get(null);
  const now = Date.now();
  const staleKeys = Object.entries(all)
    .filter(([k, v]) => k.startsWith('handoff:') && now - (v?.createdAt ?? 0) > HANDOFF_TTL_MS)
    .map(([k]) => k);
  if (staleKeys.length > 0) {
    await chrome.storage.session.remove(staleKeys);
  }
  const origin = await getTargetOrigin();
  await chrome.tabs.create({
    url: `${origin}/?source=extension#ext-handoff=${encodeURIComponent(handoffId)}`,
  });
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
    const fetched = await fetchImageLocally(info.srcUrl);
    if (fetched) {
      await storeAndOpenHandoff(fetched);
      return;
    }
    // Fallback for strict cross-origin images where direct fetch is blocked.
    const origin = await getTargetOrigin();
    await chrome.tabs.create({
      url: `${origin}/?source=extension&openUrl=${encodeURIComponent(info.srcUrl)}`,
    });
    return;
  }

  if (info.menuItemId === MENU_CAPTURE_TAB && tab?.windowId != null) {
    try {
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      const fetched = await fetchImageLocally(dataUrl);
      if (fetched) {
        await storeAndOpenHandoff({
          ...fetched,
          filename: `screenshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`,
        });
      }
    } catch {
      // Ignore restricted chrome:// tabs.
    }
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'photodew:consume-handoff' && typeof message.handoffId === 'string') {
    const key = `handoff:${message.handoffId}`;
    chrome.storage.session
      .get(key)
      .then(async (items) => {
        const payload = items[key] ?? null;
        if (payload) {
          await chrome.storage.session.remove(key);
        }
        sendResponse({ ok: Boolean(payload), payload });
      })
      .catch(() => sendResponse({ ok: false, payload: null }));
    return true;
  }

  if (message?.type === 'photodew:capture-active-tab') {
    chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(async ([tab]) => {
        if (!tab || tab.windowId == null) return sendResponse({ ok: false });
        const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
        const fetched = await fetchImageLocally(dataUrl);
        if (!fetched) return sendResponse({ ok: false });
        await storeAndOpenHandoff({
          ...fetched,
          filename: `screenshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`,
        });
        sendResponse({ ok: true });
      })
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
});
