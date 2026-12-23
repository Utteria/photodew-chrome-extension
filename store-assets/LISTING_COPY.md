# Chrome Web Store Listing Copy — PhotoDew (v0.2.0)

Ready-to-paste fields for the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).

---

## 1. Store Listing (商品详情)

- **Title (EN)**: `PhotoDew — Edit Web Images Locally`
- **Title (ZH)**: `PhotoDew — 网页图片右键本地精修`
- **Short Summary (EN, <=132 chars)**:
  `Right-click any image on the page you are viewing or capture the visible page and edit it locally in PhotoDew.`
- **Short Summary (ZH, <=132 chars)**:
  `右键当前浏览页面中的图片或截取可见页面，直接送入 PhotoDew 浏览器本地图层编辑器，不上传图片至服务器。`
- **Category**: `Photos` (or `Productivity`)
- **Language**: `English`, `Chinese (Simplified)` (localized in 36 languages)
- **Homepage URL**: `https://photodew.com`
- **Support Email**: `support@utteria.com`
- **Support URL**: `https://github.com/Utteria/photodew-chrome-extension/issues`
- **Terms of Service URL**: `https://photodew.com/terms`
- **Privacy Policy URL**: `https://photodew.com/privacy`

### Detailed Description (EN)
```text
Right-click any image on the page you are viewing (or capture the visible page) and open it directly in the local photodew.com layer editor, without uploading images or forwarding image links to any server.

Both the PhotoDew Chrome Extension and photodew.com are permanently 100% free forever — with no paid plans, no Pro tier, no subscriptions, and no account required.

KEY FEATURES
• Right-click "Edit with PhotoDew" on an image you are currently viewing to open it straight in the local photodew.com layer editor with layers, masks, curves, and color adjustments.
• Click the toolbar popup to capture the visible page, open PhotoDew, or choose between the Standard (photodew.com) and Preview (beta.photodew.com) PhotoDew versions in Extension Settings.
• Local & private transfer: selected image data stays inside your browser — no images or image URLs are uploaded or forwarded to any server.
• Clear, plain-language guidance whenever a site restricts direct image reading or a browser system page cannot be captured.
• Open-source (MIT) and localized across 36 languages: inspect the source code at https://github.com/Utteria/photodew-chrome-extension.

COPYRIGHT & RESPONSIBLE USE
Only use this extension on images you own or have legal permission and rights to edit. Always respect the copyright, licensing terms, and terms of service of source websites.

DEVELOPER & LEGAL
Operated by: Beijing Chaoshuang Technology Co., Ltd.
Address: Room 801, Tower B, 8/F, Building 1, No. 28 Xinxi Road, Haidian District, Beijing, 100085, China
Support & Privacy Email: support@utteria.com
Terms of Service: https://photodew.com/terms
Privacy Policy: https://photodew.com/privacy
```

### Detailed Description (ZH)
```text
在当前浏览的网页图片上右键点击「使用 PhotoDew 编辑」（或截取当前可见页面），直接打开 photodew.com 本地浏览器图层编辑器，无需向任何服务器上传图片或转发图片链接。

PhotoDew Chrome 扩展与 photodew.com 永久 100% 免费使用——无付费计划、无 Pro 付费档位、无订阅收费，也无需注册账号。

核心特性
• 网页图片一键进入编辑：右键当前浏览页面中的图片，直接送入 photodew.com 本地图层编辑器进行图层、蒙版、曲线与调色精修。
• 弹窗快捷操作：点击工具栏图标即可截取可见页面进入编辑、快速打开 PhotoDew，或在扩展设置中切换标准版（photodew.com）与预览版（beta.photodew.com）。
• 本地私密传输：图片数据全程保留在浏览器本地，不向任何服务器上传图片文件或转发图片链接。
• 清晰易懂的提示：当网站限制直接读取图片或当前为受限系统页面时，提供简明的操作指引。
• MIT 开源，支持 36 种语言本地化：源码公开可查（https://github.com/Utteria/photodew-chrome-extension）。

版权与合规使用提示
请仅对您拥有版权或已获得合法授权编辑的图片使用本扩展，并遵守来源网站的版权规定与服务条款。

开发者与法律信息
运营主体：Beijing Chaoshuang Technology Co., Ltd.（北京超爽科技有限公司）
注册地址：Room 801, Tower B, 8/F, Building 1, No. 28 Xinxi Road, Haidian District, Beijing, 100085, China
支持与隐私邮箱：support@utteria.com
服务条款：https://photodew.com/terms
隐私政策：https://photodew.com/privacy
```

---

## 2. Privacy Practices (隐私与权限说明)

- **Single Purpose Description**:
  `Right-click an image on the page you are viewing or capture the visible page to open it directly in the local photodew.com layer editor, without uploading images or forwarding image links to any server.`
- **`contextMenus` justification**:
  `Adds "Edit with PhotoDew" (on images) and "Capture visible page to PhotoDew" (on pages) items to the browser right-click menu.`
- **`activeTab` justification**:
  `Grants temporary, user-initiated access to the currently active tab only when the user clicks "Edit with PhotoDew" or captures the visible page.`
- **`scripting` justification**:
  `Executes a one-time script in the active tab only when the user right-clicks an image and chooses "Edit with PhotoDew", allowing the selected image to be read locally inside the browser without requesting broad host_permissions or forwarding image links to any server, and displays a clear local notice if the site restricts direct image reading.`
- **`storage` justification**:
  `Temporarily holds the selected image in browser session memory (chrome.storage.session) solely at the moment you click Edit to pass it to the PhotoDew tab (deleted immediately upon editor acknowledgment, with a 2-minute maximum retention) and saves your preferred PhotoDew version in chrome.storage.sync.`
- **`host_permissions`**:
  `None requested. Static content-handoff.js is scoped strictly to https://photodew.com/*, https://www.photodew.com/*, and https://beta.photodew.com/* via manifest content_scripts.`
- **Remote Code**: `No, I am not using remote code.`
- **Data Usage Certification**: Check **NO** for all data collection categories (the extension collects, transmits, and stores zero user data externally).
- **Privacy Policy URL**:
  `https://photodew.com/privacy`
- **Terms of Service URL**:
  `https://photodew.com/terms`

---

## 3. Store Assets Included in This Folder

- `screenshot-1280x800.png` — Main store screenshot (1280 × 800)
- `promo-small-440x280.png` — Small promo tile (440 × 280)
- `promo-marquee-1400x560.png` — Marquee promo tile (1400 × 560)
- `../icons/icon128.png` — Store icon (128 × 128)
