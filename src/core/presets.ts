// What happens on a keystroke / on focus. Kept separate from the effects so each platform renderer
// (canvas for browsers, decorations for VS Code) can reuse the same "recipe".

import { Combo } from './combo';
import { WORD_NAMES, type Fx, type WordStyle } from './fx';
import { rnd } from './math';
import { WORD_RATE_FACTOR, type Intensity, type WordRate } from './tune';
import { WORDS } from './words';

/** Caret line in viewport coordinates: x of the caret, top and bottom of the line it sits on. */
export interface Caret {
  x: number;
  top: number;
  bottom: number;
}

export type KeyKind = 'type' | 'delete' | 'enter' | 'paste' | 'cut';

export interface Recipes {
  keystroke(c: Caret, kind: KeyKind): void;
  /** Enter sent the text somewhere (a chat message, a search) instead of starting a new line */
  send(c: Caret): void;
  /** a field got focus; (x, y) is the top-right corner of the field */
  focus(x: number, y: number): void;
}

const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

export interface RecipeOptions {
  /** how much happens per keystroke. Default 'normal'. */
  intensity?: Intensity;
  /** how often a word shows up, relative to the intensity. Default 'sometimes'. */
  wordRate?: WordRate;
  /** show the Japanese words at all. Default true. */
  words?: boolean;
  /** width of the area effects are drawn in, px. Default: the window (innerWidth). */
  viewWidth?: () => number;
  /** called with a word's name when it would sound (also when the word itself is not shown), and 'tick' per key */
  sound?: (name: string) => void;
}

/**
 * What each intensity does. `normal` is the sakuga-vfx input as ported in stage 1; `soft` keeps the same look
 * with less of everything: smaller dust, rare glints, no chips, fewer and smaller words, no impact star on Enter.
 */
const LEVELS: Record<Intensity, {
  dust: number;
  kira: number;
  shards: number;
  wordEvery: [number, number];
  minGap: number;
  wordSize: [number, number];
  enterBurst: boolean;
  /** size of the bigger, one-off moments (paste, cut, skid, send) */
  moment: number;
  /** per combo tier: extra dust size, extra chance of a glint, extra chance of chips */
  heat: [number, number, number];
}> = {
  normal: { dust: 1, kira: 0.3, shards: 0.25, wordEvery: [9, 15], minGap: 1400, wordSize: [46, 60], enterBurst: true, moment: 1, heat: [0.18, 0.15, 0.12] },
  soft: { dust: 0.75, kira: 0.1, shards: 0, wordEvery: [20, 32], minGap: 3500, wordSize: [40, 48], enterBurst: false, moment: 0.8, heat: [0, 0.05, 0] },
};

/** Moments are things the user did on purpose, so their word may come sooner after another word than usual. */
const MOMENT_GAP = 600;
/** Backspace held down: this many deletes in a row, each within REPEAT_MS of the last, is a skid. */
const SKID_AFTER = 7;
const REPEAT_MS = 110;

/**
 * Everything is thrown *up and away* from the line being typed, so the text you just wrote stays readable:
 *  - small effects start at the top edge of the caret line and rise
 *  - lettering floats above-right of the caret, never on the line
 *  - near the top of the viewport (no room above) the lettering goes below the line instead
 *
 * `opts` is read on every keystroke, so a caller can change it while running (settings, the website playground).
 */
export function sakugaRecipes(fx: Fx, opts: RecipeOptions = {}): Recipes {
  const lv = () => LEVELS[opts.intensity ?? 'normal'] ?? LEVELS.normal;
  const rate = () => WORD_RATE_FACTOR[opts.wordRate ?? 'sometimes'] ?? 1;
  const every = (): [number, number] => {
    const [a, b] = lv().wordEvery;
    return [Math.max(2, Math.round(a * rate())), Math.max(3, Math.round(b * rate()))];
  };
  const gapOk = () => performance.now() - lastWord > lv().minGap * rate();
  let sinceWord = 0;
  let nextAt = rnd(every()[0], every()[1]);
  let lastWord = 0;
  let lastDelete = 0;
  let deletes = 0;
  const combo = new Combo(() => opts.intensity ?? 'normal');

  /** `always`: show it even right after another word (only the Words setting can stop it) */
  const say = (name: string) => opts.sound?.(name);
  /** `sound`: what it sounds like, when that is not the word itself */
  const momentWord = (c: Caret, name: string, size: number, always = false, sound = name) => {
    if (opts.words !== false && (always || performance.now() - lastWord > MOMENT_GAP)) word(c, name, size, 'hollow', 0.75, sound);
    else say(sound); // a moment always sounds, even when its word is skipped
  };

  function word(c: Caret, name: string, size: number, style: WordStyle, life: number, sound = name) {
    const d = WORDS[name];
    const h = d ? (size * d[1]) / d[0] : size * 0.56; // most words are ~520x290, カタカタ is nearly square
    const vw = opts.viewWidth ? opts.viewWidth() : innerWidth;
    const x = Math.min(Math.max(c.x + size * 0.45 + 6, size / 2 + 6), vw - size / 2 - 6);
    const above = c.top - h / 2 - 8;
    const y = above > h / 2 + 4 ? above : c.bottom + h / 2 + 8;
    fx.sfx(name, x, y, { size, rot: rnd(-0.16, 0.12), life, style });
    say(sound);
    lastWord = performance.now();
    sinceWord = 0;
    nextAt = rnd(every()[0], every()[1]);
  }

  /** A combo milestone: カタカタ once the run warms up, ドドド!! (with an impact) when it is flying. */
  function milestone(c: Caret, name: 'katakata' | 'dododo') {
    const L = lv();
    if (name === 'dododo' && L.enterBurst) fx.burst(c.x, c.top - 8, { r: 20, spikes: 12, life: 0.32 });
    else fx.ticks(c.x, c.top - 2, { dir: -Math.PI / 2, n: 3, r: 5, len: 14, fan: 0.5, life: 0.4 });
    momentWord(c, name, (name === 'katakata' ? 56 : 64) * L.moment);
  }

  return {
    keystroke(c, kind) {
      const L = lv();
      // Enter, paste and cut are part of the same run of typing: they keep a combo alive without adding to it
      if (kind === 'enter' || kind === 'paste' || kind === 'cut') combo.keep(performance.now());

      if (kind === 'enter') {
        if (L.enterBurst) {
          fx.burst(c.x, c.top - 6, { r: 22, spikes: 11, life: 0.3 });
          if (opts.words !== false) word(c, 'don', 58, 'hollow', 0.8);
          else say('don');
        } else {
          fx.ticks(c.x, c.top - 2, { dir: -Math.PI / 2, n: 3, r: 4, len: 11, fan: 0.5, life: 0.35 });
          if (opts.words !== false && gapOk()) word(c, 'don', L.wordSize[1], 'hollow', 0.7);
          else say('don');
        }
        return;
      }

      if (kind === 'paste') {
        // a chunk of text lands at once: a small impact and バシッ
        if (L.enterBurst) fx.burst(c.x, c.top - 8, { r: 16, spikes: 9, life: 0.28 });
        else fx.kira(c.x, c.top - 12, { r: 8, life: 0.45 });
        fx.puff(c.x, c.top - 1, { size: 4.5 * L.dust, n: 3, vy: -30, life: 0.45 });
        momentWord(c, 'bashi', 54 * L.moment, false, 'pon'); // バシッ on screen, a pop in the ear
        return;
      }
      if (kind === 'cut') {
        // a blade sweeps up through the air above the line (its lowest point stays above the text)
        fx.seamSlash(c.x, c.top - 28, 96 * L.moment, { scale: 0.42 * L.moment, life: 0.24 });
        momentWord(c, 'shu', 50 * L.moment, true); // a cut always gets its シュッ
        return;
      }

      const now = performance.now();
      say('tick');
      if (kind === 'delete') combo.keep(now);
      const step = kind === 'delete' ? { tier: combo.tier(), milestone: null } : combo.hit(now);
      const heat = step.tier; // 0, 1 or 2: the faster the run, the hotter the effects

      // dust: from the top of the line, rising
      const dust = L.dust * (1 + L.heat[0] * heat);
      fx.puff(c.x, c.top - 1, { size: rnd(3.5, 5) * dust, n: 2, vy: -26 * dust, vx: rnd(-8, 8), life: 0.4 });
      if (kind === 'delete') {
        deletes = now - lastDelete < REPEAT_MS ? deletes + 1 : 1;
        lastDelete = now;
        if (deletes === SKID_AFTER) {
          // Backspace held: the caret is sliding left, so the dust is left behind it, on the right, over the
          // text that was just deleted. Once per hold.
          fx.brakeDust(c.x + 6, c.top - 16, { dir: -1, scale: 0.5 * L.moment, life: 0.5 });
          momentWord(c, 'kyu', 48 * L.moment);
        }
        return;
      }

      if (step.milestone) {
        milestone(c, step.milestone);
        return;
      }

      if (Math.random() < L.kira + L.heat[1] * heat) fx.kira(c.x + rnd(-6, 14), c.top - rnd(10, 20), { r: rnd(5, 8), life: 0.5 });
      if (Math.random() < L.shards + L.heat[2] * heat) {
        // chips fly up and are gone before they can fall back across the line
        fx.shards(c.x, c.top - 2, { n: 2, speed: 120, size: 2.6, life: 0.3, dir: -Math.PI / 2, arc: 1.2, grav: 700 });
      }

      if (opts.words === false) return;
      sinceWord++;
      if (sinceWord >= Math.min(nextAt, every()[1]) && gapOk()) {
        word(c, pick(WORD_NAMES), rnd(L.wordSize[0], L.wordSize[1]), Math.random() < 0.5 ? 'hollow' : 'dotted', 0.8);
      }
    },
    send(c) {
      const L = lv();
      // the message takes off: a smoke ring rises from where the caret was, ドーン
      if (L.enterBurst) fx.burst(c.x, c.top - 6, { r: 18, spikes: 11, life: 0.28 });
      fx.smokeRing(c.x, c.top - 4, { r: 16, scale: 0.62 * L.moment, life: 0.8 });
      momentWord(c, 'doon', 62 * L.moment);
    },
    focus(x, y) {
      const soft = opts.intensity === 'soft';
      fx.ticks(x - 6, y - 4, { dir: -1.05, n: soft ? 2 : 3, r: 5, len: soft ? 12 : 17, fan: 0.36, life: 0.5 });
    },
  };
}
