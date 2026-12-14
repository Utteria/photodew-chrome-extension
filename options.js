const DEFAULT_ORIGIN = 'https://photodew.com';

async function load() {
  const { targetOrigin } = await chrome.storage.sync.get({
    targetOrigin: DEFAULT_ORIGIN,
  });
  const select = document.getElementById('env-select');
  if (select) select.value = targetOrigin || DEFAULT_ORIGIN;
}

document.getElementById('save-btn')?.addEventListener('click', async () => {
  const select = document.getElementById('env-select');
  const status = document.getElementById('status');
  const value = select?.value || DEFAULT_ORIGIN;
  await chrome.storage.sync.set({ targetOrigin: value });
  if (status) {
    status.textContent = 'Saved.';
    setTimeout(() => {
      status.textContent = '';
    }, 1800);
  }
});

void load();
