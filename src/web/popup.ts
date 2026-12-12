import { Sound } from '../core/sound';
import { isIntensity, isTheme, isWordRate } from '../core/tune';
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
  const words = $<HTMLInputElement>('words');
  const rateRow = $<HTMLFieldSetElement>('rate-row');
  const soundBox = $<HTMLInputElement>('sound');
  const soundOpts = $<HTMLFieldSetElement>('sound-opts');
  const ticks = $<HTMLInputElement>('ticks');
  const volume = $<HTMLInputElement>('volume');
  // the popup plays a short pop when sound is turned on or the volume is set, so the level can be judged here
  const preview = new Sound();
  const pop = () => {
    preview.volume = settings.volume;
    preview.play('pon', true);
  };
  const radios = (name: string) => [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)];

  const render = () => {
    all.checked = settings.enabled;
    if (host) {
      hostEl.textContent = host;
      site.checked = !settings.disabledHosts.includes(host);
      site.disabled = !settings.enabled;
      siteRow.classList.toggle('locked', site.disabled);
    } else {
      // tabs like chrome://, the new tab page or file:// have no site to switch, and effects never run there
      hostEl.textContent = 'Not available on this page';
      site.checked = false;
      site.disabled = true;
      siteRow.classList.add('locked');
    }
    for (const r of radios('intensity')) r.checked = r.value === settings.intensity;
    for (const r of radios('theme')) r.checked = r.value === settings.theme;
    words.checked = settings.words;
    for (const r of radios('rate')) r.checked = r.value === settings.wordRate;
    rateRow.disabled = !settings.words;
    soundBox.checked = settings.sound;
    ticks.checked = settings.ticks;
    volume.value = String(Math.round(settings.volume * 100));
    soundOpts.disabled = !settings.sound;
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

  for (const r of radios('intensity')) {
    r.addEventListener('change', async () => {
      if (r.checked && isIntensity(r.value)) settings.intensity = r.value;
      await saveSettings(settings);
    });
  }
  for (const r of radios('theme')) {
    r.addEventListener('change', async () => {
      if (r.checked && isTheme(r.value)) settings.theme = r.value;
      await saveSettings(settings);
    });
  }
  words.addEventListener('change', async () => {
    settings.words = words.checked;
    await saveSettings(settings);
    render();
  });
  for (const r of radios('rate')) {
    r.addEventListener('change', async () => {
      if (r.checked && isWordRate(r.value)) settings.wordRate = r.value;
      await saveSettings(settings);
    });
  }

  soundBox.addEventListener('change', async () => {
    settings.sound = soundBox.checked;
    if (settings.sound) pop();
    await saveSettings(settings);
    render();
  });
  ticks.addEventListener('change', async () => {
    settings.ticks = ticks.checked;
    await saveSettings(settings);
  });
  volume.addEventListener('change', async () => {
    settings.volume = Number(volume.value) / 100;
    pop();
    await saveSettings(settings);
  });

  render();
}

main();
