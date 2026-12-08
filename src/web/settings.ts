// Settings live in chrome.storage.local (works unchanged in Firefox MV3).
// When there is no extension runtime (the plain demo page), defaults are used.

export interface Settings {
  enabled: boolean;
  /** hostnames where effects are turned off */
  disabledHosts: string[];
}

export const DEFAULTS: Settings = { enabled: true, disabledHosts: [] };

const KEY = 'settings';

const store = (): chrome.storage.LocalStorageArea | null =>
  typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null;

export async function loadSettings(): Promise<Settings> {
  const s = store();
  if (!s) return { ...DEFAULTS };
  const got = await s.get(KEY);
  return { ...DEFAULTS, ...(got[KEY] as Partial<Settings> | undefined) };
}

export async function saveSettings(next: Settings): Promise<void> {
  await store()?.set({ [KEY]: next });
}

export function onSettingsChanged(cb: (s: Settings) => void): void {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) cb({ ...DEFAULTS, ...(changes[KEY].newValue as Partial<Settings>) });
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
