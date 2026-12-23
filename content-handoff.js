// SPDX-License-Identifier: MIT
// Bridges one-time local image handoff from chrome.storage.session to PhotoDew via window.postMessage.

(() => {
  const RETRY_INTERVAL_MS = 250;
  const RETRY_TIMEOUT_MS = 15000;
  const MAX_ATTEMPTS = Math.ceil(RETRY_TIMEOUT_MS / RETRY_INTERVAL_MS);

  const match = window.location.hash.match(/ext-handoff=([^&]+)/);
  if (!match) return;

  let handoffId;
  try {
    handoffId = decodeURIComponent(match[1]);
  } catch {
    return;
  }
  if (!handoffId) return;

  function showNotice(i18nKey, fallbackText) {
    const text = chrome.i18n?.getMessage?.(i18nKey) || fallbackText;
    const noticeId = 'photodew-handoff-error-notice';
    const existing = document.getElementById(noticeId);
    if (existing) existing.remove();

    const uiLang = String(chrome.i18n?.getUILanguage?.() || 'en').replace(/_/g, '-');
    const rtl = ['ar', 'he', 'fa'].includes(uiLang.split(/[-_]/)[0].toLowerCase());

    const el = document.createElement('div');
    el.id = noticeId;
    el.dir = rtl ? 'rtl' : 'ltr';
    el.lang = uiLang;
    el.setAttribute('role', 'alert');
    el.textContent = text;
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
    window.setTimeout(() => {
      el.remove();
    }, 10000);
  }

  function base64ToUint8Array(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  chrome.runtime.sendMessage(
    { type: 'photodew:consume-handoff', handoffId },
    (response) => {
      if (chrome.runtime.lastError || !response?.ok || !response.payload?.bytesBase64) {
        showNotice(
          'handoffErrorExpired',
          'The image transfer expired or could not be found. Right-click the image and choose Edit with PhotoDew again.',
        );
        return;
      }

      const { bytesBase64, filename, mimeType, resized, originalWidth, originalHeight } = response.payload;
      let bytes;
      try {
        bytes = base64ToUint8Array(bytesBase64);
      } catch {
        showNotice(
          'handoffErrorExpired',
          'The image transfer expired or could not be found. Right-click the image and choose Edit with PhotoDew again.',
        );
        return;
      }

      let acknowledged = false;
      let attempts = 0;
      let retryTimer = null;

      const cleanup = () => {
        if (retryTimer !== null) {
          window.clearTimeout(retryTimer);
          retryTimer = null;
        }
        window.removeEventListener('message', onMessage);
      };

      const onMessage = (event) => {
        if (event.source !== window || event.origin !== window.location.origin) return;
        if (event.data?.type === 'photodew:open-image-ack' && event.data?.handoffId === handoffId) {
          acknowledged = true;
          cleanup();
          chrome.runtime.sendMessage({ type: 'photodew:ack-handoff', handoffId }, () => {
            void chrome.runtime.lastError;
          });
        }
      };
      window.addEventListener('message', onMessage);

      const deliver = () => {
        if (acknowledged) return;
        if (attempts >= MAX_ATTEMPTS) {
          cleanup();
          showNotice(
            'handoffErrorTimeout',
            'PhotoDew took too long to receive the image. Please try again.',
          );
          return;
        }
        attempts += 1;
        const messagePayload = {
          type: 'photodew:open-image',
          version: 1,
          handoffId,
          filename: filename || 'web-image.png',
          mimeType: mimeType || 'image/png',
          bytes,
        };
        if (resized === true) {
          messagePayload.resized = true;
          if (typeof originalWidth === 'number' && originalWidth > 0) {
            messagePayload.originalWidth = originalWidth;
          }
          if (typeof originalHeight === 'number' && originalHeight > 0) {
            messagePayload.originalHeight = originalHeight;
          }
        }
        window.postMessage(messagePayload, window.location.origin);
        retryTimer = window.setTimeout(deliver, RETRY_INTERVAL_MS);
      };

      deliver();
    },
  );
})();
