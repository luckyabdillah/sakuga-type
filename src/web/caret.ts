// Where is the caret? All results are viewport coordinates, as the top and bottom of the caret's line.

import type { Caret } from '../core/presets';

// Style props copied onto the mirror so text wraps exactly like in the real field.
// (width is handled separately: it must exclude the scrollbar.)
const MIRROR_PROPS = [
  'direction', 'overflowX', 'overflowY',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'fontSizeAdjust', 'lineHeight', 'fontFamily',
  'textAlign', 'textTransform', 'textIndent', 'textDecoration', 'letterSpacing', 'wordSpacing', 'tabSize',
  'wordBreak', 'overflowWrap',
] as const;

/** <input> / <textarea>: mirror-div technique (same idea as the `textarea-caret` library). */
export function caretInField(el: HTMLInputElement | HTMLTextAreaElement): Caret | null {
  const isInput = el instanceof HTMLInputElement;
  let pos: number | null = null;
  try {
    pos = el.selectionStart; // null (or throws on old engines) for type=email/number
  } catch {
    pos = null;
  }
  const value = el.value;
  const index = pos ?? value.length;

  const cs = getComputedStyle(el);
  const bl = parseFloat(cs.borderLeftWidth) || 0;
  const br = parseFloat(cs.borderRightWidth) || 0;
  const bt = parseFloat(cs.borderTopWidth) || 0;

  const div = document.createElement('div');
  const s = div.style as unknown as Record<string, string>;
  for (const p of MIRROR_PROPS) s[p] = (cs as unknown as Record<string, string>)[p];

  // The mirror has no scrollbar, so make it exactly as wide as the real text area: border-box width minus the
  // scrollbar. Without this, long textareas (which grow a scrollbar) wrap differently and the caret drifts.
  const scrollbar = Math.max(0, el.offsetWidth - el.clientWidth - bl - br);
  s.boxSizing = 'border-box';
  s.width = `${el.offsetWidth - scrollbar}px`;
  s.position = 'fixed';
  s.left = '-99999px';
  s.top = '0';
  s.visibility = 'hidden';
  s.pointerEvents = 'none';
  s.overflow = 'hidden';
  s.whiteSpace = isInput ? 'pre' : 'pre-wrap';
  s.wordWrap = 'break-word';
  if (isInput) s.height = `${el.offsetHeight}px`;

  div.textContent = value.slice(0, index);
  const span = document.createElement('span');
  span.textContent = value.slice(index) || '.'; // the span must have a box even at the end of the text
  div.append(span);
  document.documentElement.append(div);

  try {
    const rect = el.getBoundingClientRect();
    // offsetWidth/Height are layout sizes; getBoundingClientRect includes CSS transforms. Convert between the two.
    const sx = el.offsetWidth ? rect.width / el.offsetWidth : 1;
    const sy = el.offsetHeight ? rect.height / el.offsetHeight : 1;
    const h = span.offsetHeight || parseFloat(cs.fontSize) * 1.2 || 16;

    const lx = bl + span.offsetLeft - el.scrollLeft;
    // single-line inputs center their text vertically; textareas flow from the top
    const ly = isInput ? bt + (el.clientHeight - h) / 2 : bt + span.offsetTop - el.scrollTop;

    const x = Math.min(Math.max(rect.left + lx * sx, rect.left), rect.right);
    const top = Math.min(Math.max(rect.top + ly * sy, rect.top), rect.bottom - h * sy);
    return { x, top, bottom: top + h * sy };
  } finally {
    div.remove();
  }
}

/** contenteditable (and anything with role=textbox that is really editable): use the Selection range. */
export function caretInEditable(host: HTMLElement): Caret | null {
  const sel = host.ownerDocument.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0).cloneRange();
  range.collapse(false);

  const r = range.getClientRects()[0] ?? range.getBoundingClientRect();
  if (r && (r.width || r.height)) return { x: r.left, top: r.top, bottom: r.bottom };

  // Empty line / start of a block: collapsed ranges have no rect there. Fall back to the node's own box.
  const node = range.startContainer;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return null;
  const b = el.getBoundingClientRect();
  if (!b.width && !b.height) return null;
  const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3 || 18;
  return { x: b.left, top: b.top, bottom: b.top + Math.min(b.height, lh) };
}
