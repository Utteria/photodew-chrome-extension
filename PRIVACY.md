# Privacy Policy — PhotoDew Chrome Extension

Last updated: 2026-12-23

**PhotoDew Chrome Extension** ("the Extension") is an open-source (MIT) browser companion for [PhotoDew](https://photodew.com), developed and operated by **Beijing Chaoshuang Technology Co., Ltd.** (北京超爽科技有限公司). It lets you right-click an image on the page you are viewing (or capture the visible page) and open it directly in the local `photodew.com` layer editor, without uploading images or forwarding image links to any server.

Both the PhotoDew Chrome Extension and photodew.com are permanently 100% free forever — with no paid plans, no Pro tier, no subscriptions, and no account required.

For the full PhotoDew Privacy Policy and Terms of Service, see:
- **Privacy Policy**: https://photodew.com/privacy
- **Terms of Service**: https://photodew.com/terms

## 1. Data Collection & Temporary Local Storage Disclosure

The Extension does **not** collect, transmit, sell, share, or externally store any personal information, browsing history, analytics, telemetry, or image data on any server.

To pass your chosen image from the current webpage to the local PhotoDew tab without using a server, **temporary in-browser session storage is used solely at the moment you click Edit**:
- Only when you explicitly trigger **"Edit with PhotoDew"** or **"Capture visible page"**, the selected image is held temporarily in Chrome's memory-only browser session storage (`chrome.storage.session`) so the newly opened PhotoDew tab can receive it locally.
- The temporary entry is **deleted immediately** as soon as the PhotoDew editor tab acknowledges receipt (`photodew:open-image-ack`), and is otherwise automatically purged after a **maximum retention of 2 minutes**.
- Your preferred PhotoDew version (`https://photodew.com` or `https://beta.photodew.com`) is saved locally in your browser's `chrome.storage.sync` preferences.

## 2. How Images Are Handled Locally

When you explicitly right-click an image on the page you are viewing and choose **"Edit with PhotoDew"** (or click **"Capture visible page"**):

1. The Extension uses `activeTab` + `scripting` to read the selected image bytes locally inside the active browser tab, or captures the visible tab locally.
2. If a website restricts direct reading of the image, the Extension shows a clear local notice advising you to save the image to your computer and drag it into PhotoDew. It **never** forwards the image URL to PhotoDew servers or any external proxy.
3. Oversized images are locally compressed in the browser via `OffscreenCanvas` (recording transparent `resized`, `originalWidth`, and `originalHeight` metadata) to stay below Chrome's 10 MB session storage quota, placed in memory-only `chrome.storage.session` after pruning expired or old entries, and delivered via same-origin `window.postMessage` to a local PhotoDew tab (`https://photodew.com`, `https://www.photodew.com`, or `https://beta.photodew.com`).
4. The temporary `chrome.storage.session` entry is deleted immediately after the PhotoDew tab confirms receipt (`photodew:open-image-ack`), or automatically pruned after at most 2 minutes.
5. **No images or image links are ever uploaded to PhotoDew servers or any third-party server.**

## 3. Permissions Used

- **`contextMenus`**: Adds the "Edit with PhotoDew" and "Capture visible page to PhotoDew" entries to the browser right-click menu.
- **`activeTab`**: Grants temporary access to the current tab only when you explicitly invoke the Extension.
- **`scripting`**: Runs a one-time script on the active tab only after you click "Edit with PhotoDew" so the selected image can be read locally without uploading images or forwarding links to any server, and shows a local notice if the site restricts direct reading.
- **`storage`**: Stores your preferred PhotoDew version (`https://photodew.com` or `https://beta.photodew.com`) in `chrome.storage.sync` and temporarily holds the selected image in memory-only `chrome.storage.session` until the PhotoDew tab acknowledges receipt (max retention 2 minutes).
- **No `host_permissions` requested**: The Extension requests zero broad or site-wide `host_permissions`. Its static `content-handoff.js` script runs exclusively on `https://photodew.com/*`, `https://www.photodew.com/*`, and `https://beta.photodew.com/*` to deliver the local image data into the editor canvas.

## 4. Copyright & Responsible Use

Please only use this Extension on images you own or have legal permission and rights to edit. You are responsible for respecting the copyright, licensing terms, and terms of service of all source websites.

## 5. Open Source Verification

The complete source code of the Extension is publicly auditable at:
https://github.com/Utteria/photodew-chrome-extension

## 6. Developer, Operator & Contact

- **Developer & Operator**: Beijing Chaoshuang Technology Co., Ltd. (北京超爽科技有限公司)
- **Registered Address**: Room 801, Tower B, 8/F, Building 1, No. 28 Xinxi Road, Haidian District, Beijing, 100085, China
- **Support & Privacy Email**: support@utteria.com
- **Privacy Policy**: https://photodew.com/privacy
- **Terms of Service**: https://photodew.com/terms
- **GitHub Issues**: https://github.com/Utteria/photodew-chrome-extension/issues
