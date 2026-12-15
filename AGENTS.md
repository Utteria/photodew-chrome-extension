# AGENTS.md — PhotoDew Chrome Extension development rules

1. **100% 36-Locale i18n Completeness (Hard Gate)**
   - Every user-facing string in `manifest.json`, `popup.html`, `options.html`, and JS must be localized in all 36 Chrome `_locales/<locale>/messages.json` files (`en`, `zh_CN`, `zh_TW`, `ja`, `ko`, `es`, `fr`, `de`, `pt_BR`, `ru`, `it`, `vi`, `th`, `ar`, `id`, `tr`, `pl`, `nl`, `uk`, `cs`, `sv`, `ro`, `hu`, `el`, `he`, `fa`, `hi`, `bn`, `ms`, `da`, `fi`, `nb`, `sk`, `bg`, `hr`, `ca`).
   - Run `node scripts/verify-i18n.mjs` before any commit or release zip build.

2. **Chrome Web Store Permission Hygiene**
   - Never add `http://localhost/*`, `http://127.0.0.1/*`, or `<all_urls>` to `host_permissions` or `content_scripts.matches`.
   - Zero server uploads: all image handoffs stay strictly local via `chrome.storage.session` + same-origin `window.postMessage`.
