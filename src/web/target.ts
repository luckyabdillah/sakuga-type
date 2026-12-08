// Decide whether an event came from a text field we should decorate, and where its caret is.

import type { Caret } from '../core/presets';
import { caretInEditable, caretInField } from './caret';

// Text-like <input> types. `password` is deliberately absent: no per-key effects on secrets.
const TEXT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'number', '']);

export type Field =
  | { kind: 'field'; el: HTMLInputElement | HTMLTextAreaElement }
  | { kind: 'editable'; el: HTMLElement };

/** The real origin of an event, even when it came from inside an open shadow root. */
function origin(e: Event): Element | null {
  const t = (e.composedPath?.()[0] ?? e.target) as unknown;
  return t instanceof Element ? t : null;
}

export function resolveField(e: Event): Field | null {
  const t = origin(e);
  if (!t) return null;

  if (t instanceof HTMLInputElement) {
    if (!TEXT_TYPES.has(t.type) || t.disabled || t.readOnly) return null;
    return { kind: 'field', el: t };
  }
  if (t instanceof HTMLTextAreaElement) {
    if (t.disabled || t.readOnly) return null;
    return { kind: 'field', el: t };
  }
  if (t instanceof HTMLElement && t.isContentEditable) {
    return { kind: 'editable', el: t };
  }
  return null;
}

export function caretOf(f: Field): Caret | null {
  try {
    return f.kind === 'field' ? caretInField(f.el) : caretInEditable(f.el);
  } catch {
    return null;
  }
}
