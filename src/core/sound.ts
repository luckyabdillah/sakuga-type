// Sound effects, synthesized with WebAudio: no audio files. Each manga word has a sound that matches what it means
// (ドン an impact, シュッ a swish, キュッ a squeak...), plus an optional soft key tick.
//
// Used by the browser extension (off unless turned on) and the website playground. Needs WebAudio, so not VS Code.

export type SoundName =
  | 'tick'
  | 'don'
  | 'doon'
  | 'dododo'
  | 'bashi'
  | 'shu'
  | 'shing'
  | 'kyu'
  | 'kachi'
  | 'pon'
  | 'zuza'
  | 'gogo'
  | 'katakata';

export const SOUND_NAMES: readonly SoundName[] = [
  'don', 'doon', 'dododo', 'bashi', 'shu', 'shing', 'kyu', 'kachi', 'pon', 'zuza', 'gogo', 'katakata', 'tick',
];

export const isSoundName = (v: unknown): v is SoundName => SOUND_NAMES.includes(v as SoundName);

/**
 * How far ahead a sound is scheduled, s. Firefox renders audio in bigger blocks than Chrome: a sound scheduled
 * only a few ms ahead often starts "in the past" there, its attack is skipped and short sounds come out clipped and
 * quiet. 30 ms is too short to notice as a delay.
 */
const LEAD = 0.03;

/** the smallest time between two sounds of the same name, ms (holding a key must not machine-gun) */
const REPEAT_GAP: Partial<Record<SoundName, number>> = { tick: 28 };

export class Sound {
  /** 0..1 */
  volume = 0.6;
  enabled = false;

  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private last = new Map<SoundName, number>();

  constructor() {
    if (typeof document === 'undefined') return;
    // Sounds play a frame after an `input` event, which is not a user gesture. Chrome remembers that the page was used
    // and lets audio start anyway; Safari (iOS above all) only starts or resumes audio inside the tap or key press
    // itself, so audio is woken up here, on every real gesture while sound is on. Cheap once audio is running.
    const wake = (e: Event) => {
      if (e.isTrusted && this.enabled) this.unlock();
    };
    for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) {
      document.addEventListener(type, wake, { capture: true, passive: true });
    }
  }

  /** Start (or restart, after iOS interrupted it) audio. Only works when called inside a tap, click or key press. */
  unlock(): void {
    const ctx = this.context();
    if (!ctx || ctx.state === 'running') return;
    ctx.resume().catch(() => {});
    // older iOS Safari also wants a sound started inside the gesture: one silent sample is enough
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    s.connect(ctx.destination);
    s.start();
  }

  /** Play a sound by name. Unknown names are ignored, so any word can be passed in. `force` plays it even when
   *  sound is off (a preview button). */
  play(name: string, force = false): void {
    if ((!this.enabled && !force) || !isSoundName(name)) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const ctx = this.context();
    if (!ctx || !this.out) return;
    const now = performance.now();
    const gap = REPEAT_GAP[name] ?? 60;
    if (now - (this.last.get(name) ?? -1e9) < gap) return;
    this.last.set(name, now);
    this.out.gain.value = this.volume * 0.9;
    const out = this.out;
    const go = () => {
      try {
        voice(ctx, out, name, ctx.currentTime + LEAD);
      } catch {
        /* a broken sound must never break the page */
      }
    };
    // a context that is still starting (or was suspended) has a clock that stands still: schedule once it runs
    if (ctx.state === 'running') go();
    else ctx.resume().then(go, () => {});
  }

  /** Created on first use: browsers only allow audio after a key press or click, and that is when we play. */
  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    // a compressor at the end keeps stacked sounds (a combo on top of a word) from clipping
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    comp.connect(ctx.destination);
    const out = ctx.createGain();
    out.connect(comp);
    this.ctx = ctx;
    this.out = out;
    return ctx;
  }
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseOf(ctx: BaseAudioContext): AudioBuffer {
  let b = noises.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); // 1 s of white noise, reused by every voice
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noises.set(ctx, b);
  }
  return b;
}

/** Schedule one sound at time `t` on any audio context (an OfflineAudioContext renders it for tests). */
export function voice(ctx: BaseAudioContext, out: AudioNode, name: SoundName, t: number): void {
  VOICES[name](new Voice(ctx, out, noiseOf(ctx)), t);
}

// ───────── building blocks ─────────

class Voice {
  constructor(
    readonly ctx: BaseAudioContext,
    readonly out: AudioNode,
    readonly noiseBuf: AudioBuffer,
  ) {}

  /** a gain with a quick attack and an exponential decay to silence */
  env(t: number, peak: number, attack: number, decay: number, to: AudioNode = this.out): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(to);
    return g;
  }

  /** an oscillator gliding from f0 to f1 */
  tone(t: number, type: OscillatorType, f0: number, f1: number, glide: number, dest: AudioNode, len: number): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + glide);
    o.connect(dest);
    o.start(t);
    o.stop(t + len);
    return o;
  }

  /** white noise through a filter; returns the filter so its frequency can be swept */
  hiss(t: number, len: number, type: BiquadFilterType, freq: number, q: number, dest: AudioNode): BiquadFilterNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    s.connect(f);
    f.connect(dest);
    s.start(t, Math.random() * 0.5);
    s.stop(t + len);
    return f;
  }
}

const jit = (v: number, k = 0.06) => v * (1 + (Math.random() * 2 - 1) * k);

/** the body of an impact: a sine that drops in pitch, a noise thump, and a bright click on top */
function impact(v: Voice, t: number, { f0 = 160, f1 = 42, len = 0.32, peak = 0.9, click = 0.35 } = {}): void {
  v.tone(t, 'sine', jit(f0), f1, len * 0.8, v.env(t, peak, 0.004, len), len + 0.05);
  v.hiss(t, len * 0.6, 'lowpass', 900, 0.7, v.env(t, peak * 0.55, 0.002, len * 0.5));
  v.hiss(t, 0.03, 'highpass', 3000, 0.7, v.env(t, click, 0.001, 0.025));
}

const VOICES: Record<SoundName, (v: Voice, t: number) => void> = {
  /** a soft key: a tiny, bright click, a little different each time */
  tick(v, t) {
    v.hiss(t, 0.03, 'bandpass', jit(3600, 0.15), 1.4, v.env(t, 0.22, 0.001, 0.022));
  },

  /** ドン: one solid hit */
  don(v, t) {
    impact(v, t);
  },

  /** ドーン: a bigger, longer boom with a tail that echoes once */
  doon(v, t) {
    impact(v, t, { f0: 120, f1: 30, len: 0.75, peak: 1, click: 0.3 });
    const d = v.ctx.createDelay(0.5);
    d.delayTime.value = 0.14;
    const fb = v.ctx.createGain();
    fb.gain.value = 0.3;
    d.connect(fb);
    fb.connect(d);
    d.connect(v.out);
    v.hiss(t, 0.5, 'lowpass', 500, 0.6, v.env(t, 0.5, 0.01, 0.45, d));
  },

  /** ドドド!!: three hits, each a little higher */
  dododo(v, t) {
    [0, 0.085, 0.17].forEach((dt, i) => impact(v, t + dt, { f0: 140 + i * 25, f1: 50, len: 0.2, peak: 0.75 + i * 0.1, click: 0.3 }));
  },

  /** バシッ: a slap, a sharp band of noise that snaps off */
  bashi(v, t) {
    v.hiss(t, 0.12, 'bandpass', jit(1700), 0.9, v.env(t, 0.9, 0.001, 0.09));
    v.hiss(t, 0.04, 'highpass', 4000, 0.7, v.env(t, 0.4, 0.001, 0.03));
    v.tone(t, 'triangle', 320, 120, 0.06, v.env(t, 0.3, 0.002, 0.06), 0.08);
  },

  /** シュッ: a swish, noise whose pitch sweeps up and fades */
  shu(v, t) {
    const len = 0.2;
    const f = v.hiss(t, len, 'bandpass', 700, 1.6, v.env(t, 2.2, 0.05, len - 0.05));
    f.frequency.exponentialRampToValueAtTime(5200, t + len);
  },

  /** シャキン: a blade. A fast rising swipe, then steel ringing: high partials that are not in tune with each other */
  shing(v, t) {
    const f = v.hiss(t, 0.14, 'bandpass', 1800, 2.5, v.env(t, 1.1, 0.06, 0.07));
    f.frequency.exponentialRampToValueAtTime(9000, t + 0.1);
    const hit = t + 0.06;
    v.hiss(hit, 0.05, 'highpass', 6000, 0.7, v.env(hit, 0.4, 0.001, 0.04));
    for (const [freq, peak, decay] of [[2350, 0.15, 0.55], [3520, 0.12, 0.48], [5270, 0.08, 0.36], [7040, 0.05, 0.25]] as const) {
      v.tone(hit, 'sine', freq * 0.94, freq, 0.05, v.env(hit, peak, 0.004, decay), decay + 0.05);
    }
  },

  /** キュッ: a skid squeak, a bright tone that bends down with a wobble */
  kyu(v, t) {
    const g = v.env(t, 0.9, 0.01, 0.18);
    const bp = v.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2200;
    bp.Q.value = 2;
    bp.connect(g);
    const o = v.tone(t, 'sawtooth', jit(2100), 1400, 0.18, bp, 0.22);
    const lfo = v.ctx.createOscillator();
    lfo.frequency.value = 38;
    const depth = v.ctx.createGain();
    depth.gain.value = 60;
    lfo.connect(depth);
    depth.connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + 0.22);
  },

  /** カチッ: a latch, two clicks close together */
  kachi(v, t) {
    for (const [dt, f, p] of [[0, 2600, 1.5], [0.035, 4200, 1.05]] as const) {
      v.hiss(t + dt, 0.025, 'bandpass', f, 3, v.env(t + dt, p, 0.001, 0.018));
      v.tone(t + dt, 'square', f / 2, f / 3, 0.015, v.env(t + dt, p * 0.15, 0.001, 0.015), 0.03);
    }
  },

  /** ポン: a pop, a round tone that jumps up */
  pon(v, t) {
    v.tone(t, 'sine', jit(380), 900, 0.05, v.env(t, 0.7, 0.003, 0.12), 0.16);
    v.tone(t, 'triangle', jit(760), 1800, 0.05, v.env(t, 0.15, 0.003, 0.08), 0.1);
  },

  /** ズザッ: a slide that scrapes to a stop */
  zuza(v, t) {
    const len = 0.28;
    const f = v.hiss(t, len, 'lowpass', 3000, 1.2, v.env(t, 0.6, 0.02, len - 0.02));
    f.frequency.exponentialRampToValueAtTime(400, t + len);
    v.hiss(t + len - 0.05, 0.05, 'bandpass', 900, 1, v.env(t + len - 0.05, 0.4, 0.002, 0.045));
  },

  /** ゴゴゴゴ: a menacing rumble that swells and shakes. Laptop and phone speakers play almost nothing below
   *  ~120 Hz, so the rumble is a low sawtooth (its overtones carry it) and noise up to ~450 Hz, not a sub-bass. */
  gogo(v, t) {
    const len = 0.9;
    const g = v.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(v.out);
    const trem = v.ctx.createGain();
    trem.connect(g);
    const lfo = v.ctx.createOscillator();
    lfo.frequency.value = 11;
    const depth = v.ctx.createGain();
    depth.gain.value = 0.45;
    lfo.connect(depth);
    depth.connect(trem.gain);
    lfo.start(t);
    lfo.stop(t + len);
    v.hiss(t, len, 'lowpass', 450, 0.9, v.env(t, 1.6, 0.02, len, trem));
    const lp = v.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.connect(trem);
    const body = v.ctx.createGain();
    body.gain.value = 0.55;
    body.connect(lp);
    v.tone(t, 'sawtooth', 62, 55, len, body, len);
    v.tone(t, 'sawtooth', 93, 82, len, body, len); // a fifth above: thicker, more "growl"

  },

  /** カタカタ: a rattle of quick keys */
  katakata(v, t) {
    [0, 0.06, 0.11, 0.17].forEach((dt, i) =>
      v.hiss(t + dt, 0.03, 'bandpass', jit(i % 2 ? 2400 : 3200, 0.1), 2, v.env(t + dt, 1.35, 0.001, 0.025)),
    );
  },
};
