# Chrome Web Store Listing Copy — PhotoDew (v0.2.0)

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
- **Language**: `English`, `Chinese (Simplified)` (localized in 36 languages)
- **Homepage URL**: `https://photodew.com`
- **Support URL**: `https://github.com/Utteria/photodew-chrome-extension/issues`

### Detailed Description (EN)
```text
Open any image from the web directly in PhotoDew — a 100% local, deterministic, zero-generative-AI browser photo editor.

KEY FEATURES
• Right-click "Edit with PhotoDew" on any webpage image to capture it locally inside your browser and open it straight in the PhotoDew canvas — even for login-gated or private images.
• Click the toolbar popup to capture the visible page, open PhotoDew, or open Extension Settings with clear error feedback if a page cannot be captured.
• True zero-upload handoff: image bytes stay strictly inside your browser — 0 bytes and 0 image URLs are ever sent to PhotoDew servers.
• Choose between photodew.com (stable) and beta.photodew.com (preview) in Extension Settings.
• 100% open-source (MIT) and localized across 36 languages: inspect every line of code at https://github.com/Utteria/photodew-chrome-extension.
```

### Detailed Description (ZH)
```text
在任意网页图片上右键点击「使用 PhotoDew 编辑」，或一键截取当前可见页面，直接送入 PhotoDew 浏览器本地图像编辑器。

核心特性
• 网页图片右键直达：在当前页面上下文内本地读取所选图片（支持需登录或内网图片），一键直达画布。
• 工具栏弹窗便捷操作：一键截取可见页面进入编辑、快速打开 PhotoDew，或进入扩展设置，遇到受限页面或超大图片时提供清晰的本地报错提示。
• 真 0 上传本地交接：图片字节全程留在浏览器本地，绝不向任何服务器上传图片或转发图片链接。
• 支持切换目标环境：可在扩展设置中选择 photodew.com（正式版）或 beta.photodew.com（预览版）。
• 100% MIT 开源，完整覆盖 36 种语言本地化：源码公开可审计（https://github.com/Utteria/photodew-chrome-extension）。
```

---

## 2. Privacy Practices (隐私与权限说明)

- **Single Purpose Description**:
  `Hands off a user-selected webpage image or visible tab screenshot locally in the browser directly into the PhotoDew web photo editor (photodew.com) without uploading images or URLs to any server.`
- **`contextMenus` justification**:
  `Adds "Edit with PhotoDew" (on images) and "Capture visible page to PhotoDew" (on pages) items to the browser right-click menu.`
- **`activeTab` justification**:
  `Grants temporary, user-initiated access to the currently active tab only when the user clicks "Edit with PhotoDew" or captures the visible page.`
- **`scripting` justification**:
  `Executes a one-time script in the active tab only when the user right-clicks an image and chooses "Edit with PhotoDew", allowing the image bytes to be read locally in the page's browser context without requesting broad host_permissions or forwarding URLs to any remote server, and shows a local error notice if the site restricts cross-origin image capture.`
- **`storage` justification**:
  `Temporarily stores image bytes in memory-only chrome.storage.session for local tab handoff (pruned before writing and deleted immediately after PhotoDew acknowledges receipt) and saves the user's preferred PhotoDew environment in chrome.storage.sync.`
- **`host_permissions`**:
  `None requested. Static content-handoff.js is scoped strictly to https://photodew.com/*, https://www.photodew.com/*, and https://beta.photodew.com/* via manifest content_scripts.`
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
