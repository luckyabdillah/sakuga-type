// The effects: puff, shards, ticks, kira, burst and the lettering from the v1 input component,
// plus brakeDust, smokeRingWisp and seamSlash from the v2 core, scaled down for a line of text.
// Ported 1:1 from sakuga-vfx (MIT, finktheartist). The palette can be swapped at runtime (see setTheme).

import type { Ctx, Engine } from './engine';
import { TAU, Spring, clamp, lerp, rnd, out, inn, back } from './math';
import { PALETTES, type Palette, type Theme } from './tune';
import { RANDOM_WORDS, WORDS } from './words';

/** The live palette. Effects read it every frame, so a theme change also recolours what is on screen. */
export const P: Palette = { ...PALETTES.lavender };

export function setTheme(theme: Theme): void {
  Object.assign(P, PALETTES[theme] ?? PALETTES.lavender);
}

/** circles drawn as one shape: outline, shadow tone, then the light side slid up and to the left */
function blob(
  g: Ctx,
  cs: number[][],
  lw = 1.5,
  { lx = -1, arcs = false, deep = 1 }: { lx?: number; arcs?: boolean; deep?: number } = {},
): void {
  const u = new Path2D();
  for (const [x, y, r] of cs) {
    if (r > 0.3) {
      u.moveTo(x + r, y);
      u.arc(x, y, r, 0, TAU);
    }
  }
  g.save();
  g.lineWidth = lw * 2;
  g.strokeStyle = P.line;
  g.stroke(u);
  g.restore();

  g.save();
  g.clip(u);
  g.fillStyle = P.shade;
  g.fillRect(-1e4, -1e4, 2e4, 2e4);
  const r = cs[0] ? cs[0][2] : 8;
  g.save();
  g.translate(lx * r * 0.2 * deep, -r * 0.26 * deep);
  g.fillStyle = P.fill;
  g.fill(u);
  g.restore();
  if (arcs) {
    // the cumulus lines inside the cloud
    g.strokeStyle = P.line;
    g.lineWidth = lw * 0.75;
    g.beginPath();
    for (const [x, y, rr] of cs) {
      if (rr > 3) {
        g.moveTo(x + Math.cos(-2.7) * rr, y + Math.sin(-2.7) * rr);
        g.arc(x, y, rr, -2.7, -0.5);
      }
    }
    g.stroke();
  }
  g.restore();
}

function shape(g: Ctx, path: Path2D, lw = 1.5, off = 3, fill: string = P.fill): void {
  g.save();
  g.lineWidth = lw * 2;
  g.strokeStyle = P.line;
  g.stroke(path);
  g.restore();
  g.save();
  g.clip(path);
  g.fillStyle = P.shade;
  g.fillRect(-1e4, -1e4, 2e4, 2e4);
  g.translate(-off * 0.7, -off);
  g.fillStyle = fill;
  g.fill(path);
  g.restore();
}

export interface PuffOpts {
  n?: number;
  size?: number;
  vx?: number;
  vy?: number;
  life?: number;
  spread?: number;
}
export interface ShardsOpts {
  n?: number;
  speed?: number;
  size?: number;
  life?: number;
  dir?: number;
  arc?: number;
  grav?: number;
}
export interface TicksOpts {
  n?: number;
  r?: number;
  len?: number;
  dir?: number;
  life?: number;
  fan?: number;
}

// ───────── the lettering ─────────
// Words are baked once per word+colour onto a small canvas, so each one on screen costs one drawImage per frame.
const shapes = new Map<string, { w: number; h: number; p: Path2D }>();
const baked = new Map<string, HTMLCanvasElement>();

/** the words picked at random while typing */
export const WORD_NAMES: readonly string[] = RANDOM_WORDS;

function word(name: string) {
  let s = shapes.get(name);
  const d = WORDS[name];
  if (!s && d) {
    s = { w: d[0], h: d[1], p: new Path2D(d[2]) };
    shapes.set(name, s);
  }
  return s;
}

function bake(name: string, fc: string, oc: string, dots: boolean): HTMLCanvasElement | null {
  const key = name + fc + oc + dots;
  const hit = baked.get(key);
  if (hit) return hit;
  const s = word(name);
  if (!s) return null;
  const pad = 24;
  const e = s.w * 0.035;
  const c = document.createElement('canvas');
  c.width = s.w + pad * 2;
  c.height = s.h + pad * 2;
  const x = c.getContext('2d')!;
  x.translate(pad, pad);
  x.lineJoin = 'round';
  x.strokeStyle = x.fillStyle = oc;
  x.lineWidth = e * 2;
  x.stroke(s.p);
  x.fill(s.p);
  if (dots) {
    // screentone letters: dots in the outline colour on white
    const t = document.createElement('canvas');
    t.width = 22;
    t.height = 44;
    const y = t.getContext('2d')!;
    y.fillStyle = '#fff';
    y.fillRect(0, 0, 22, 44);
    y.fillStyle = oc;
    y.beginPath();
    for (const [px, py] of [[0, 0], [22, 0], [0, 44], [22, 44], [11, 22]]) {
      y.moveTo(px + 5.2, py);
      y.arc(px, py, 5.2, 0, TAU);
    }
    y.fill();
    x.fillStyle = x.createPattern(t, 'repeat')!;
  } else {
    x.fillStyle = fc;
  }
  x.fill(s.p);
  baked.set(key, c);
  return c;
}

/** two lettering styles: hollow (white with an ink edge) and dotted (screentone letters) */
export type WordStyle = 'hollow' | 'dotted' | 'ink';
// a function, not a table: the ink colour follows the theme (baked words are cached per colour)
const styleOf = (style: WordStyle): { col?: string; edge: string; dots?: boolean } =>
  style === 'dotted' ? { dots: true, edge: P.ink } : style === 'ink' ? { col: P.ink, edge: '#ffffff' } : { col: '#ffffff', edge: P.ink };

export interface SfxOpts {
  size?: number;
  rot?: number;
  life?: number;
  style?: WordStyle;
}
export interface KiraOpts {
  r?: number;
  life?: number;
}
export interface BurstOpts {
  r?: number;
  spikes?: number;
  life?: number;
}

/** A baked word: anything with a size that the context's drawImage accepts (a canvas in the browser). */
export type BakedWord = { width: number; height: number };

export interface FxHooks {
  /**
   * Paint a word once, for drawImage to draw on every frame. Default: a canvas (browser). VS Code draws effects as
   * SVG and passes its own. `fill` is the letter colour, `edge` the outline, `dots` screentone letters.
   */
  bake?: (name: string, fill: string, edge: string, dots: boolean) => BakedWord | null;
}

export function createFx(engine: Pick<Engine, 'add'>, hooks: FxHooks = {}) {
  const add = engine.add.bind(engine);
  const bakeWord = hooks.bake ?? bake;

  /** A word lands a size too big and wobbles while it stays. `size` is its width in px. */
  function sfx(name: string, x: number, y: number, { size = 64, rot = -0.14, life = 0.95, style = 'hollow' }: SfxOpts = {}) {
    const d = WORDS[name];
    const st = styleOf(style);
    const c = d && bakeWord(name, st.col ?? P.ink, st.edge, !!st.dots);
    if (!d || !c) return;
    const s = new Spring(0.2, 520, 17);
    s.to = 1;
    let lastT = 0;
    const k0 = size / d[0];
    add(life, (k, t, g) => {
      const sc = s.step(t - lastT) * (1 - inn(clamp((k - 0.86) / 0.14))) * k0;
      lastT = t;
      g.translate(x + Math.sin(t * 31) * 0.8, y + Math.cos(t * 27) * 0.8);
      g.rotate(rot + Math.sin(t * 6) * 0.03);
      g.drawImage(c as CanvasImageSource, (-c.width / 2) * sc, (-c.height / 2) * sc, c.width * sc, c.height * sc);
    });
  }

  /** a glint: a four-pointed sparkle that opens and closes */
  function kira(x: number, y: number, { r = 9, life = 0.6 }: KiraOpts = {}) {
    add(life, (k, t, g) => {
      const s = r * Math.sin(k * Math.PI) ** 0.6;
      const q = s * 0.16;
      const p = new Path2D();
      g.translate(x, y);
      g.rotate(Math.sin(t * 3) * 0.2);
      p.moveTo(0, -s);
      p.quadraticCurveTo(q, -q, s * 0.7, 0);
      p.quadraticCurveTo(q, q, 0, s);
      p.quadraticCurveTo(-q, q, -s * 0.7, 0);
      p.quadraticCurveTo(-q, -q, 0, -s);
      g.save();
      g.fillStyle = P.fill;
      g.fill(p);
      g.restore();
      g.strokeStyle = P.accent;
      g.lineWidth = 2;
      g.stroke(p);
    });
  }

  /** the impact: pink needles, a star in the shadow tone, and a white star on top */
  function burst(x: number, y: number, { r = 44, spikes = 13, life = 0.34 }: BurstOpts = {}) {
    const j = Array.from({ length: spikes * 2 }, (_, i) => (i % 2 ? rnd(0.34, 0.5) : rnd(0.75, 1.15)));
    const rot = rnd(TAU);
    const pins = Array.from({ length: 8 }, (_, i) => ({ a: (i / 8) * TAU + rnd(0.5), l: rnd(1.25, 1.75), w: rnd(0.03, 0.055) }));
    const star = (R: number, turn: number, inner = 1) => {
      const p = new Path2D();
      j.forEach((m, i) => {
        const a = rot + turn + (i / j.length) * TAU;
        const rr = R * (i % 2 ? m * inner : m);
        p[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      });
      p.closePath();
      return p;
    };
    add(life, (k, _t, g) => {
      const R = r * out(clamp(k / 0.3));
      const hollow = 1 + inn(clamp((k - 0.35) / 0.65)) * 1.3;
      const r0 = R * 0.6 * Math.min(1.9, hollow);
      g.save();
      g.fillStyle = P.accent;
      g.beginPath();
      for (const n of pins) {
        const l = R * n.l;
        if (l <= r0) continue;
        g.moveTo(x + Math.cos(n.a - n.w) * r0, y + Math.sin(n.a - n.w) * r0);
        g.lineTo(x + Math.cos(n.a) * l, y + Math.sin(n.a) * l);
        g.lineTo(x + Math.cos(n.a + n.w) * r0, y + Math.sin(n.a + n.w) * r0);
      }
      g.fill();
      g.restore();
      const big = star(R * 1.16, 0.19, hollow);
      g.save();
      g.fillStyle = P.shade;
      g.fill(big);
      g.strokeStyle = P.line;
      g.lineWidth = 1.2;
      g.stroke(big);
      g.restore();
      shape(g, star(R * 0.84, 0, hollow), 1.4, 3);
    });
  }

  /** a puff of smoke: lobes swell out with a little overshoot, roll, and shrink away */
  function puff(x: number, y: number, { n = 5, size = 13, vx = 0, vy = -18, life = 0.8, spread = 1 }: PuffOpts = {}) {
    const lobes = Array.from({ length: n }, (_, i) => ({
      a: (i / n) * TAU + rnd(0.6),
      d: rnd(0.25, 0.9) * size * spread,
      r: rnd(0.55, 1) * size,
      ph: rnd(TAU),
      sp: rnd(0.6, 1.3),
    }));
    lobes.unshift({ a: 0, d: 0, r: size, ph: 0, sp: 1 });
    add(life, (k, t, g) => {
      const grow = back(clamp(t / 0.22));
      const die = 1 - inn(clamp((k - 0.55) / 0.45));
      const px = x + vx * out(k) * life;
      const py = y + vy * out(k) * life;
      blob(
        g,
        lobes.map((l) => [
          px + Math.cos(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9),
          py + Math.sin(l.a + t * 0.9 * l.sp) * l.d * (0.5 + out(k) * 0.9) - out(k) * 5 * l.sp,
          l.r * grow * die * (1 + Math.sin(t * 9 + l.ph) * 0.05),
        ]),
        1.5,
        { lx: 0.5, arcs: size > 6.5, deep: 1.5 },
      );
    });
  }

  /** chips of crystal: long facets with one edge line, tumbling and falling */
  function shards(
    x: number,
    y: number,
    { n = 7, speed = 190, size = 5, life = 0.75, dir = -Math.PI / 2, arc = Math.PI, grav = 420 }: ShardsOpts = {},
  ) {
    for (let i = 0; i < n; i++) {
      const a = dir + rnd(-arc, arc) / 2;
      const v = speed * rnd(0.5, 1.15);
      const s = size * rnd(0.6, 1.4);
      const spin = rnd(-7, 7);
      const pts = [
        [-1.4, 0.1],
        [-0.6, -0.7],
        [1.2, -0.45],
        [1.5, 0.15],
        [0.4, 0.75],
      ].map(([px, py]) => [px * rnd(0.8, 1.2), py * rnd(0.8, 1.2)]);
      add(life * rnd(0.7, 1), (k, t, g) => {
        const px = x + Math.cos(a) * v * t;
        const py = y + Math.sin(a) * v * t + grav * t * t;
        const sc = s * (1 - inn(clamp((k - 0.6) / 0.4)));
        g.translate(px, py);
        g.rotate(spin * t + a);
        const p = new Path2D();
        pts.forEach(([u, w], q) => p[q ? 'lineTo' : 'moveTo'](u * sc, w * sc));
        p.closePath();
        shape(g, p, 1.1, sc * 0.45, P.fill);
        if (sc > 2.5) {
          g.strokeStyle = P.line;
          g.lineWidth = 0.9;
          g.beginPath();
          g.moveTo(pts[1][0] * sc, pts[1][1] * sc);
          g.lineTo(pts[4][0] * sc, pts[4][1] * sc);
          g.stroke();
        }
      });
    }
  }

  /** accent ticks: little wedges that point at something and fly off it */
  function ticks(x: number, y: number, { n = 3, r = 16, len = 9, dir = -0.9, life = 0.4, fan = 0.42 }: TicksOpts = {}) {
    add(life, (k, _t, g) => {
      const a = out(clamp(k / 0.5));
      const b = inn(clamp((k - 0.4) / 0.6));
      g.save();
      g.fillStyle = P.accent;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const an = dir + (i - (n - 1) / 2) * fan;
        const r0 = r + len * b * 1.25;
        const r1 = r + len * a * 1.25;
        const hw = 0.07 + 2.2 / (r1 + 8);
        if (r1 - r0 < 0.6) continue;
        g.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0);
        g.lineTo(x + Math.cos(an - hw) * r1, y + Math.sin(an - hw) * r1);
        g.lineTo(x + Math.cos(an + hw) * r1, y + Math.sin(an + hw) * r1);
        g.closePath();
      }
      g.fill();
      g.restore();
    });
  }

  /**
   * Skid dust (v2 brakeDust): a cloud billows up behind something that braked hard, with a curl inside and two
   * friction lines along the ground. `dir` is the direction of travel; the dust is left behind it.
   */
  function brakeDust(x: number, y: number, { dir = 1, scale = 1, life = 0.52 }: { dir?: number; scale?: number; life?: number } = {}) {
    const back_ = -dir;
    const lobes = [
      { ox: 0, oy: 0, r: 0.95 },
      { ox: 0.68, oy: 0.16, r: 0.78 },
      { ox: 1.22, oy: 0.24, r: 0.56 },
      { ox: 0.42, oy: -0.52, r: 0.72 },
      { ox: 0.94, oy: -0.34, r: 0.58 },
      { ox: -0.45, oy: 0.2, r: 0.62 },
    ];
    const sc = scale;
    add(life, (k, t, g) => {
      const enter = out(clamp(k / 0.18));
      const exit = inn(clamp((k - 0.54) / 0.46));
      const s = back(clamp(t / 0.05)) * (1 - exit);
      if (s < 0.08) return;
      const baseR = 21 * sc * (0.62 + 0.46 * enter) * (1 - exit * 0.85);
      const bx = x + back_ * (18 + 18 * enter) * sc;
      const by = y + 3 * sc;
      const u = new Path2D();
      for (const lb of lobes) {
        const cx = bx + back_ * lb.ox * baseR * 0.92;
        const cy = by + lb.oy * baseR * 0.82 - enter * 4 * sc;
        const rr = baseR * lb.r * (1 + 0.05 * Math.sin(t * 8 + lb.ox * 5));
        u.moveTo(cx + rr, cy);
        u.arc(cx, cy, rr, 0, TAU);
      }
      g.save();
      g.lineWidth = 3.8 * sc * Math.min(1, s + 0.2);
      g.strokeStyle = P.line;
      g.stroke(u);
      g.restore();
      g.save();
      g.clip(u);
      g.fillStyle = P.shade;
      g.fillRect(-1e4, -1e4, 2e4, 2e4);
      g.save();
      g.translate(dir * baseR * 0.18, -baseR * 0.36);
      g.fillStyle = P.fill;
      g.fill(u);
      g.restore();
      // the curl inside the trailing lobe
      const sx = bx + back_ * baseR * 0.98;
      const sy = by + baseR * 0.04;
      g.strokeStyle = P.line;
      g.lineWidth = 1.85 * Math.max(0.6, sc);
      g.beginPath();
      for (let i = 0; i <= 18; i++) {
        const a = (i / 18) * Math.PI * 2.15;
        const rr = baseR * (0.38 - 0.3 * (i / 18));
        g[i ? 'lineTo' : 'moveTo'](sx + back_ * Math.cos(a) * rr, sy + Math.sin(a) * rr);
      }
      g.stroke();
      g.restore();
      // friction lines along the ground
      g.strokeStyle = P.line;
      g.lineWidth = 2.1 * Math.max(0.6, sc) * (1 - exit * 0.85);
      g.beginPath();
      for (const dy of [-2, 4]) {
        g.moveTo(x + dir * 10 * sc, y + (11 + dy) * sc);
        g.lineTo(x + back_ * (44 + 28 * enter) * sc, y + (11 + dy) * sc);
      }
      g.stroke();
    });
  }

  /** A smoke ring (v2 smokeRingWisp): a thin S-curved wisp rises from (x, y) and a wavy ring floats at its top. */
  function smokeRing(x: number, y: number, { r = 28, scale = 1, life = 0.96 }: { r?: number; scale?: number; life?: number } = {}) {
    const ph = rnd(TAU);
    const sc = scale;
    r *= sc;
    add(life, (k, t, g) => {
      const enter = out(clamp(k / 0.32));
      const exit = inn(clamp((k - 0.58) / 0.42));
      const s = back(clamp(t / 0.18)) * (1 - exit);
      if (s < 0.06) return;
      const rx = x - 14 * enter * sc;
      const ry = y - (24 + 34 * enter) * sc;
      const tailAlive = 1 - inn(clamp((k - 0.24) / 0.56));
      if (tailAlive > 0.08) {
        const tp = new Path2D();
        const y0 = y - 6 * (1 - tailAlive);
        const y1 = ry + r * 0.36;
        const w0 = 2 * tailAlive * sc;
        const w1 = 9.5 * tailAlive * s * sc;
        tp.moveTo(x + 6 * sc, y0);
        tp.bezierCurveTo(x + 22 * sc, lerp(y0, y1, 0.35), rx - 22 * sc, lerp(y0, y1, 0.68), rx + w1, y1);
        tp.lineTo(rx - w1 * 0.6, y1);
        tp.bezierCurveTo(rx - 30 * sc, lerp(y0, y1, 0.68), x + 12 * sc, lerp(y0, y1, 0.35), x + 6 * sc - w0, y0);
        tp.closePath();
        shape(g, tp, 1.15, 2.2 * sc);
      }
      const hole = 0.44 + 0.18 * k;
      const p = new Path2D();
      for (const [m, bump] of [[1, 0.11], [hole, 0.06]]) {
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * TAU;
          const rr = r * s * m * (1 + bump * Math.sin(a * 6 + ph + t * 2));
          p[i ? 'lineTo' : 'moveTo'](rx + Math.cos(a) * rr * 1.15, ry + Math.sin(a) * rr * 0.48);
        }
      }
      g.save();
      g.lineWidth = 2.8 * Math.max(0.6, sc);
      g.strokeStyle = P.line;
      g.stroke(p);
      g.restore();
      g.save();
      g.clip(p, 'evenodd');
      g.fillStyle = P.shade;
      g.fillRect(-1e4, -1e4, 2e4, 2e4);
      g.translate(-r * 0.08, -r * 0.22);
      g.fillStyle = P.fill;
      g.fill(p, 'evenodd');
      g.restore();
    });
  }

  /**
   * A katana crescent (v2 seamSlash): a white blade with a pink under-edge sweeps from lower left to upper right.
   * Everything is drawn between y - 28*scale and y + 46*scale.
   */
  function seamSlash(x: number, y: number, w = 200, { scale = 1, life = 0.16 }: { scale?: number; life?: number } = {}) {
    const sc = scale;
    add(life, (k, t, g) => {
      const head = out(clamp(k / 0.34));
      const tail = inn(clamp((k - 0.32) / 0.68));
      if (head - tail < 0.04) return;
      const s = back(clamp(t / 0.05)) * (1 - tail * 0.85);
      const x0 = x - w * 0.68;
      const y0 = y + 46 * sc;
      const x1 = x + w * 0.66;
      const y1 = y - 28 * sc;
      const blade = new Path2D();
      blade.moveTo(x0, y0);
      blade.quadraticCurveTo(x + w * 0.14, y + 66 * sc, x1, y1);
      blade.quadraticCurveTo(x + w * 0.04, y + 36 * sc, x0, y0);
      blade.closePath();
      g.save();
      g.translate(0, 4.5 * sc * s);
      g.fillStyle = P.accent;
      g.fill(blade);
      g.restore();
      g.fillStyle = P.shade;
      g.fill(blade);
      g.save();
      g.clip(blade);
      g.translate(-4 * sc, -6 * sc);
      g.fillStyle = P.fill;
      g.fill(blade);
      g.restore();
      g.strokeStyle = P.ink;
      g.lineWidth = 2.8 * Math.max(0.6, sc) * s;
      g.stroke(blade);
    });
  }

  return { puff, shards, ticks, sfx, kira, burst, brakeDust, smokeRing, seamSlash };
}

export type Fx = ReturnType<typeof createFx>;
