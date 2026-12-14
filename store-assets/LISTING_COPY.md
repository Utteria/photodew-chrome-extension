# Chrome Web Store Listing Copy — PhotoDew

Ready-to-paste fields for the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).

---

## 1. Store Listing (商品详情)

- **Title (EN)**: `PhotoDew — Edit Any Web Image Locally`
- **Title (ZH)**: `PhotoDew — 网页图片右键本地精修`
- **Short Summary (EN, <=132 chars)**:
  `Right-click any web image or capture a visible page and open it directly in PhotoDew — 100% local, zero cloud uploads.`
- **Short Summary (ZH, <=132 chars)**:
  `右键任意网页图片或一键截取可见区域，0 上传直达 PhotoDew 画布进行专业修图与 PSD 编辑。`
- **Category**: `Photos` (or `Productivity`)
- **Language**: `English`, `Chinese (Simplified)`
- **Homepage URL**: `https://photodew.com`
- **Support URL**: `https://github.com/Utteria/photodew-chrome-extension/issues`

### Detailed Description (EN)
```text
Open any image from the web directly in PhotoDew — a 100% local, deterministic, zero-generative-AI browser photo editor.

KEY FEATURES
• Right-click "Edit with PhotoDew" on any webpage image to hand it straight into the PhotoDew canvas.
• One-click "Capture visible page" from the toolbar popup or page context menu.
• Zero-upload local handoff: image bytes move directly inside your browser via chrome.storage.session and window.postMessage — 0 bytes are ever uploaded to external servers.
• Supports switching between photodew.com (stable) and beta.photodew.com (preview) in Extension Options.
• 100% open-source (MIT): inspect every line of code at https://github.com/Utteria/photodew-chrome-extension.
```

### Detailed Description (ZH)
```text
在任意网页图片上右键点击「使用 PhotoDew 编辑」，或一键截取当前可见页面，直接送入 PhotoDew 浏览器本地图像编辑器。

核心特性
• 网页图片右键直达：无需先另存到本地再拖拽上传，一键直达画布。
• 一键截取可见页面：在工具栏弹窗或页面右键菜单中快速截屏并进入编辑。
• 0 上传本地交接：图片字节全程通过浏览器本地 chrome.storage.session 与 window.postMessage 交接，不经过任何中转服务器。
• 支持自定义目标域名：可在扩展选项中切换 photodew.com（正式版）或 beta.photodew.com（预览版）。
• 100% MIT 开源：完整源码公开可审计（https://github.com/Utteria/photodew-chrome-extension）。
```

---

## 2. Privacy Practices (隐私与权限说明)

- **Single Purpose Description**:
  `Hands off a user-selected webpage image or visible tab screenshot locally in the browser directly into the PhotoDew web photo editor (photodew.com) without uploading to any server.`
- **`contextMenus` justification**:
  `Adds "Edit with PhotoDew" and "Capture visible page in PhotoDew" items to the browser right-click context menu.`
- **`activeTab` justification**:
  `Reads the clicked image or captures the currently visible tab only when the user explicitly triggers the extension.`
- **`storage` justification**:
  `Temporarily stores image bytes in memory-only chrome.storage.session for local tab handoff (immediately deleted after receipt) and saves the user's preferred PhotoDew target URL in chrome.storage.sync.`
- **`host_permissions` (`photodew.com`, `www.photodew.com`, `beta.photodew.com`) justification**:
  `Required solely to inject content-handoff.js onto PhotoDew tabs so the local image payload can be delivered directly into the editor canvas.`
- **Remote Code**: `No, I am not using remote code.`
- **Data Usage Certification**: Check **NO** for all data collection categories (extension collects zero user data).
- **Privacy Policy URL**:
  `https://github.com/Utteria/photodew-chrome-extension/blob/main/PRIVACY.md`

---

## 3. Store Assets Included in This Folder

- `screenshot-1280x800.png` — Main store screenshot (1280 × 800)
- `promo-small-440x280.png` — Small promo tile (440 × 280)
- `promo-marquee-1400x560.png` — Marquee promo tile (1400 × 560)
- `../icons/icon128.png` — Store icon (128 × 128)
