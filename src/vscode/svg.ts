// Animated SVG sprites for VS Code. No `vscode` import here, so this file can be rendered and checked in plain Node.
//
// VS Code cannot draw on a canvas over the editor, but a decoration can show an image, and an SVG shown as an image
// plays its own CSS animation. Each sprite is therefore a self-contained SVG that plays once when it is created
// (opacity goes to 0 at the end) and is removed by the caller after `life` ms.
// The look follows sakuga-vfx (MIT, finktheartist): same palettes, same lettering, same shapes.

import { rnd } from '../core/math';
import { PALETTES, type Theme } from '../core/tune';
import { RANDOM_WORDS, WORDS } from '../core/words';

// The colours of the next sprites. Live bindings: setTheme() changes what every function below draws with.
export let INK = PALETTES.lavender.ink;
export let LINE = PALETTES.lavender.line;
export let PINK = PALETTES.lavender.accent;
export let SHADE = PALETTES.lavender.shade;

export function setTheme(theme: Theme): void {
  const p = PALETTES[theme] ?? PALETTES.lavender;
  INK = p.ink;
  LINE = p.line;
  PINK = p.accent;
  SHADE = p.shade;
}

export interface Sprite {
  svg: string;
  /** pixel size of the image */
  w: number;
  h: number;
  /** how long the animation runs, ms */
  life: number;
}

export type WordStyle = 'hollow' | 'dotted';
/** the words picked at random while typing */
export const WORD_NAMES: readonly string[] = RANDOM_WORDS;

const f = (n: number) => +n.toFixed(2);

function wrap(w: number, h: number, body: string, css: string, still: boolean): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `${still ? '' : `<style>${css}</style>`}${body}</svg>`
  );
}

/** `still` renders the peak pose without animation (used for the preview sheet and tests). */
export interface Opts {
  still?: boolean;
}

/** a little cloud: three lobes, outline, shadow tone, light side shifted up-left */
export function puff({ still = false, r = rnd(4.5, 6.5) }: Opts & { r?: number } = {}): Sprite {
  const w = 44;
  const h = 44;
  const lobes: [number, number, number][] = [
    [0, 0, r],
    [-r * 0.95, r * 0.25, r * 0.7],
    [r * 0.95, r * 0.15, r * 0.75],
  ];
  const cx = w / 2;
  const cy = h - 11;
  const circles = (fill: string, stroke: string, sw: number, dx = 0, dy = 0, k = 1) =>
    lobes
      .map(([x, y, rr]) => `<circle cx="${f(cx + x + dx)}" cy="${f(cy + y + dy)}" r="${f(rr * k)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`)
      .join('');
  const body =
    `<g class="a">` +
    circles(SHADE, LINE, 2.4) +
    circles('#fff', 'none', 0, -r * 0.18, -r * 0.26, 0.8) +
    `</g>`;
  const css =
    `.a{transform-box:fill-box;transform-origin:50% 100%;opacity:0;animation:p .45s cubic-bezier(.2,.7,.3,1) forwards}` +
    `@keyframes p{0%{opacity:0;transform:translateY(2px) scale(.2)}25%{opacity:1;transform:translateY(-3px) scale(1.12)}100%{opacity:0;transform:translateY(-16px) scale(.7)}}`;
  return { svg: wrap(w, h, body, css, still), w, h, life: 450 };
}

/** a glint: a four-pointed sparkle that opens and closes */
export function kira({ still = false, r = rnd(5, 8) }: Opts & { r?: number } = {}): Sprite {
  const w = 28;
  const h = 28;
  const c = w / 2;
  const q = r * 0.16;
  const d =
    `M${c} ${f(c - r)}Q${f(c + q)} ${f(c - q)} ${f(c + r * 0.7)} ${c}Q${f(c + q)} ${f(c + q)} ${c} ${f(c + r)}` +
    `Q${f(c - q)} ${f(c + q)} ${f(c - r * 0.7)} ${c}Q${f(c - q)} ${f(c - q)} ${c} ${f(c - r)}Z`;
  const body = `<g class="a"><path d="${d}" fill="#fff" stroke="${PINK}" stroke-width="1.8" stroke-linejoin="round"/></g>`;
  const css =
    `.a{transform-box:fill-box;transform-origin:50% 50%;opacity:0;animation:k .5s ease-in-out forwards}` +
    `@keyframes k{0%{opacity:0;transform:scale(0) rotate(0)}50%{opacity:1;transform:scale(1.15) rotate(25deg)}100%{opacity:0;transform:scale(0) rotate(50deg)}}`;
  return { svg: wrap(w, h, body, css, still), w, h, life: 500 };
}

/** a sound-effect word (katakana) landing a size too big, wobbling, then leaving */
export function word(
  name: string,
  { style = 'hollow', size = 52, rot = -8, still = false }: Opts & { style?: WordStyle; size?: number; rot?: number } = {},
): Sprite | null {
  const d = WORDS[name];
  if (!d) return null;
  const [ww, wh, path] = d;
  const k = size / ww;
  const edge = ww * 0.035; // outline thickness in path units, as in the original
  const pad = Math.ceil(edge * k) + 6;
  const w = Math.ceil(size + pad * 2);
  const h = Math.ceil(wh * k + pad * 2);

  const dots =
    `<pattern id="d" width="22" height="44" patternUnits="userSpaceOnUse"><rect width="22" height="44" fill="#fff"/>` +
    [[0, 0], [22, 0], [0, 44], [22, 44], [11, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.2" fill="${INK}"/>`).join('') +
    `</pattern>`;
  const fill = style === 'dotted' ? 'url(#d)' : '#fff';
  const body =
    `<defs>${style === 'dotted' ? dots : ''}</defs>` +
    `<g class="a"><g transform="translate(${pad} ${pad}) scale(${f(k * 1e3) / 1e3})">` +
    `<path d="${path}" fill="${INK}" stroke="${INK}" stroke-width="${f(edge * 2)}" stroke-linejoin="round"/>` +
    `<path d="${path}" fill="${fill}"/>` +
    `</g></g>`;
  const css =
    `.a{transform-box:fill-box;transform-origin:50% 50%;opacity:0;animation:w .8s cubic-bezier(.2,.8,.3,1) forwards}` +
    `@keyframes w{0%{opacity:0;transform:scale(.2) rotate(${rot - 6}deg)}20%{opacity:1;transform:scale(1.18) rotate(${rot}deg)}35%{transform:scale(.96) rotate(${rot + 2}deg)}` +
    `50%{transform:scale(1.02) rotate(${rot - 1}deg)}75%{opacity:1;transform:scale(1) rotate(${rot}deg)}100%{opacity:0;transform:scale(.88) translateY(-5px) rotate(${rot}deg)}}`;
  const still_ = still ? body.replace('class="a"', `class="a" transform="rotate(${rot} ${w / 2} ${h / 2})"`) : body;
  return { svg: wrap(w, h, still_, css, still), w, h, life: 800 };
}

/** the impact star used for Enter: pink needles, a lavender star, a white star */
export function burst({ still = false, r = 22 }: Opts & { r?: number } = {}): Sprite {
  const w = Math.ceil(r * 2 + 16);
  const h = w;
  const c = w / 2;
  const spikes = 11;
  const rot = rnd(Math.PI * 2);
  const star = (R: number, inner: number, turn: number) => {
    const pts: string[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = rot + turn + (i / (spikes * 2)) * Math.PI * 2;
      const rr = i % 2 ? R * inner : R;
      pts.push(`${f(c + Math.cos(a) * rr)},${f(c + Math.sin(a) * rr)}`);
    }
    return pts.join(' ');
  };
  const body =
    `<g class="a">` +
    `<polygon points="${star(r * 1.1, 0.5, 0)}" fill="${PINK}"/>` +
    `<polygon points="${star(r * 0.95, 0.5, 0.2)}" fill="${SHADE}" stroke="${LINE}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<polygon points="${star(r * 0.72, 0.5, 0)}" fill="#fff" stroke="${LINE}" stroke-width="1.2" stroke-linejoin="round"/>` +
    `</g>`;
  const css =
    `.a{transform-box:fill-box;transform-origin:50% 50%;opacity:0;animation:b .32s ease-out forwards}` +
    `@keyframes b{0%{opacity:0;transform:scale(.2)}35%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.2)}}`;
  return { svg: wrap(w, h, body, css, still), w, h, life: 320 };
}

// ───────── richer combos (one decoration each, so a busy keystroke is still a single image) ─────────

/** Mirror a sprite top-to-bottom so everything falls instead of rises (used on the first lines of the editor). */
const flip = (down: boolean, h: number, body: string) => (down ? `<g transform="translate(0 ${h}) scale(1 -1)">${body}</g>` : body);

function cloud(cx: number, cy: number, r: number, cls: string): string {
  const lobes: [number, number, number][] = [
    [0, 0, r],
    [-r * 0.95, r * 0.25, r * 0.7],
    [r * 0.95, r * 0.15, r * 0.75],
  ];
  const c = (fill: string, stroke: string, sw: number, dx = 0, dy = 0, k = 1) =>
    lobes
      .map(([x, y, rr]) => `<circle cx="${f(cx + x + dx)}" cy="${f(cy + y + dy)}" r="${f(rr * k)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`)
      .join('');
  return `<g class="${cls}">${c(SHADE, LINE, 2.2)}${c('#fff', 'none', 0, -r * 0.18, -r * 0.26, 0.8)}</g>`;
}

function kiraPath(cx: number, cy: number, r: number): string {
  const q = r * 0.16;
  return (
    `M${f(cx)} ${f(cy - r)}Q${f(cx + q)} ${f(cy - q)} ${f(cx + r * 0.7)} ${f(cy)}Q${f(cx + q)} ${f(cy + q)} ${f(cx)} ${f(cy + r)}` +
    `Q${f(cx - q)} ${f(cy + q)} ${f(cx - r * 0.7)} ${f(cy)}Q${f(cx - q)} ${f(cy - q)} ${f(cx)} ${f(cy - r)}Z`
  );
}

export interface DustOpts extends Opts {
  down?: boolean;
  /** crystal chips that fly out and fall back */
  shards?: boolean;
  /** sparkles */
  kira?: boolean;
}

/** Two clouds, optionally with flying crystal chips and sparkles. 56x50, anchored at the bottom centre. */
export function dust({ still = false, down = false, shards = false, kira: withKira = false }: DustOpts = {}): Sprite {
  const w = 56;
  const h = 50;
  const cx = w / 2;
  const by = h - 10;
  let css =
    `.pa,.pb,.kr{transform-box:fill-box;opacity:0}.pa,.pb{transform-origin:50% 100%}.kr{transform-origin:50% 50%}` +
    `.pa{animation:pa .5s cubic-bezier(.2,.7,.3,1) forwards}.pb{animation:pb .55s cubic-bezier(.2,.7,.3,1) .04s forwards}` +
    `@keyframes pa{0%{opacity:0;transform:translate(0,2px) scale(.2)}25%{opacity:1;transform:translate(-2px,-3px) scale(1.12)}100%{opacity:0;transform:translate(-8px,-17px) scale(.7)}}` +
    `@keyframes pb{0%{opacity:0;transform:translate(0,2px) scale(.2)}25%{opacity:1;transform:translate(2px,-4px) scale(1.12)}100%{opacity:0;transform:translate(9px,-22px) scale(.7)}}` +
    `.kr{animation:k .5s ease-in-out forwards}.k2{animation-delay:.08s}` +
    `@keyframes k{0%{opacity:0;transform:scale(0) rotate(0)}50%{opacity:1;transform:scale(1.15) rotate(25deg)}100%{opacity:0;transform:scale(0) rotate(50deg)}}`;

  let body = cloud(cx - 5, by, rnd(3.6, 5), 'pa') + cloud(cx + 6, by - 2, rnd(3, 4.2), 'pb');

  if (withKira) {
    const k = (x: number, y: number, r: number, cls: string) =>
      `<g class="kr ${cls}"><path d="${kiraPath(x, y, r)}" fill="#fff" stroke="${PINK}" stroke-width="1.7" stroke-linejoin="round"/></g>`;
    body += k(cx - 15, 14, rnd(4.5, 6), 'k1');
    if (Math.random() < 0.5) body += k(cx + 15, 9, rnd(3.5, 5), 'k2');
  }

  if (shards) {
    const pts = [[-1.4, 0.1], [-0.6, -0.7], [1.2, -0.45], [1.5, 0.15], [0.4, 0.75]];
    for (let i = 0; i < 3; i++) {
      const s = rnd(2.6, 3.6);
      const dx = rnd(-20, 20);
      const peak = rnd(24, 36);
      const spin = Math.round(rnd(-300, 300));
      const d = pts.map(([px, py], q) => `${q ? 'L' : 'M'}${f(cx + px * s * rnd(0.85, 1.15))} ${f(by - 4 + py * s * rnd(0.85, 1.15))}`).join('') + 'Z';
      body += `<g class="sx${i}"><g class="sy${i}"><path d="${d}" fill="#fff" stroke="${LINE}" stroke-width="1.1" stroke-linejoin="round"/></g></g>`;
      css +=
        `.sx${i}{animation:sx${i} .5s linear forwards}.sy${i}{transform-box:fill-box;transform-origin:50% 50%;animation:sy${i} .5s ease-out forwards}` +
        `@keyframes sx${i}{0%{opacity:0;transform:translateX(0)}8%{opacity:1}70%{opacity:1}100%{opacity:0;transform:translateX(${f(dx)}px)}}` +
        `@keyframes sy${i}{0%{transform:translateY(0) rotate(0)}40%{transform:translateY(${f(-peak)}px) rotate(${f(spin * 0.45)}deg);animation-timing-function:ease-in}100%{transform:translateY(${f(-peak * 0.15)}px) rotate(${spin}deg)}}`;
    }
  }

  return { svg: wrap(w, h, flip(down, h, body), css, still), w, h, life: 600 };
}

/** Pink wedges that fan out of a point and fly off it. 44x30, anchored at the bottom centre. */
export function ticks({ still = false, down = false }: Opts & { down?: boolean } = {}): Sprite {
  const w = 44;
  const h = 30;
  const wedge = (a: number) =>
    `<g transform="translate(${w / 2} ${h - 4}) rotate(${a})"><path class="t" d="M4 -1.7L14 0L4 1.7Z" fill="${PINK}" stroke="${PINK}" stroke-width=".8" stroke-linejoin="round"/></g>`;
  const body = [-114, -90, -66].map(wedge).join('');
  const css =
    `.t{opacity:0;animation:t .4s ease-out forwards}` +
    `@keyframes t{0%{opacity:0;transform:translateX(-2px)}25%{opacity:1}100%{opacity:0;transform:translateX(11px)}}`;
  return { svg: wrap(w, h, flip(down, h, body), css, still), w, h, life: 400 };
}
