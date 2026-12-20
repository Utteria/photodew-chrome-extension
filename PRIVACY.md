# Privacy Policy — PhotoDew Chrome Extension

Last updated: 2026-12-20

**PhotoDew Chrome Extension** ("the Extension") is an open-source (MIT) browser companion for [PhotoDew](https://photodew.com). It is designed to operate **100% locally inside your browser with zero data collection and zero cloud uploads**.

## 1. Data We Collect

**None.** The Extension does **not** collect, transmit, store, sell, or share any personal information, browsing history, analytics, telemetry, or image data to any external server.

## 2. How Images Are Handled

When you explicitly right-click an image and choose **"Edit with PhotoDew"** (or click **"Capture visible page"**):

1. The Extension uses `activeTab` + `scripting` to read the selected image bytes locally inside the active page's browser context (preserving your existing session for private or login-gated images) or captures the visible tab locally.
2. If a site blocks local capture via strict cross-origin canvas rules, the Extension displays a local error notice and **never** forwards the image URL to PhotoDew servers or any external proxy.
3. The image bytes are capped below Chrome's 10 MB session storage limit (locally re-encoding oversized images to WebP when needed), placed in Chrome's memory-only `chrome.storage.session` after pruning expired or old entries, and delivered via same-origin `window.postMessage` to a local PhotoDew tab (`https://photodew.com`, `https://www.photodew.com`, or `https://beta.photodew.com`).
4. The temporary `chrome.storage.session` entry is deleted **only after** the PhotoDew tab confirms receipt (`photodew:open-image-ack`), or automatically pruned after 2 minutes.
5. **0 bytes** are ever uploaded to PhotoDew servers or any third-party server.

## 3. Permissions Used

- **`contextMenus`**: Adds the "Edit with PhotoDew" and "Capture visible page to PhotoDew" entries to the browser right-click menu.
- **`activeTab`**: Grants temporary access to the current tab only when you explicitly invoke the Extension.
- **`scripting`**: Runs a one-time page-context script on the active tab only after you click "Edit with PhotoDew" so the clicked image can be captured locally without uploading any URL to a server, and shows a local error notice if capture is blocked.
- **`storage`**: Stores your preferred PhotoDew environment (`https://photodew.com` or `https://beta.photodew.com`) in `chrome.storage.sync` and temporarily holds handoff image bytes in memory-only `chrome.storage.session`.
- **No `host_permissions` requested**: The Extension requests zero broad or site-wide `host_permissions`. Its static `content-handoff.js` script runs exclusively on `https://photodew.com/*`, `https://www.photodew.com/*`, and `https://beta.photodew.com/*` to deliver the local handoff payload into the editor canvas.

## 4. Open Source Verification

The complete source code of the Extension is publicly auditable at:
https://github.com/Utteria/photodew-chrome-extension

## 5. Contact

If you have any questions about this privacy policy, please open an issue on GitHub:
https://github.com/Utteria/photodew-chrome-extension/issues
