// Wires typing events on a document to the effects. Shared by the extension's content script and the landing page demo,
// so the demo is literally the same code that runs in the extension.

import type { Engine } from '../core/engine';
import type { KeyKind, Recipes } from '../core/presets';
import { caretOf, resolveField, type Field } from './target';

function kindOf(inputType: string): KeyKind {
  if (inputType === 'deleteByCut') return 'cut';
  if (inputType.startsWith('delete')) return 'delete';
  if (inputType === 'insertParagraph' || inputType === 'insertLineBreak') return 'enter';
  if (inputType.startsWith('insertFromPaste') || inputType === 'insertFromDrop') return 'paste';
  return 'type';
}

const lengthOf = (f: Field) => (f.kind === 'field' ? f.el.value.length : (f.el.textContent ?? '').length);

/** How long after Enter we look at the field to decide whether the text was sent. */
const SEND_CHECK_MS = 150;

export function attach(engine: Engine, recipes: Recipes): void {
  // Enter that was not a new line: { field, token } until SEND_CHECK_MS has passed or a new line came in.
  let pending: { el: Element; token: object } | null = null;

  // Capture phase on document: runs before page handlers, and sees events from inside shadow roots via composedPath().
  document.addEventListener(
    'input',
    (e) => {
      if (!engine.enabled || !e.isTrusted) return; // ignore scripted input events
      const f = resolveField(e);
      if (!f) return;
      const kind = kindOf((e as InputEvent).inputType ?? '');
      if (kind === 'enter' && pending?.el === f.el) pending = null; // Enter made a new line: not a send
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

  // Sending: Enter (or Ctrl/Cmd+Enter) in a field that does not insert a new line. Pages handle that themselves, so
  // we only watch the outcome. It counts as sent when the field is a one-line input, or when a multi-line field was
  // emptied (a chat composer clears itself) or taken away. An editor that adds the new line by script without an
  // input event (some do) keeps its text, so it is not mistaken for a send.
  document.addEventListener(
    'keydown',
    (e) => {
      if (!engine.enabled || !e.isTrusted || e.key !== 'Enter') return;
      if (e.shiftKey || e.altKey || e.isComposing || e.repeat || e.keyCode === 229) return; // 229: IME is composing
      const f = resolveField(e);
      if (!f) return;
      const before = lengthOf(f);
      if (before === 0) return; // nothing to send
      const c = caretOf(f); // measured now: the field may be cleared or gone in a moment
      if (!c) return;
      const token = {};
      pending = { el: f.el, token };
      setTimeout(() => {
        if (pending?.token !== token) return;
        pending = null;
        if (!engine.enabled) return;
        const oneLine = f.el instanceof HTMLInputElement;
        const after = f.el.isConnected ? lengthOf(f) : 0;
        if (oneLine || after <= before / 2) recipes.send(c);
      }, SEND_CHECK_MS);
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
