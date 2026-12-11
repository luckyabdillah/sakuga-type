// User-facing knobs shared by every target (browser, website, VS Code).
// The palettes follow sakuga-vfx v2 (MIT, finktheartist): "Classic Paper" is our lavender, "Manga Ink" is ink.

export type Intensity = 'soft' | 'normal';
export type Theme = 'lavender' | 'ink';
/** how often a word pops up, relative to what the intensity does by itself ('sometimes') */
export type WordRate = 'rare' | 'sometimes' | 'often';

export const INTENSITIES: readonly Intensity[] = ['soft', 'normal'];
export const THEMES: readonly Theme[] = ['lavender', 'ink'];
export const WORD_RATES: readonly WordRate[] = ['rare', 'sometimes', 'often'];
/** word rate as a factor on the keystrokes between words and on the shortest time between them */
export const WORD_RATE_FACTOR: Record<WordRate, number> = { rare: 1.7, sometimes: 1, often: 0.45 };

export interface Palette {
  /** light side of every shape */
  fill: string;
  /** shadow tone */
  shade: string;
  /** outline */
  line: string;
  /** pink needles, wedges and glints */
  accent: string;
  /** lettering edge */
  ink: string;
}

export const PALETTES: Record<Theme, Palette> = {
  lavender: { fill: '#ffffff', shade: '#b8b3ff', line: '#5a4fd8', accent: '#ff5fa8', ink: '#1d1a4a' },
  ink: { fill: '#ffffff', shade: '#cfd2dc', line: '#181822', accent: '#ff5fa8', ink: '#111118' },
};

export const isIntensity = (v: unknown): v is Intensity => INTENSITIES.includes(v as Intensity);
export const isTheme = (v: unknown): v is Theme => THEMES.includes(v as Theme);
export const isWordRate = (v: unknown): v is WordRate => WORD_RATES.includes(v as WordRate);
