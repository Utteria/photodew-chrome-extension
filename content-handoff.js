// SPDX-License-Identifier: MIT
// Bridges one-time local image handoff from chrome.storage.session to PhotoDew via window.postMessage.

(() => {
  const match = window.location.hash.match(/ext-handoff=([^&]+)/);
  if (!match) return;
  const handoffId = decodeURIComponent(match[1]);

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
        return;
      }
      const { bytesBase64, filename, mimeType } = response.payload;
      const bytes = base64ToUint8Array(bytesBase64);
      let acknowledged = false;
      let attempts = 0;

      const onMessage = (event) => {
        if (event.source !== window || event.origin !== window.location.origin) return;
        if (event.data?.type === 'photodew:open-image-ack' && event.data?.handoffId === handoffId) {
          acknowledged = true;
          window.removeEventListener('message', onMessage);
        }
      };
      window.addEventListener('message', onMessage);

      const deliver = () => {
        if (acknowledged || attempts >= 20) return;
        attempts += 1;
        window.postMessage(
          {
            type: 'photodew:open-image',
            version: 1,
            handoffId,
            filename: filename || 'web-image.png',
            mimeType: mimeType || 'image/png',
            bytes,
          },
          window.location.origin,
        );
        window.setTimeout(deliver, 250);
      };

      deliver();
    },
  );
})();
