# AGENTS.md — PhotoDew Chrome Extension development rules

1. **100% 36-Locale i18n Completeness & Anti-English-Stuffing (Hard Lock ①)**
   - Every user-facing string in `manifest.json`, `popup.html`, `options.html`, and JS must be genuinely localized in all 36 Chrome `_locales/<locale>/messages.json` files (`en`, `zh_CN`, `zh_TW`, `ja`, `ko`, `es`, `fr`, `de`, `pt_BR`, `ru`, `it`, `vi`, `th`, `ar`, `id`, `tr`, `pl`, `nl`, `uk`, `cs`, `sv`, `ro`, `hu`, `el`, `he`, `fa`, `hi`, `bn`, `ms`, `da`, `fi`, `nb`, `sk`, `bg`, `hr`, `ca`), with placeholder parity and zero English stuffing.
   - Run `node scripts/verify-i18n.mjs` before any commit or release zip build.

2. **Permanent Copy Compliance Redlines & 100% Free-Forever Rule (Hard Lock ②)**
   - Follow [docs/COPY-COMPLIANCE-REDLINES.md](docs/COPY-COMPLIANCE-REDLINES.md) strictly on every edit to docs, store listing copy, UI, JS, locales, test fixtures, and store PNGs.
   - PhotoDew (`photodew.com`, `photodew-agent`, `photodew-chrome-extension`) is permanently 100% free forever — never add paid plans, `Pro` tiers, subscriptions, pricing, license keys, paywalls, or entitlement copy.
   - Never add anti-AI/deterministic claims, login-gated/intranet/session-preservation claims, CORS/cross-origin jargon, internal browser URL schemes, or technical handoff jargon in user-facing copy.
   - Keep legal entity (`Beijing Chaoshuang Technology Co., Ltd.`), Haidian registered address, `support@utteria.com`, `https://photodew.com/terms`, and `https://photodew.com/privacy` aligned verbatim.
   - Run `node scripts/check-copy-compliance.mjs` before any commit or release zip build.

3. **Chrome Web Store Permission & Release Zip Hygiene**
   - Never add `http://localhost/*`, `http://127.0.0.1/*`, or `<all_urls>` to `host_permissions` or `content_scripts.matches`.
   - Zero server uploads: all image handoffs stay strictly local via `chrome.storage.session` + same-origin `window.postMessage`.
   - Never include `docs/`, `store-assets/`, `scripts/`, `test/`, or `node_modules/` in Chrome Web Store release zips (`bash scripts/build-zip.sh`).
