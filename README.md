# Edit with PhotoDew — Chrome Extension (Manifest V3)

Open-source Chrome extension (`v0.2.0`) that lets you **right-click any image on the page you are viewing** (or capture the visible page) and open it directly in the local [PhotoDew](https://photodew.com) layer editor, without uploading images or forwarding image links to any server.

Both the PhotoDew Chrome Extension and photodew.com are permanently 100% free forever — with no paid plans, no Pro tier, no subscriptions, and no account required.

## Local Architecture

Instead of sending image URLs through a remote proxy:
1. When you click **Edit with PhotoDew**, the extension uses `activeTab` + `scripting` to read the selected image locally inside the active browser tab (without requesting broad host permissions). If a website restricts direct reading of the image, the extension displays a clear local notice and never forwards the image URL to any server.
2. Oversized captures are locally compressed to WebP via `OffscreenCanvas` (attaching transparent `resized`, `originalWidth`, and `originalHeight` metadata) or cleanly rejected with a localized message so browser session memory stays safely below Chrome's 10 MB `chrome.storage.session` quota, with expired/old entries pruned before writing.
3. The extension opens `https://photodew.com/?source=extension#ext-handoff=<id>` and passes the raw `Uint8Array` bytes directly to PhotoDew via same-origin `window.postMessage` (retrying up to 15 seconds).
4. The temporary `chrome.storage.session` entry is deleted immediately after PhotoDew acknowledges receipt (`photodew:open-image-ack`), or pruned automatically after at most 2 minutes.
5. **No images or image links are ever uploaded or forwarded to any server.**

## Install Locally (Developer Mode)

1. Clone this repository:
   ```bash
   git clone https://github.com/Utteria/photodew-chrome-extension.git
   ```
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the cloned `photodew-chrome-extension` folder.
5. Right-click an image on a webpage → **Edit with PhotoDew**, or click the toolbar icon to capture the visible page, open PhotoDew, or open **Settings** to choose between **Standard (`photodew.com`)** and **Preview (`beta.photodew.com`)**.

## Permissions

- `contextMenus`: Adds the "Edit with PhotoDew" and "Capture visible page to PhotoDew" right-click menu items.
- `activeTab`: Grants temporary access to the active tab only when you explicitly invoke the extension.
- `scripting`: Reads the selected image locally inside the active tab without forwarding URLs to any server, and displays local guidance if direct reading is restricted.
- `storage`: Saves your preferred PhotoDew version (`https://photodew.com` / `https://beta.photodew.com`) in `chrome.storage.sync` and temporarily holds the selected image in browser session memory (`chrome.storage.session`) during transfer to the PhotoDew tab.
- **Zero `host_permissions`**: No permanent host permissions are requested. `content-handoff.js` runs strictly on `https://photodew.com/*`, `https://www.photodew.com/*`, and `https://beta.photodew.com/*`.
- **100% 36-Locale i18n**: Verified real translations across all 36 PhotoDew locales in `_locales/`.

## Copyright & Responsible Use

Only use this extension on images you own or have legal permission and rights to edit. Please respect the copyright, licensing terms, and terms of service of source websites.

## Verification

```bash
node scripts/verify-i18n.mjs
node scripts/check-copy-compliance.mjs
npm test
node test/e2e-mv3.mjs
```

## Developer & Legal

- **Developer & Operator**: Beijing Chaoshuang Technology Co., Ltd. (北京超爽科技有限公司)
- **Registered Address**: Room 801, Tower B, 8/F, Building 1, No. 28 Xinxi Road, Haidian District, Beijing, 100085, China
- **Support & Privacy Email**: `support@utteria.com`
- **Terms of Service**: https://photodew.com/terms
- **Privacy Policy**: https://photodew.com/privacy
- **License**: MIT
