# Edit with PhotoDew — Chrome Extension (Manifest V3)

Open-source Chrome extension that lets you **right-click any image on the web** (or capture the visible page) and open it directly in [PhotoDew](https://photodew.com) for 100% local, zero-AI manual editing.

## Zero-Upload Architecture

Instead of sending image URLs through a cloud proxy:
1. The extension's background service worker fetches the image **locally inside your browser** (preserving your local cache and login session for private/intranet images).
2. It stores a one-time handoff payload in `chrome.storage.session` (auto-deleted upon read or after 2 minutes).
3. It opens `https://photodew.com/?source=extension#ext-handoff=<id>` and hands the raw `Uint8Array` bytes directly to PhotoDew via same-origin `window.postMessage`.
4. **0 bytes are uploaded to any server.**

## Install Locally (Developer Mode)

1. Clone this repository:
   ```bash
   git clone https://github.com/Utteria/photodew-chrome-extension.git
   ```
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the cloned `photodew-chrome-extension` folder.
5. Right-click any image on any webpage → **Edit with PhotoDew** (or click the toolbar icon to switch between `photodew.com` and `beta.photodew.com`).

## Permissions

- `contextMenus`: Adds the "Edit with PhotoDew" right-click menu item on images.
- `activeTab`: Supports "Capture visible page to PhotoDew" when you explicitly trigger it.
- `storage`: Stores your preferred target (`photodew.com` / `beta.photodew.com`) and temporary one-time image handoffs in session storage.
- `host_permissions`: Scoped strictly to `https://photodew.com/*`, `https://www.photodew.com/*`, and `https://beta.photodew.com/*`.
- **100% 36-Locale i18n**: Full translations across all 36 PhotoDew locales in `_locales/`.

## License

MIT
