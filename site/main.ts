// Landing page script. The playground runs the extension's own effect code; the corner art is drawn from the real lettering paths.

import { Engine } from '../src/core/engine';
import { createFx, setTheme } from '../src/core/fx';
import { sakugaRecipes, type RecipeOptions } from '../src/core/presets';
import { Sound } from '../src/core/sound';
import { isIntensity, isTheme, isWordRate } from '../src/core/tune';
import { WORDS } from '../src/core/words';
import { attach } from '../src/web/attach';

// ───────── playground ─────────
// Same engine, same recipes, same event wiring as the extension. The options object is read live, so the controls just edit it.
const sound = new Sound();
let ticks = false;
const opts: RecipeOptions = {
  wordRate: 'often', // the playground shows off a little
  words: true,
  sound: (name) => {
    if (name !== 'tick' || ticks) sound.play(name);
  },
};
const engine = new Engine();
attach(engine, sakugaRecipes(createFx(engine), opts));

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;

const fx = $<HTMLInputElement>('opt-fx');
const words = $<HTMLInputElement>('opt-words');
fx?.addEventListener('change', () => {
  engine.enabled = fx.checked;
  if (!fx.checked) engine.clear();
});
words?.addEventListener('change', () => {
  opts.words = words.checked;
});
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="freq"]')) {
  r.addEventListener('change', () => {
    if (r.checked && isWordRate(r.value)) opts.wordRate = r.value;
  });
}
// sound (prototype: only here, not in the extension yet)
const soundBox = $<HTMLInputElement>('opt-sound');
const ticksBox = $<HTMLInputElement>('opt-ticks');
const vol = $<HTMLInputElement>('opt-vol');
soundBox?.addEventListener('change', () => {
  sound.enabled = soundBox.checked;
  if (sound.enabled) sound.unlock(); // still inside the tap: on iOS that is when audio may start
});
ticksBox?.addEventListener('change', () => {
  ticks = ticksBox.checked;
});
vol?.addEventListener('input', () => {
  sound.volume = Number(vol.value) / 100;
});
// the hero's main button follows the visitor's browser; everything else (Edge, Brave...) can use the Chrome listing
const getBrowser = $<HTMLAnchorElement>('get-browser');
if (getBrowser && /Firefox|FxiOS/.test(navigator.userAgent)) {
  getBrowser.href = 'https://addons.mozilla.org/en-US/firefox/addon/sakuga-type/';
  getBrowser.textContent = 'Add to Firefox';
}

// iOS mutes web audio in Silent Mode (iPadOS reports itself as a Mac, but a Mac has no touch screen)
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const iosTip = $('ios-tip');
if (iosTip) iosTip.hidden = !ios;
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-sound]')) {
  b.addEventListener('click', () => sound.play(b.dataset.sound ?? '', true));
}

for (const r of document.querySelectorAll<HTMLInputElement>('input[name="strength"]')) {
  r.addEventListener('change', () => {
    if (r.checked && isIntensity(r.value)) opts.intensity = r.value;
  });
}
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="look"]')) {
  r.addEventListener('change', () => {
    if (r.checked && isTheme(r.value)) setTheme(r.value);
  });
}


// tabs (arrow keys move between tabs, as in the ARIA tabs pattern)
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const fieldOf = (panel: HTMLElement) => panel.querySelector<HTMLElement>('input, textarea, [contenteditable]');
function select(tab: HTMLButtonElement, focusField: boolean) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    const panel = $(t.getAttribute('aria-controls') ?? '');
    if (panel) panel.hidden = !on;
    if (on && focusField && panel) fieldOf(panel)?.focus();
  }
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => select(t, true));
  t.addEventListener('keydown', (e) => {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    const to = tabs[(next + tabs.length) % tabs.length];
    to.focus();
    select(to, false);
  });
});

// ───────── corner art ─────────
const NS = 'http://www.w3.org/2000/svg';
const INK = '#1d1a4a';
const PINK = '#ff5fa8';
const SOFT = '#b8b3ff';
const LINE = '#5a4fd8';

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

/** a word as an inline SVG: ink outline, white or screentone fill. Positioned by percentages inside the art box. */
function lettering(name: string, o: { left: number; top: number; width: number; rot: number; dots?: boolean }): SVGSVGElement | null {
  const d = WORDS[name];
  if (!d) return null;
  const [w, h, path] = d;
  const edge = w * 0.035;
  const svg = el('svg', { viewBox: `${-edge} ${-edge} ${w + edge * 2} ${h + edge * 2}` });
  Object.assign(svg.style, { left: `${o.left}%`, top: `${o.top}%`, width: `${o.width}%`, transform: `rotate(${o.rot}deg)` });

  let fill = '#fff';
  if (o.dots) {
    const id = `dots-${name}`;
    const pat = el('pattern', { id, width: 22, height: 44, patternUnits: 'userSpaceOnUse' });
    pat.append(el('rect', { width: 22, height: 44, fill: '#fff' }));
    for (const [x, y] of [[0, 0], [22, 0], [0, 44], [22, 44], [11, 22]]) pat.append(el('circle', { cx: x, cy: y, r: 5.2, fill: INK }));
    const defs = el('defs');
    defs.append(pat);
    svg.append(defs);
    fill = `url(#${id})`;
  }
  svg.append(
    el('path', { d: path, fill: INK, stroke: INK, 'stroke-width': edge * 2, 'stroke-linejoin': 'round' }),
    el('path', { d: path, fill }),
  );
  return svg;
}

/** a spiked impact star behind the lettering, as in sakuga-vfx's burst */
function burst(o: { left: number; top: number; size: number }): SVGSVGElement {
  const spikes = 13;
  const star = (R: number, inner: number, turn: number) =>
    Array.from({ length: spikes * 2 }, (_, i) => {
      const a = turn + (i / (spikes * 2)) * Math.PI * 2;
      const r = i % 2 ? R * inner : R;
      return `${(100 + Math.cos(a) * r).toFixed(1)},${(100 + Math.sin(a) * r).toFixed(1)}`;
    }).join(' ');
  const svg = el('svg', { viewBox: '0 0 200 200' });
  Object.assign(svg.style, { left: `${o.left}%`, top: `${o.top}%`, width: `${o.size}%` });
  svg.append(
    el('polygon', { points: star(98, 0.55, 0.1), fill: PINK }),
    el('polygon', { points: star(82, 0.55, 0.3), fill: SOFT, stroke: LINE, 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    el('polygon', { points: star(64, 0.52, 0), fill: '#fff', stroke: LINE, 'stroke-width': 2.4, 'stroke-linejoin': 'round' }),
  );
  return svg;
}

const art = $('art');
if (art) {
  for (const p of [burst({ left: 0, top: 0, size: 100 }), lettering('pon', { left: 8, top: 30, width: 86, rot: -8 })]) if (p) art.append(p);
}
