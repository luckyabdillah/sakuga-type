// Content script: listens for typing anywhere on the page and plays the effects.

import { Engine } from '../core/engine';
import { createFx } from '../core/fx';
import { sakugaRecipes, type KeyKind } from '../core/presets';
import { caretOf, resolveField } from './target';
import { DEFAULTS, isActive, loadSettings, onSettingsChanged, settingsHost, type Settings } from './settings';

(() => {
  // guard against double injection (e.g. extension reload)
  const w = window as unknown as { __sakugaType?: boolean };
  if (w.__sakugaType) return;
  w.__sakugaType = true;


  const engine = new Engine();
  const recipes = sakugaRecipes(createFx(engine));
  const host = settingsHost();

  const apply = (s: Settings) => {
    engine.enabled = isActive(s, host);
    if (!engine.enabled) engine.clear();
  };
  apply(DEFAULTS);
  loadSettings().then(apply).catch(() => {});
  onSettingsChanged(apply);

  // Capture phase on document: runs before page handlers, and sees events from inside shadow roots via composedPath().
  document.addEventListener(
    'input',
    (e) => {
      if (!engine.enabled || !e.isTrusted) return; // ignore scripted input events
      const f = resolveField(e);
      if (!f) return;
      const type = (e as InputEvent).inputType ?? '';
      const kind: KeyKind = type.startsWith('delete') ? 'delete' : type === 'insertParagraph' || type === 'insertLineBreak' ? 'enter' : 'type';
      // Measure on the next frame: by then the browser has scrolled the caret into view and rich editors have re-rendered,
      // so the position is where the caret really is (measuring inside the event lags behind in long textareas).
      requestAnimationFrame(() => {
        if (!engine.enabled) return;
        const c = caretOf(f);
        if (c) recipes.keystroke(c, kind);
      });
    },
    true,
  );

  document.addEventListener(
    'focusin',
    (e) => {
      if (!engine.enabled) return;
      const f = resolveField(e);
      if (!f || f.kind !== 'field') return; // rich editors can be page-sized: no corner ticks there
      const r = f.el.getBoundingClientRect();
      recipes.focus(r.right, r.top);
    },
    true,
  );
})();
