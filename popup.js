const DEFAULT_ORIGIN = 'https://photodew.com';

async function init() {
  const { targetOrigin } = await chrome.storage.sync.get({
    targetOrigin: DEFAULT_ORIGIN,
  });
  const origin = String(targetOrigin || DEFAULT_ORIGIN).replace(/\/+$/, '');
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
