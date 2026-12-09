// What happens on a keystroke / on focus. Kept separate from the effects so each platform renderer
// (canvas for browsers, decorations for VS Code) can reuse the same "recipe".

import { WORD_NAMES, type Fx, type WordStyle } from './fx';
import { rnd } from './math';

/** Caret line in viewport coordinates: x of the caret, top and bottom of the line it sits on. */
export interface Caret {
  x: number;
  top: number;
  bottom: number;
}

export type KeyKind = 'type' | 'delete' | 'enter';

export interface Recipes {
  keystroke(c: Caret, kind: KeyKind): void;
  /** a field got focus; (x, y) is the top-right corner of the field */
  focus(x: number, y: number): void;
}

const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

export interface RecipeOptions {
  /** a word shows up after this many keystrokes (random in [min, max]). Default [9, 15]. */
  wordEvery?: [number, number];
  /** never two words closer than this, ms. Default 1400. */
  minGap?: number;
  /** show the Japanese words at all. Default true. */
  words?: boolean;
}

/**
 * Everything is thrown *up and away* from the line being typed, so the text you just wrote stays readable:
 *  - small effects start at the top edge of the caret line and rise
 *  - lettering floats above-right of the caret, never on the line
 *  - near the top of the viewport (no room above) the lettering goes below the line instead
 *
 * `opts` is read on every keystroke, so a caller can change it while running (the website playground does).
 */
export function sakugaRecipes(fx: Fx, opts: RecipeOptions = {}): Recipes {
  const every = () => opts.wordEvery ?? [9, 15];
  let sinceWord = 0;
  let nextAt = rnd(every()[0], every()[1]);
  let lastWord = 0;

  function word(c: Caret, name: string, size: number, style: WordStyle, life: number) {
    const h = size * 0.56; // lettering is ~520x290
    const x = Math.min(Math.max(c.x + size * 0.45 + 6, size / 2 + 6), innerWidth - size / 2 - 6);
    const above = c.top - h / 2 - 8;
    const y = above > h / 2 + 4 ? above : c.bottom + h / 2 + 8;
    fx.sfx(name, x, y, { size, rot: rnd(-0.16, 0.12), life, style });
    lastWord = performance.now();
    sinceWord = 0;
    nextAt = rnd(every()[0], every()[1]);
  }

  return {
    keystroke(c, kind) {
      if (kind === 'enter') {
        fx.burst(c.x, c.top - 6, { r: 22, spikes: 11, life: 0.3 });
        if (opts.words !== false) word(c, 'don', 58, 'hollow', 0.8);
        return;
      }

      // dust: from the top of the line, rising
      fx.puff(c.x, c.top - 1, { size: rnd(3.5, 5), n: 2, vy: -26, vx: rnd(-8, 8), life: 0.4 });
      if (kind === 'delete') return;

      if (Math.random() < 0.3) fx.kira(c.x + rnd(-6, 14), c.top - rnd(10, 20), { r: rnd(5, 8), life: 0.5 });
      if (Math.random() < 0.25) {
        // chips fly up and are gone before they can fall back across the line
        fx.shards(c.x, c.top - 2, { n: 2, speed: 120, size: 2.6, life: 0.3, dir: -Math.PI / 2, arc: 1.2, grav: 700 });
      }

      if (opts.words === false) return;
      sinceWord++;
      if (sinceWord >= Math.min(nextAt, every()[1]) && performance.now() - lastWord > (opts.minGap ?? 1400)) {
        word(c, pick(WORD_NAMES), rnd(46, 60), Math.random() < 0.5 ? 'hollow' : 'dotted', 0.8);
      }
    },
    focus(x, y) {
      fx.ticks(x - 6, y - 4, { dir: -1.05, n: 3, r: 5, len: 17, fan: 0.36, life: 0.5 });
    },
  };
}
