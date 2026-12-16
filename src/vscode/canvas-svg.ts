// Runs the browser's canvas effects (src/core/fx.ts) without a canvas, and turns them into one animated SVG.
//
// VS Code cannot draw over the editor, but a decoration can show an image, and an SVG image plays its own CSS
// animation. So every effect is drawn here into a recording context that writes SVG instead of pixels: each frame
// (30 a second) becomes one <g>, shown for exactly 1/30 s by a CSS animation. The result looks like the browser
// because it *is* the browser's drawing code, frame for frame.
//
// Only the parts of the canvas API that fx.ts uses are implemented. No `vscode` import: this runs in plain Node.

import type { Draw } from '../core/engine';

const FPS = 30;
type M = [number, number, number, number, number, number]; // a b c d e f, as in DOMMatrix
const I: M = [1, 0, 0, 1, 0, 0];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
/** numbers in the SVG: a tenth of a pixel is plenty, and every character counts (each sprite is a data URI) */
const n2 = (v: number) => {
  const r = Math.round(v * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
};
const TAU = Math.PI * 2;

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const EMPTY = (): Box => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
const grow = (b: Box, x: number, y: number, pad = 0) => {
  b.x0 = Math.min(b.x0, x - pad);
  b.y0 = Math.min(b.y0, y - pad);
  b.x1 = Math.max(b.x1, x + pad);
  b.y1 = Math.max(b.y1, y + pad);
};
const meet = (a: Box, b: Box): Box => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
const isEmpty = (b: Box) => !(b.x1 > b.x0 && b.y1 > b.y0);

// ───────── Path2D ─────────

/** Records path commands as SVG path data (in local coordinates) plus the points needed for a bounding box. */
export class SvgPath {
  d = '';
  /** points that bound the shape (control points included, so the box is never too small) */
  pts: number[] = [];
  private cx = NaN;
  private cy = NaN;
  private sx = 0;
  private sy = 0;

  constructor(src?: string | SvgPath) {
    if (src instanceof SvgPath) {
      this.d = src.d;
      this.pts = src.pts.slice();
    } else if (typeof src === 'string') {
      throw new Error('SvgPath from path data is not supported'); // fx.ts only builds words from data, and words go through drawImage
    }
  }
  private pt(x: number, y: number) {
    this.pts.push(x, y);
    this.cx = x;
    this.cy = y;
  }
  moveTo(x: number, y: number) {
    this.d += `M${n2(x)} ${n2(y)}`;
    this.sx = x;
    this.sy = y;
    this.pt(x, y);
  }
  lineTo(x: number, y: number) {
    if (Number.isNaN(this.cx)) return this.moveTo(x, y);
    this.d += `L${n2(x)} ${n2(y)}`;
    this.pt(x, y);
  }
  quadraticCurveTo(qx: number, qy: number, x: number, y: number) {
    if (Number.isNaN(this.cx)) this.moveTo(qx, qy);
    this.d += `Q${n2(qx)} ${n2(qy)} ${n2(x)} ${n2(y)}`;
    this.pts.push(qx, qy);
    this.pt(x, y);
  }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
    if (Number.isNaN(this.cx)) this.moveTo(ax, ay);
    this.d += `C${n2(ax)} ${n2(ay)} ${n2(bx)} ${n2(by)} ${n2(x)} ${n2(y)}`;
    this.pts.push(ax, ay, bx, by);
    this.pt(x, y);
  }
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw = false) {
    if (!(r > 0)) return this.lineTo(x, y);
    let sweep = ccw ? a0 - a1 : a1 - a0;
    sweep = sweep >= TAU ? TAU : ((sweep % TAU) + TAU) % TAU;
    const sx = x + Math.cos(a0) * r;
    const sy = y + Math.sin(a0) * r;
    if (Number.isNaN(this.cx)) this.moveTo(sx, sy);
    else if (Math.abs(this.cx - sx) > 0.01 || Math.abs(this.cy - sy) > 0.01) this.lineTo(sx, sy);
    const steps = Math.max(1, Math.ceil(sweep / (Math.PI * 0.75)));
    const dir = ccw ? -1 : 1;
    for (let i = 1; i <= steps; i++) {
      const a = a0 + (dir * sweep * i) / steps;
      const ex = x + Math.cos(a) * r;
      const ey = y + Math.sin(a) * r;
      this.d += `A${n2(r)} ${n2(r)} 0 0 ${ccw ? 0 : 1} ${n2(ex)} ${n2(ey)}`;
      // the bounding box of an arc: its end points and the extreme points it passes
      for (let q = 0; q < 4; q++) this.pts.push(x + Math.cos(a - (dir * sweep * q) / (steps * 4)) * r, y + Math.sin(a - (dir * sweep * q) / (steps * 4)) * r);
      this.pt(ex, ey);
    }
  }
  closePath() {
    if (Number.isNaN(this.cx)) return;
    this.d += 'Z';
    this.cx = this.sx;
    this.cy = this.sy;
  }
}

// ───────── words ─────────

/** What fx.ts gets back from `bake` in VS Code: not pixels, a reference to lettering drawn as SVG paths. */
export interface WordImage {
  word: string;
  /** same size as the baked canvas in the browser, so fx.ts places it the same way */
  width: number;
  height: number;
  pad: number;
  /** SVG for the lettering at its own size (inside the padding), without the outer <svg> */
  body: (id: string) => string;
}

// ───────── the recording context ─────────

interface State {
  m: M;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  clip: string | null;
  clipBox: Box | null;
}

class RecordingContext {
  private s: State = { m: I, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, clip: null, clipBox: null };
  private stack: State[] = [];
  private path = new SvgPath();
  /** SVG elements of the frame being drawn */
  els: string[] = [];
  box = EMPTY();

  constructor(private defs: Defs) {}

  get fillStyle() {
    return this.s.fillStyle;
  }
  set fillStyle(v: string) {
    this.s.fillStyle = String(v);
  }
  get strokeStyle() {
    return this.s.strokeStyle;
  }
  set strokeStyle(v: string) {
    this.s.strokeStyle = String(v);
  }
  get lineWidth() {
    return this.s.lineWidth;
  }
  set lineWidth(v: number) {
    if (v > 0 && Number.isFinite(v)) this.s.lineWidth = v;
  }
  lineJoin = 'round';
  lineCap = 'round';

  save() {
    this.stack.push({ ...this.s });
  }
  restore() {
    const s = this.stack.pop();
    if (s) this.s = s;
  }
  translate(x: number, y: number) {
    this.s.m = mul(this.s.m, [1, 0, 0, 1, x, y]);
  }
  rotate(a: number) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    this.s.m = mul(this.s.m, [c, s, -s, c, 0, 0]);
  }
  scale(x: number, y: number) {
    this.s.m = mul(this.s.m, [x, 0, 0, y, 0, 0]);
  }

  beginPath() {
    this.path = new SvgPath();
  }
  moveTo(x: number, y: number) {
    this.path.moveTo(x, y);
  }
  lineTo(x: number, y: number) {
    this.path.lineTo(x, y);
  }
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw?: boolean) {
    this.path.arc(x, y, r, a0, a1, ccw);
  }
  quadraticCurveTo(a: number, b: number, x: number, y: number) {
    this.path.quadraticCurveTo(a, b, x, y);
  }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number) {
    this.path.bezierCurveTo(a, b, c, d, x, y);
  }
  closePath() {
    this.path.closePath();
  }

  private pick(a?: SvgPath | string, b?: string): [SvgPath, string] {
    return a instanceof SvgPath ? [a, b ?? 'nonzero'] : [this.path, a ?? 'nonzero'];
  }
  private tf() {
    const m = this.s.m;
    return m === I || (m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && m[4] === 0 && m[5] === 0)
      ? ''
      : ` transform="matrix(${m.map(n2).join(' ')})"`;
  }
  private clipAttr() {
    return this.s.clip ? ` clip-path="url(#${this.s.clip})"` : '';
  }
  /** grow the frame's box by a shape (stroke padding in local units), limited by the current clip */
  private bound(p: SvgPath, pad: number) {
    const b = EMPTY();
    const m = this.s.m;
    const k = Math.hypot(m[0], m[1]); // scale of the transform, for the padding
    for (let i = 0; i < p.pts.length; i += 2) {
      const [x, y] = apply(m, p.pts[i], p.pts[i + 1]);
      grow(b, x, y, pad * k);
    }
    const clipped = this.s.clipBox ? meet(b, this.s.clipBox) : b;
    if (isEmpty(clipped)) return false;
    grow(this.box, clipped.x0, clipped.y0);
    grow(this.box, clipped.x1, clipped.y1);
    return true;
  }

  fill(a?: SvgPath | string, b?: string) {
    const [p, rule] = this.pick(a, b);
    if (!p.d || !this.bound(p, 0)) return;
    this.els.push(`${this.defs.shape(p.d)} fill="${this.s.fillStyle}"${rule === 'evenodd' ? ' fill-rule="evenodd"' : ''}${this.tf()}${this.clipAttr()}/>`);
  }
  stroke(a?: SvgPath) {
    const p = a instanceof SvgPath ? a : this.path;
    if (!p.d || !this.bound(p, this.s.lineWidth / 2)) return;
    this.els.push(`${this.defs.shape(p.d)} fill="none" stroke="${this.s.strokeStyle}" stroke-width="${n2(this.s.lineWidth)}"${this.tf()}${this.clipAttr()}/>`);
  }
  clip(a?: SvgPath | string, b?: string) {
    const [p, rule] = this.pick(a, b);
    const box = EMPTY();
    for (let i = 0; i < p.pts.length; i += 2) {
      const [x, y] = apply(this.s.m, p.pts[i], p.pts[i + 1]);
      grow(box, x, y);
    }
    const id = this.defs.id('c');
    this.defs.add(
      `<clipPath id="${id}" clipPathUnits="userSpaceOnUse"${this.clipAttr()}>${this.defs.shape(p.d)}${rule === 'evenodd' ? ' clip-rule="evenodd"' : ''}${this.tf()}/></clipPath>`,
    );
    this.s.clip = id;
    this.s.clipBox = this.s.clipBox ? meet(box, this.s.clipBox) : box;
  }
  fillRect(x: number, y: number, w: number, h: number) {
    const p = new SvgPath();
    p.moveTo(x, y);
    p.lineTo(x + w, y);
    p.lineTo(x + w, y + h);
    p.lineTo(x, y + h);
    p.closePath();
    // fx.ts fills a huge rect inside a clip to paint "everything in the clip": draw it as the clip's box instead
    if (this.s.clipBox && w > 5000) {
      const c = this.s.clipBox;
      if (isEmpty(c)) return;
      grow(this.box, c.x0, c.y0);
      grow(this.box, c.x1, c.y1);
      this.els.push(`<rect x="${n2(c.x0)}" y="${n2(c.y0)}" width="${n2(c.x1 - c.x0)}" height="${n2(c.y1 - c.y0)}" fill="${this.s.fillStyle}"${this.clipAttr()}/>`);
      return;
    }
    this.fill(p);
  }
  drawImage(img: WordImage, x: number, y: number, w: number, h: number) {
    if (!img || typeof img.body !== 'function') return;
    const id = this.defs.word(img);
    const local = mul(this.s.m, [w / img.width, 0, 0, h / img.height, x, y]);
    const b = EMPTY();
    for (const [px, py] of [[0, 0], [img.width, 0], [0, img.height], [img.width, img.height]]) {
      const [tx, ty] = apply(local, px, py);
      grow(b, tx, ty);
    }
    const clipped = this.s.clipBox ? meet(b, this.s.clipBox) : b;
    if (isEmpty(clipped)) return;
    grow(this.box, clipped.x0, clipped.y0);
    grow(this.box, clipped.x1, clipped.y1);
    this.els.push(`<use href="#${id}" transform="matrix(${local.map(n2).join(' ')})"${this.clipAttr()}/>`);
  }

  /** start a new frame: same defs, fresh state */
  reset() {
    this.s = { m: I, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, clip: null, clipBox: null };
    this.stack = [];
    this.path = new SvgPath();
    this.els = [];
  }
}

class Defs {
  private n = 0;
  private parts: string[] = [];
  private shapes = new Map<string, string>();
  /**
   * The opening of an element that draws path data `d` (the caller adds attributes and "/>"). A shape is often
   * drawn several times in a frame (outline, clip, fill): the first use writes the path, later ones point to it.
   */
  shape(d: string): string {
    const id = this.shapes.get(d);
    if (id) return `<use href="#${id}"`;
    if (d.length < 40) return `<path d="${d}"`; // short paths are cheaper written out again
    const nid = this.id('p');
    this.shapes.set(d, nid);
    this.parts.push(`<path id="${nid}" d="${d}"/>`);
    return `<use href="#${nid}"`;
  }
  private words = new Map<WordImage, string>();
  id(prefix: string) {
    return `${prefix}${(this.n++).toString(36)}`;
  }
  add(s: string) {
    this.parts.push(s);
  }
  word(img: WordImage) {
    let id = this.words.get(img);
    if (!id) {
      id = this.id('w');
      this.words.set(img, id);
      this.parts.push(`<g id="${id}"><g transform="translate(${img.pad} ${img.pad})">${img.body(id)}</g></g>`);
    }
    return id;
  }
  toString() {
    return this.parts.length ? `<defs>${this.parts.join('')}</defs>` : '';
  }
}

// ───────── frames → one SVG ─────────

export interface Effect {
  life: number;
  draw: Draw;
}

export interface Sprite {
  svg: string;
  /** size of the image, px */
  w: number;
  h: number;
  /** where the image's top-left corner is, relative to the origin the effects were drawn around */
  x: number;
  y: number;
  /** how long it plays, ms */
  life: number;
}

/**
 * Draw effects frame by frame (as the browser's engine would, 30 times a second) and return them as one animated
 * SVG, cropped to what was actually drawn. Returns null if nothing visible was drawn.
 */
export function renderEffects(effects: Effect[]): Sprite | null {
  if (!effects.length) return null;
  const defs = new Defs();
  const g = new RecordingContext(defs);
  const life = Math.max(...effects.map((e) => e.life));
  const frames = Math.max(1, Math.ceil(life * FPS));
  const out: string[] = [];
  const dead = new Set<Effect>();
  for (let i = 0; i < frames; i++) {
    const t = (i + 1) / FPS; // the engine advances the clock before it draws, so the first drawing is at t = dt
    g.reset();
    for (const e of effects) {
      if (dead.has(e) || t >= e.life) continue;
      g.save();
      try {
        e.draw(t / e.life, t, g as unknown as CanvasRenderingContext2D);
      } catch {
        dead.add(e); // same rule as the engine: a broken effect stops, nothing else does
      }
      g.restore();
    }
    if (g.els.length) out.push(`<g class="f" style="animation-delay:${Math.round((i * 1000) / FPS)}ms">${g.els.join('')}</g>`);
  }
  const b = g.box;
  if (!out.length || isEmpty(b)) return null;
  const x = Math.floor(b.x0) - 1;
  const y = Math.floor(b.y0) - 1;
  const w = Math.ceil(b.x1) + 1 - x;
  const h = Math.ceil(b.y1) + 1 - y;
  // each frame is visible for one frame's time (plus 2 ms, so no gap opens between two frames); hidden before and after.
  // Times are whole ms, not n2(): rounded to a tenth of a second, 1/30 s becomes 0 s and no frame would ever show.
  const css = `.f{visibility:hidden;animation:v ${Math.ceil(1000 / FPS) + 2}ms linear 1}@keyframes v{from,to{visibility:visible}}`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" stroke-linejoin="round" stroke-linecap="round">` +
    `<style>${css}</style>${defs}${out.join('')}</svg>`;
  return { svg, w, h, x, y, life: Math.round(frames * (1000 / FPS)) };
}

/** Make `new Path2D()` work in Node (fx.ts builds its shapes with it). Call once before effects run. */
export function installPath2D(): void {
  const gl = globalThis as unknown as { Path2D?: unknown };
  if (typeof gl.Path2D === 'undefined') gl.Path2D = SvgPath;
}
