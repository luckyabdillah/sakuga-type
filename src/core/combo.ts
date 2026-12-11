// Typing combo: counts keystrokes typed in one fast, unbroken run. No DOM here, so the browser and VS Code share it.
//
// A key within FLOW_MS of the previous one keeps the run going; a pause longer than BREAK_MS ends it; anything in
// between halves it (a short think does not wipe a long run). Deletes keep the run alive but do not count.

import type { Intensity } from './tune';

const FLOW_MS = 400;
const BREAK_MS = 1200;

/** keystrokes in a run for tier 1 and tier 2, and the step between the repeats after tier 2 */
const THRESHOLDS: Record<Intensity, { t1: number; t2: number; again: number }> = {
  normal: { t1: 30, t2: 80, again: 100 },
  soft: { t1: 45, t2: 120, again: 150 },
};

export type ComboTier = 0 | 1 | 2;

export interface ComboStep {
  /** 0 = not in a run yet, 1 = warmed up, 2 = flying */
  tier: ComboTier;
  /** set on the one keystroke that crosses a milestone */
  milestone: 'katakata' | 'dododo' | null;
}

export class Combo {
  count = 0;
  private last = -Infinity;
  /** count at which the next milestone fires */
  private next = 0;

  constructor(private intensity: () => Intensity) {
    this.reset();
  }

  private get th() {
    return THRESHOLDS[this.intensity()] ?? THRESHOLDS.normal;
  }

  private reset(): void {
    this.count = 0;
    this.next = this.th.t1;
  }

  private flow(now: number): void {
    const gap = now - this.last;
    if (gap > BREAK_MS) this.reset();
    else if (gap > FLOW_MS) {
      this.count = Math.floor(this.count / 2);
      // a halved run climbs back to its milestones and gets them again
      const { t1, t2, again } = this.th;
      this.next = this.count < t1 ? t1 : this.count < t2 ? t2 : t2 + again * (Math.floor((this.count - t2) / again) + 1);
    }
    this.last = now;
  }

  /** a character was typed (or Enter pressed) */
  hit(now: number): ComboStep {
    this.flow(now);
    this.count++;
    let milestone: ComboStep['milestone'] = null;
    if (this.count >= this.next) {
      const { t1, t2, again } = this.th;
      milestone = this.next === t1 ? 'katakata' : 'dododo';
      this.next = this.next === t1 ? t2 : this.next + again;
    }
    return { tier: this.tier(), milestone };
  }

  /** a delete: keeps the run alive (fixing a typo is part of typing) without adding to it */
  keep(now: number): void {
    this.flow(now);
  }

  tier(): ComboTier {
    const { t1, t2 } = this.th;
    return this.count >= t2 ? 2 : this.count >= t1 ? 1 : 0;
  }
}
