// Google Docs and Slides are not text fields: the text is drawn by the page itself, and typing goes to a hidden iframe
// far off screen. The usual listener (attach.ts) sees nothing there, because the page handles every key itself and
// cancels it, so no `input` event follows. Here we listen to that iframe from the page around it, and read the caret
// from the element the page draws as its caret.
//
// Sheets edits cells in a normal contenteditable, which attach.ts covers. Only cutting and pasting whole cells is
// handled here: no text field is open then, so the effect goes to the selected cell.
//
// None of this is a public API: if Google renames these classes, the effects handled here stop, nothing else breaks.

import type { Engine } from '../core/engine';
import type { Caret, KeyKind, Recipes } from '../core/presets';

const INPUT_FRAME = 'iframe.docs-texteventtarget-iframe';
/** The user's caret: in Slides the drawn bar itself, in Docs a wrapper around it. */
const CARET = '.docs-text-ui-cursor-blink';

/** Frames to wait for the page to move its caret after a key (typing takes 1, pasting 2 or more). */
const MAX_FRAMES = 6;

/** True inside the hidden iframe. Effects drawn there would be invisible, and sounds would play twice. */
export function isGoogleDocsInputFrame(): boolean {
  try {
    return !!window.frameElement?.matches(INPUT_FRAME);
  } catch {
    return false;
  }
}

/** The caret, or null when it is not showing: blinked off, text is selected, view-only, or no text is being edited. */
function shownCaret(): Caret | null {
  for (const n of document.querySelectorAll(CARET)) {
    if (n.querySelector('.kix-cursor-name')?.textContent) continue; // a labelled caret is someone else's
    const el = n.querySelector('.kix-cursor-caret') ?? n;
    const r = el.getBoundingClientRect();
    if (r.height && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
      return { x: r.left, top: r.top, bottom: r.bottom };
    }
  }
  return null;
}

/** Sheets: the selected cell, or null when there is none or its text is being edited (attach.ts handles that). */
function selectedCell(e: Event): Caret | null {
  const editor = (e.target as Element | null)?.closest?.('#waffle-rich-text-editor');
  if (!editor || editor.getBoundingClientRect().bottom > 0) return null; // parked far above the page until it is used
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const side of document.querySelectorAll('.active-cell-border')) {
    const r = side.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    left = Math.min(left, r.left);
    right = Math.max(right, r.right);
    top = Math.min(top, r.top);
    bottom = Math.max(bottom, r.bottom);
  }
  return left < right ? { x: (left + right) / 2, top, bottom } : null;
}

export function attachGoogleDocs(engine: Engine, recipes: Recipes): void {
  for (const kind of ['cut', 'paste'] as const) {
    document.addEventListener(
      kind,
      (e) => {
        if (!engine.enabled || !e.isTrusted) return;
        const c = selectedCell(e);
        if (c) recipes.keystroke(c, kind);
      },
      true,
    );
  }

  /** Play once the page has moved its caret. An edit always turns the caret on, so a hidden one means nothing was typed. */
  const play = (kind: KeyKind) => {
    const before = shownCaret();
    let frames = 0;
    const look = () => {
      if (!engine.enabled) return;
      const c = shownCaret();
      const moved = c && (!before || c.x !== before.x || c.top !== before.top);
      // some edits leave the caret where it was (Delete, right-aligned text): settle for that after a few frames
      if (!moved && ++frames < MAX_FRAMES) requestAnimationFrame(look);
      else if (c) recipes.keystroke(c, kind);
    };
    requestAnimationFrame(look);
  };

  const listen = (d: Document) => {
    const on = <K extends keyof DocumentEventMap>(type: K, kindOf: (e: DocumentEventMap[K]) => KeyKind | null) =>
      d.addEventListener(
        type,
        (e) => {
          if (!engine.enabled || !e.isTrusted) return;
          const kind = kindOf(e);
          if (kind) play(kind);
        },
        true,
      );

    // keypress only fires for keys that type a character, so shortcuts and arrows are already left out
    on('keypress', (e) => (e.key === 'Enter' || e.ctrlKey !== e.altKey || e.metaKey ? null : 'type'));
    on('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return null; // the IME's key, not the document's
      if (e.key === 'Backspace' || e.key === 'Delete') return 'delete';
      return e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey ? 'enter' : null;
    });
    // text being composed with an IME does reach the iframe as input
    on('input', (e) => ((e as InputEvent).inputType === 'insertCompositionText' ? 'type' : null));
    on('paste', () => 'paste');
    // the iframe has a selection exactly when the document does; without one there is nothing to cut
    on('cut', () => (d.getSelection()?.isCollapsed === false ? 'cut' : null));
  };

  // The page creates the iframe while it loads, and may replace its document. Look for it for a while, and again
  // whenever focus leaves this window, which is what happens when the iframe takes it.
  const known = new WeakSet<Document>();
  const find = () => {
    const d = document.querySelector<HTMLIFrameElement>(INPUT_FRAME)?.contentDocument;
    if (!d || known.has(d)) return;
    known.add(d);
    listen(d);
  };
  find();
  let tries = 0;
  const timer = setInterval(() => {
    find();
    if (++tries >= 30) clearInterval(timer);
  }, 1000);
  addEventListener('blur', find);
}
