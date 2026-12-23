# PhotoDew Copy Compliance Redlines Constitution (`photodew-chrome-extension`)

This document codifies the permanent compliance redlines governing all user-facing copy, store listings, legal disclosures, extension UI, localized strings (`_locales/*/messages.json`), public test fixtures, and Chrome Web Store visual assets in `photodew-chrome-extension`.

## Immutable Legal & Business Truths

- **Developer & Operator**: `Beijing Chaoshuang Technology Co., Ltd.` (北京超爽科技有限公司)
- **Registered Address**: `Room 801, Tower B, 8/F, Building 1, No. 28 Xinxi Road, Haidian District, Beijing, 100085, China`
- **Unified Verified Support & Privacy Email**: `support@utteria.com` (never use non-role `@utteria.com` addresses anywhere in code, docs, locales, or test fixtures)
- **Main Site Legal URLs**:
  - Terms of Service: `https://photodew.com/terms`
  - Privacy Policy: `https://photodew.com/privacy` (MUST be used as the Chrome Web Store Privacy Policy URL)
- **Permanent 100% Free Forever**: Both this Chrome extension and `photodew.com` are permanently 100% free forever — there is no `Pro` tier, no paid plans, no subscriptions, no entitlement wall, no paid ad removal, and no account required.
- **Product Positioning**: Right-click any image on the page you are viewing (or capture the visible page) and open it directly in the local `photodew.com` layer editor, without uploading images or forwarding image links to any server.

## Permanent Copy Redlines

1. **No Anti-AI / Deterministic Positioning Claims**: Never claim or imply anti-AI positioning, generative-AI disclaimers, or deterministic guarantees in store copy, README, UI, locales, or visual assets.
2. **No Login-Gated / Intranet / Session-Preservation Claims**: Never advertise reading login-gated, private, or intranet images, or preserving login sessions, and never use sensitive fixture names (`intranet`, `private-photo`, `cookie-img`, etc.) in public tests.
3. **No CORS / Cross-Origin Jargon**: Never use CORS or cross-origin jargon (English or localized across all 36 locales) in user-facing copy, store listing, docs, or error messages. Use plain, actionable user guidance instead.
4. **Honest Temporary Local Storage Disclosure**: Never claim "zero storage" while using `chrome.storage.session`. Disclose honestly that zero user data is collected or transmitted to external servers, and that at the moment the user clicks Edit, the selected image is held temporarily in browser session memory (`chrome.storage.session`) strictly to pass it to the PhotoDew tab and is deleted immediately upon editor acknowledgment (maximum retention 2 minutes).
5. **User Copyright & Responsible Use Reminder**: Explicitly remind users in store listing, README, and privacy docs to use the extension only on images they own or have legal permission/rights to edit, respecting source website copyright and terms of service.
6. **Transparent Large-Image Resize Metadata**: When `fitPayloadWithinQuota` compresses with lossy WebP or downscales (`scale < 1`), attach `resized: true`, `originalWidth`, and `originalHeight` to the local handoff payload metadata (and omit them when unmodified).
7. **De-Jargonized User Interface Across All 36 Locales**:
   - Popup pill: `Local & Private` (translated natively across all 36 locales; never byte-count upload badges).
   - Options page: no top open-source/license pill (keep source link in footer only); use plain `PhotoDew version`, `Standard (photodew.com)`, and `Preview (beta.photodew.com)` labels; localize `<title>` via `data-i18n`.
   - Error notices: plain, actionable guidance without internal browser URL schemes or internal handoff-limit jargon.
8. **RTL & `lang` Completeness**: Set `document.documentElement.lang` and `dir` in `popup.js` and `options.js`, and automatically apply `dir="rtl"`, dir-aware/logical side margins, and comfortable line-height (`1.65`) in page toasts/notices (`showPageErrorToast`, `showNotice`) for `ar`, `he`, and `fa`.
9. **Visual Store Asset Hygiene**: All Chrome Web Store PNGs (`1280x800`, `1400x560`, `440x280`) must be visually inspected and contain zero forbidden claims or internal implementation jargon.
10. **Permanent Free-Forever & Zero Paid/Pro Language**: Never introduce paid tiers, `Pro` references, subscriptions, pricing, license keys, paywalls, free trials, or entitlement activation copy (English or localized across all 35 non-English locales). Only the 3 real open-source font names (`Be Vietnam Pro`, `Crimson Pro`, `Source Code Pro`) and the exact verbatim free-forever legal negation disclosure are allowlisted.
11. **Dual CI Hard Locks & Release Zip Hygiene**:
    - **Hard Lock ① (`node scripts/verify-i18n.mjs`)**: Enforces 36-locale zero missing/extra keys, placeholder parity, and anti-English-stuffing.
    - **Hard Lock ② (`node scripts/check-copy-compliance.mjs`)**: Enforces zero forbidden English + 35-locale words (including the paid/`Pro`/subscription/entitlement family), blocks non-role `@utteria.com` addresses (`non-role-utteria-email`), and verifies required KYB/legal truths.
    - Both hard locks MUST run in `npm test`, `.github/workflows/ci.yml`, `.github/workflows/release.yml`, and `scripts/build-zip.sh`.
    - `docs/`, `store-assets/`, `scripts/`, `test/`, `node_modules/`, and repo metadata MUST be strictly excluded from Chrome Web Store release zips.
