// Shows a sprite next to the caret by attaching it to a decoration, then removes it when its animation is over.
//
// Each sprite is an SVG image on the decoration's `after` pseudo-element. A little CSS is appended through
// `textDecoration` (a widely used trick, e.g. by "Power Mode") to take the image out of the text flow
// (position:absolute) so it never shifts the code and never receives the mouse.

import * as vscode from 'vscode';
import type { Sprite } from './svg';

const MAX_LIVE = 18;

export interface Placement {
  /** pixel height of one editor line */
  lineHeight: number;
  /** put the sprite above the line (default) or below it when there is no room above */
  above: boolean;
  /** horizontal shift from the caret in px; negative = left. Sprites are centred on the caret by default. */
  dx?: number;
  /** extra distance in px away from the line (above: further up, below: further down) */
  away?: number;
}

export class Spawner implements vscode.Disposable {
  private live = new Set<{ type: vscode.TextEditorDecorationType; timer: ReturnType<typeof setTimeout> }>();

  spawn(editor: vscode.TextEditor, at: vscode.Position, sprite: Sprite, p: Placement): void {
    if (this.live.size >= MAX_LIVE) return;

    const uri = vscode.Uri.parse(`data:image/svg+xml;base64,${Buffer.from(sprite.svg).toString('base64')}`);
    const away = p.away ?? 0;
    const top = p.above ? -sprite.h - 1 - away : p.lineHeight + 1 + away;
    const dx = p.dx ?? -sprite.w / 2;

    const type = vscode.window.createTextEditorDecorationType({
      // an empty range that does not grow when the user keeps typing next to it: the effect stays where it was born
      rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
      after: {
        contentIconPath: uri,
        width: `${sprite.w}px`,
        height: `${sprite.h}px`,
        margin: `0 0 0 ${dx}px`,
        textDecoration: `none; position:absolute; display:inline-block; top:${top}px; pointer-events:none; z-index:5`,
      },
    });
    editor.setDecorations(type, [new vscode.Range(at, at)]);

    const entry = {
      type,
      timer: setTimeout(() => {
        type.dispose();
        this.live.delete(entry);
      }, sprite.life + 150),
    };
    this.live.add(entry);
  }

  clear(): void {
    for (const e of this.live) {
      clearTimeout(e.timer);
      e.type.dispose();
    }
    this.live.clear();
  }

  dispose(): void {
    this.clear();
  }
}
