const DEFAULT_ORIGIN = 'https://photodew.com';
const ALLOWED_ORIGINS = new Set(['https://photodew.com', 'https://beta.photodew.com']);

function applyI18n() {
  const rtl = ['ar', 'he', 'fa'].includes((chrome.i18n?.getUILanguage?.() || '').split('-')[0].toLowerCase());
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const msg = key && chrome.i18n?.getMessage?.(key);
    if (msg) el.textContent = msg;
  });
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

  document.getElementById('capture-btn')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'photodew:capture-active-tab' }, () => {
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
