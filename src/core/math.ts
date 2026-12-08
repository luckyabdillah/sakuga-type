// Small math helpers and the spring, ported from sakuga-vfx core (MIT, finktheartist).

export const TAU = Math.PI * 2;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** rnd(a) -> [0, a); rnd(a, b) -> [a, b) */
export const rnd = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

// easings
export const out = (t: number) => 1 - (1 - t) ** 3;
export const inn = (t: number) => t * t * t;
export const back = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

/** Semi-implicit Euler spring, sub-stepped at ~8 ms. */
export class Spring {
  v = 0;
  to: number;
  constructor(public x = 0, public k = 300, public d = 20) {
    this.to = x;
  }
  step(dt: number): number {
    if (!(dt > 0)) return this.x;
    for (let n = Math.ceil(dt / 0.008), h = dt / n; n--; ) {
      this.v += (-this.k * (this.x - this.to) - this.d * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}
