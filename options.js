const DEFAULT_ORIGIN = 'https://photodew.com';
const ALLOWED_ORIGINS = new Set(['https://photodew.com', 'https://beta.photodew.com']);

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

async function load() {
  applyI18n();
  const { targetOrigin } = await chrome.storage.sync.get({
    targetOrigin: DEFAULT_ORIGIN,
  });
  const select = document.getElementById('env-select');
  const val = ALLOWED_ORIGINS.has(targetOrigin) ? targetOrigin : DEFAULT_ORIGIN;
  if (select) select.value = val;
}

document.getElementById('save-btn')?.addEventListener('click', async () => {
  const select = document.getElementById('env-select');
  const status = document.getElementById('status');
  const raw = select?.value || DEFAULT_ORIGIN;
  const value = ALLOWED_ORIGINS.has(raw) ? raw : DEFAULT_ORIGIN;
  await chrome.storage.sync.set({ targetOrigin: value });
  if (status) {
    status.textContent = chrome.i18n?.getMessage?.('optionsSaved') || 'Saved.';
    setTimeout(() => {
      status.textContent = '';
    }, 1800);
  }
});

void load();
