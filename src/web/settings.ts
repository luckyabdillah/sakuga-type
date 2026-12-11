// Settings live in chrome.storage.local (works unchanged in Firefox MV3).
// When there is no extension runtime (the plain demo page), defaults are used.

import { isIntensity, isTheme, isWordRate, type Intensity, type Theme, type WordRate } from '../core/tune';

export interface Settings {
  enabled: boolean;
  /** hostnames where effects are turned off */
  disabledHosts: string[];
  intensity: Intensity;
  theme: Theme;
  /** the Japanese sound-effect words */
  words: boolean;
  wordRate: WordRate;
  /** sound effects: off unless the user turns them on */
  sound: boolean;
  /** a soft click on every key (only with sound on) */
  ticks: boolean;
  /** 0..1 */
  volume: number;
}

export const DEFAULTS: Settings = {
  enabled: true,
  disabledHosts: [],
  intensity: 'normal',
  theme: 'lavender',
  words: true,
  wordRate: 'sometimes',
  sound: false,
  ticks: false,
  volume: 0.6,
};

/** Stored settings may come from an older version or be hand-edited: fill gaps and drop unknown values. */
function normalize(raw: Partial<Settings> | undefined): Settings {
  const s = { ...DEFAULTS, ...raw };
  return {
    enabled: s.enabled !== false,
    disabledHosts: Array.isArray(s.disabledHosts) ? s.disabledHosts.filter((h) => typeof h === 'string') : [],
    intensity: isIntensity(s.intensity) ? s.intensity : DEFAULTS.intensity,
    theme: isTheme(s.theme) ? s.theme : DEFAULTS.theme,
    words: s.words !== false,
    wordRate: isWordRate(s.wordRate) ? s.wordRate : DEFAULTS.wordRate,
    sound: s.sound === true,
    ticks: s.ticks === true,
    volume: typeof s.volume === 'number' && s.volume >= 0 && s.volume <= 1 ? s.volume : DEFAULTS.volume,
  };
}

const KEY = 'settings';

const store = (): chrome.storage.LocalStorageArea | null =>
  typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null;

export async function loadSettings(): Promise<Settings> {
  const s = store();
  if (!s) return normalize(undefined);
  const got = await s.get(KEY);
  return normalize(got[KEY] as Partial<Settings> | undefined);
}

export async function saveSettings(next: Settings): Promise<void> {
  await store()?.set({ [KEY]: next });
}

export function onSettingsChanged(cb: (s: Settings) => void): void {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) cb(normalize(changes[KEY].newValue as Partial<Settings> | undefined));
  });
}

/** Hostname that settings apply to. Inside an iframe, use the top page's host when we can learn it. */
export function settingsHost(): string {
  if (window.top === window) return location.hostname;
  try {
    const top = location.ancestorOrigins?.[location.ancestorOrigins.length - 1];
    if (top) return new URL(top).hostname;
  } catch {
    /* fall through */
  }
  return location.hostname;
}

export const isActive = (s: Settings, host: string) => s.enabled && !s.disabledHosts.includes(host);
