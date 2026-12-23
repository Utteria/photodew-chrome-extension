const DEFAULT_ORIGIN = 'https://photodew.com';
const ALLOWED_ORIGINS = new Set(['https://photodew.com', 'https://beta.photodew.com']);

const ERROR_CODE_KEYS = {
  IMAGE_TOO_LARGE: 'errorImageTooLarge',
  STORAGE_QUOTA_EXCEEDED: 'errorImageTooLarge',
  CAPTURE_RESTRICTED: 'errorCaptureRestricted',
  NO_ACTIVE_TAB: 'errorCaptureRestricted',
  IMAGE_TAINTED: 'errorImageTainted',
};

const ERROR_FALLBACKS = {
  errorImageTooLarge:
    'This image is too large to send directly from the webpage. Save the image to your computer first, then drag it into PhotoDew.',
  errorCaptureRestricted:
    'The browser does not allow capturing system or store pages. Please try again on a regular webpage.',
  errorImageTainted:
    'This website restricts reading this image directly. Save the image to your computer first, then drag it into PhotoDew.',
  errorCaptureFailed: 'Could not capture the image locally. Please try again.',
};

function applyI18n() {
  const uiLang = String(chrome.i18n?.getUILanguage?.() || 'en').replace(/_/g, '-');
  const rtl = ['ar', 'he', 'fa'].includes(uiLang.split(/[-_]/)[0].toLowerCase());
  document.documentElement.lang = uiLang;
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const msg = key && chrome.i18n?.getMessage?.(key);
    if (msg) el.textContent = msg;
  });
}

function showError(errorCode) {
  const banner = document.getElementById('error-banner');
  if (!banner) return;
  const key = ERROR_CODE_KEYS[errorCode] || 'errorCaptureFailed';
  banner.textContent = chrome.i18n?.getMessage?.(key) || ERROR_FALLBACKS[key] || ERROR_FALLBACKS.errorCaptureFailed;
  banner.hidden = false;
}

function clearError() {
  const banner = document.getElementById('error-banner');
  if (!banner) return;
  banner.textContent = '';
  banner.hidden = true;
}

async function init() {
  applyI18n();
  const { targetOrigin } = await chrome.storage.sync.get({
    targetOrigin: DEFAULT_ORIGIN,
  });
  const raw = String(targetOrigin || DEFAULT_ORIGIN).replace(/\/+$/, '');
  const origin = ALLOWED_ORIGINS.has(raw) ? raw : DEFAULT_ORIGIN;
  const label = document.getElementById('target-label');
  if (label) {
    try {
      label.textContent = new URL(origin).host;
    } catch {
      label.textContent = origin;
    }
  }

  const captureBtn = document.getElementById('capture-btn');
  captureBtn?.addEventListener('click', () => {
    clearError();
    captureBtn.disabled = true;
    chrome.runtime.sendMessage({ type: 'photodew:capture-active-tab' }, (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        captureBtn.disabled = false;
        showError(response?.errorCode);
        return;
      }
      window.close();
    });
  });

  document.getElementById('open-btn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: `${origin}/` });
    window.close();
  });

  document.getElementById('options-btn')?.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
}

void init();
