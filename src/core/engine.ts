// One shared, page-wide canvas and one rAF loop for every effect.
// Same idea as sakuga-vfx core, with two differences for a browser extension:
//  - coordinates are viewport coordinates (a fixed canvas), not page coordinates
//  - the canvas is attached only while something is animating, and removed when idle

import { clamp } from './math';

export type Ctx = CanvasRenderingContext2D;
/** k: progress 0..1, t: seconds since spawn */
export type Draw = (k: number, t: number, g: Ctx) => void;

interface Live {
  t: number;
  life: number;
  draw: Draw;
}

const MAX_LIVE = 80;

export class Engine {
  /** true when the user prefers reduced motion: effects are skipped entirely */
  calm = false;
  /** global kill switch (settings) */
  enabled = true;

  private canvas: HTMLCanvasElement | null = null;
  private g: Ctx | null = null;
  private live: Live[] = [];
  private running = false;
  private last = 0;
  private dpr = 1;
  private cw = 0;
  private ch = 0;

  constructor() {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    this.calm = mq.matches;
    mq.addEventListener?.('change', (e) => {
      this.calm = e.matches;
    });
    addEventListener('resize', () => this.size());
  }

  add(life: number, draw: Draw): void {
    if (this.calm || !this.enabled || this.live.length >= MAX_LIVE) return;
    this.mount();
    if (!this.g) return;
    this.live.push({ t: 0, life, draw });
    this.start();
  }

  /** Drop everything on screen (used when the user turns effects off). */
  clear(): void {
    this.live = [];
  }

  private mount(): void {
    if (!this.canvas) {
      const c = document.createElement('canvas');
      c.setAttribute('aria-hidden', 'true');
      c.style.cssText =
        'position:fixed;left:0;top:0;pointer-events:none;z-index:2147483647;margin:0;padding:0;border:0;background:none;';
      this.canvas = c;
      this.g = c.getContext('2d');
    }
    if (!this.canvas.isConnected) document.documentElement.append(this.canvas);
    this.size();
  }

  private size(): void {
    const c = this.canvas;
    if (!c) return;
    const w = innerWidth;
    const h = innerHeight;
    const dpr = Math.min(2.5, devicePixelRatio || 1);
    if (w === this.cw && h === this.ch && dpr === this.dpr) return;
    this.cw = w;
    this.ch = h;
    this.dpr = dpr;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
  }

  private start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  private loop = (ms: number): void => {
    const g = this.g;
    const c = this.canvas;
    if (!g || !c) {
      this.running = false;
      return;
    }
    const dt = clamp((ms - this.last) / 1000, 0, 0.034);
    this.last = ms;

    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.cw, this.ch);
    g.lineJoin = g.lineCap = 'round';

    this.live = this.live.filter((p) => (p.t += dt) < p.life);
    for (const p of this.live) {
      g.save();
      try {
        p.draw(p.t / p.life, p.t, g);
      } catch {
        p.t = p.life; // a broken effect must never break the host page
      }
      g.restore();
    }

    if (!this.live.length) {
      this.running = false;
      c.remove();
      return;
    }
    requestAnimationFrame(this.loop);
  };
}
