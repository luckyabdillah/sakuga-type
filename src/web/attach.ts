// Wires typing events on a document to the effects. Shared by the extension's content script and the landing page demo,
// so the demo is literally the same code that runs in the extension.

import type { Engine } from '../core/engine';
import type { KeyKind, Recipes } from '../core/presets';
import { caretOf, resolveField } from './target';

export function attach(engine: Engine, recipes: Recipes): void {
  // Capture phase on document: runs before page handlers, and sees events from inside shadow roots via composedPath().
  document.addEventListener(
    'input',
    (e) => {
      if (!engine.enabled || !e.isTrusted) return; // ignore scripted input events
      const f = resolveField(e);
      if (!f) return;
      const type = (e as InputEvent).inputType ?? '';
      const kind: KeyKind = type.startsWith('delete')
        ? 'delete'
        : type === 'insertParagraph' || type === 'insertLineBreak'
          ? 'enter'
          : 'type';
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
}
