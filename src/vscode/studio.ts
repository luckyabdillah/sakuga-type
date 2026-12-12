// The browser's effects and recipes, running in VS Code's extension host. Everything a recipe draws for one keystroke
// is recorded and comes out as one animated SVG sprite (see canvas-svg.ts). No `vscode` import: runs in plain Node.

import { createFx, type BakedWord } from '../core/fx';
import { sakugaRecipes, type RecipeOptions, type Recipes } from '../core/presets';
import { WORDS } from '../core/words';
import { installPath2D, renderEffects, type Effect, type Sprite, type WordImage } from './canvas-svg';

/** a cap like the browser engine's, so a flood of edits can never build a huge image */
const MAX_EFFECTS = 60;

const n2 = (v: number) => String(Math.round(v * 100) / 100);

/** Lettering as SVG, the same recipe as bake() in fx.ts: a thick outline, then the fill or the screentone dots. */
const wordCache = new Map<string, WordImage>();
function bakeSvg(name: string, fill: string, edge: string, dots: boolean): BakedWord | null {
  const key = `${name}|${fill}|${edge}|${dots}`;
  const hit = wordCache.get(key);
  if (hit) return hit;
  const d = WORDS[name];
  if (!d) return null;
  const [w, h, path] = d;
  const pad = 24;
  const e = w * 0.035;
  const img: WordImage = {
    word: name,
    width: w + pad * 2,
    height: h + pad * 2,
    pad,
    body: (id) => {
      const pat =
        `<pattern id="${id}p" width="22" height="44" patternUnits="userSpaceOnUse"><rect width="22" height="44" fill="#fff"/>` +
        [[0, 0], [22, 0], [0, 44], [22, 44], [11, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.2" fill="${edge}"/>`).join('') +
        `</pattern>`;
      return (
        (dots ? pat : '') +
        `<path d="${path}" fill="${edge}" stroke="${edge}" stroke-width="${n2(e * 2)}" stroke-linejoin="round"/>` +
        `<path d="${path}" fill="${dots ? `url(#${id}p)` : fill}"/>`
      );
    },
  };
  wordCache.set(key, img);
  return img;
}

export interface Studio {
  recipes: Recipes;
  /** everything drawn since the last call, as one sprite (null if nothing was drawn) */
  take(): Sprite | null;
}

export function createStudio(opts: RecipeOptions): Studio {
  installPath2D();
  let pending: Effect[] = [];
  const fx = createFx(
    {
      add: (life, draw) => {
        if (pending.length < MAX_EFFECTS) pending.push({ life, draw });
      },
    },
    { bake: bakeSvg },
  );
  return {
    recipes: sakugaRecipes(fx, opts),
    take() {
      const s = renderEffects(pending);
      pending = [];
      return s;
    },
  };
}
