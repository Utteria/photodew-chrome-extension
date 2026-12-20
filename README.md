# Edit with PhotoDew — Chrome Extension (Manifest V3)

Open-source Chrome extension (`v0.2.0`) that lets you **right-click any image on the web** (or capture the visible page) and open it directly in [PhotoDew](https://photodew.com) for 100% local, zero-AI manual editing.

## Zero-Upload Architecture

Instead of sending image URLs through a cloud proxy:
1. When you click **Edit with PhotoDew**, the extension uses `activeTab` + `scripting` to read the image **locally in the page's browser context** (preserving your local cache and login session for private/intranet images, without requiring broad host permissions). If a site blocks cross-origin capture, the extension shows a local error notice and never forwards the URL to any server.
2. Oversized captures are locally compressed to WebP via `OffscreenCanvas` (or cleanly rejected with a localized error) so session storage stays safely below Chrome's 10 MB `chrome.storage.session` hard quota, with expired/old entries pruned before writing.
3. The extension opens `https://photodew.com/?source=extension#ext-handoff=<id>` and hands the raw `Uint8Array` bytes directly to PhotoDew via same-origin `window.postMessage` (retrying up to 15 seconds).
4. The temporary `chrome.storage.session` entry is deleted **only after** PhotoDew acknowledges receipt (`photodew:open-image-ack`), or pruned after 2 minutes.
5. **0 bytes are uploaded to any server.**

## Install Locally (Developer Mode)

1. Clone this repository:
   ```bash
   git clone https://github.com/Utteria/photodew-chrome-extension.git
   ```
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the cloned `photodew-chrome-extension` folder.
5. Right-click any image on any webpage → **Edit with PhotoDew**, or click the toolbar icon to capture the visible page, open PhotoDew, or open **Settings** to switch between `photodew.com` and `beta.photodew.com`.

## Permissions

- `contextMenus`: Adds the "Edit with PhotoDew" and "Capture visible page to PhotoDew" right-click menu items.
- `activeTab`: Grants temporary access to the active tab only when you explicitly invoke the extension.
- `scripting`: Reads the clicked image locally in page context (avoiding CORS failures and server proxies) and shows local error feedback if capture is blocked.
- `storage`: Stores your preferred target (`https://photodew.com` / `https://beta.photodew.com`) in `chrome.storage.sync` and temporary one-time image handoffs in memory-only `chrome.storage.session`.
- **Zero `host_permissions`**: No permanent host permissions are requested. `content-handoff.js` runs strictly on `https://photodew.com/*`, `https://www.photodew.com/*`, and `https://beta.photodew.com/*`.
- **100% 36-Locale i18n**: Verified real translations across all 36 PhotoDew locales in `_locales/`.

## Verification

```bash
node scripts/verify-i18n.mjs
node --test test/*.test.mjs
```

## License

MIT
