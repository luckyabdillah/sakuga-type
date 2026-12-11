// Content script: listens for typing anywhere on the page and plays the effects.

import { Engine } from '../core/engine';
import { createFx, setTheme } from '../core/fx';
import { sakugaRecipes, type RecipeOptions } from '../core/presets';
import { attach } from './attach';
import { DEFAULTS, isActive, loadSettings, onSettingsChanged, settingsHost, type Settings } from './settings';

(() => {
  // guard against double injection (e.g. extension reload)
  const w = window as unknown as { __sakugaType?: boolean };
  if (w.__sakugaType) return;
  w.__sakugaType = true;

  // The Sakuga Type website runs the very same effects itself (its demo). Stay out of its way to avoid doubled effects.
  if (document.querySelector('meta[name="sakuga-type-site"]')) return;

  const engine = new Engine();
  const opts: RecipeOptions = {};
  const recipes = sakugaRecipes(createFx(engine), opts);
  const host = settingsHost();

  const apply = (s: Settings) => {
    engine.enabled = isActive(s, host);
    opts.intensity = s.intensity;
    opts.words = s.words;
    opts.wordRate = s.wordRate;
    setTheme(s.theme);
    if (!engine.enabled) engine.clear();
  };
  apply(DEFAULTS);
  loadSettings().then(apply).catch(() => {});
  onSettingsChanged(apply);

  attach(engine, recipes);
})();
