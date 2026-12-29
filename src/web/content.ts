// Content script: listens for typing anywhere on the page and plays the effects.

import { Engine } from '../core/engine';
import { createFx, setTheme } from '../core/fx';
import { sakugaRecipes, type RecipeOptions } from '../core/presets';
import { Sound } from '../core/sound';
import { attach } from './attach';
import { attachGoogleDocs, isGoogleDocsInputFrame } from './google-docs';
import { DEFAULTS, isActive, loadSettings, onSettingsChanged, settingsHost, type Settings } from './settings';

(() => {
  // guard against double injection (e.g. extension reload)
  const w = window as unknown as { __sakugaType?: boolean };
  if (w.__sakugaType) return;
  w.__sakugaType = true;

  // The Sakuga Type website runs the very same effects itself (its demo). Stay out of its way to avoid doubled effects.
  if (document.querySelector('meta[name="sakuga-type-site"]')) return;

  // Typing in Google Docs and Slides is handled from the page around this frame.
  if (isGoogleDocsInputFrame()) return;

  const engine = new Engine();
  // Sound needs a key press first (browser autoplay rules); recipes only run on typing, so that always holds.
  const sound = new Sound();
  let ticks = false;
  const opts: RecipeOptions = {
    sound: (name) => {
      if (name !== 'tick' || ticks) sound.play(name);
    },
  };
  const recipes = sakugaRecipes(createFx(engine), opts);
  const host = settingsHost();

  const apply = (s: Settings) => {
    engine.enabled = isActive(s, host);
    opts.intensity = s.intensity;
    opts.words = s.words;
    opts.wordRate = s.wordRate;
    setTheme(s.theme);
    sound.enabled = s.sound;
    sound.volume = s.volume;
    ticks = s.ticks;
    if (!engine.enabled) engine.clear();
  };
  apply(DEFAULTS);
  loadSettings().then(apply).catch(() => {});
  onSettingsChanged(apply);

  attach(engine, recipes);
  if (location.hostname === 'docs.google.com') attachGoogleDocs(engine, recipes);
})();
