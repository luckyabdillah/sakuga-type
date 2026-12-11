// The effects used by the input component: puff, shards, ticks.
// Ported 1:1 from sakuga-vfx (MIT, finktheartist). The palette can be swapped at runtime (see setTheme).

import type { Ctx, Engine } from './engine';
import { TAU, Spring, clamp, rnd, out, inn, back } from './math';
import { PALETTES, type Palette, type Theme } from './tune';
import { WORDS } from './words';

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

export const WORD_NAMES = Object.keys(WORDS);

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

export function createFx(engine: Engine) {
  const add = engine.add.bind(engine);

  /** A word lands a size too big and wobbles while it stays. `size` is its width in px. */
  function sfx(name: string, x: number, y: number, { size = 64, rot = -0.14, life = 0.95, style = 'hollow' }: SfxOpts = {}) {
    const d = WORDS[name];
    const st = styleOf(style);
    const c = d && bake(name, st.col ?? P.ink, st.edge, !!st.dots);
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
      g.drawImage(c, (-c.width / 2) * sc, (-c.height / 2) * sc, c.width * sc, c.height * sc);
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

  return { puff, shards, ticks, sfx, kira, burst };
}

export type Fx = ReturnType<typeof createFx>;
