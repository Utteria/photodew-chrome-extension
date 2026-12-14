# Privacy Policy — PhotoDew Chrome Extension

Last updated: 2026-12-14

**PhotoDew Chrome Extension** ("the Extension") is an open-source (MIT) browser companion for [PhotoDew](https://photodew.com). It is designed to operate **100% locally inside your browser with zero data collection and zero cloud uploads**.

## 1. Data We Collect

**None.** The Extension does **not** collect, transmit, store, sell, or share any personal information, browsing history, analytics, telemetry, or image data to any external server.

## 2. How Images Are Handled

When you explicitly right-click an image and choose **"Edit with PhotoDew"** (or click **"Capture visible page"**):

1. The Extension reads the selected image bytes (or visible tab screenshot) locally in your browser.
2. The image bytes are temporarily placed in Chrome's in-memory `chrome.storage.session` storage and immediately handed off via `window.postMessage` to a local PhotoDew tab (`https://photodew.com`, `https://www.photodew.com`, or `https://beta.photodew.com`).
3. Immediately after the PhotoDew tab acknowledges receipt, the temporary session entry is deleted.
4. **0 bytes** are ever uploaded to PhotoDew servers or any third-party server.

## 3. Permissions Used

- **`contextMenus`**: Adds the "Edit with PhotoDew" entry to the browser right-click menu on images and pages.
- **`activeTab`**: Reads the visible tab or clicked image only when you actively invoke the Extension.
- **`storage`**: Stores your preferred PhotoDew target URL (`photodew.com` or `beta.photodew.com`) in `chrome.storage.sync` and temporarily holds handoff image bytes in memory-only `chrome.storage.session`.
- **`host_permissions` (`photodew.com`, `www.photodew.com`, `beta.photodew.com`)**: Required solely to inject `content-handoff.js` onto PhotoDew tabs so the local handoff payload can be delivered directly into the editor canvas.

## 4. Open Source Verification

The complete source code of the Extension is publicly auditable at:
https://github.com/Utteria/photodew-chrome-extension

## 5. Contact

If you have any questions about this privacy policy, please open an issue on GitHub:
https://github.com/Utteria/photodew-chrome-extension/issues
