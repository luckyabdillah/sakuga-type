import { isActive, loadSettings, saveSettings, type Settings } from './settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function currentHost(): Promise<string | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const u = new URL(tab?.url ?? '');
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.hostname : null;
  } catch {
    return null;
  }
}

async function main() {
  const settings: Settings = await loadSettings();
  const host = await currentHost();

  const all = $<HTMLInputElement>('all');
  const site = $<HTMLInputElement>('site');
  const siteRow = $('site-row');
  const hostEl = $('host');

  const render = () => {
    all.checked = settings.enabled;
    if (host) {
      hostEl.textContent = host;
      site.checked = !settings.disabledHosts.includes(host);
      site.disabled = !settings.enabled;
      siteRow.classList.toggle('locked', site.disabled);
    } else {
      siteRow.hidden = true;
    }
    document.body.classList.toggle('off', !host ? !settings.enabled : !isActive(settings, host));
  };

  all.addEventListener('change', async () => {
    settings.enabled = all.checked;
    await saveSettings(settings);
    render();
  });
  site.addEventListener('change', async () => {
    if (!host) return;
    const rest = settings.disabledHosts.filter((h) => h !== host);
    settings.disabledHosts = site.checked ? rest : [...rest, host];
    await saveSettings(settings);
    render();
  });

  render();
}

main();
