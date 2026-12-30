export const RATE = 44100;
const TAU = Math.PI * 2;

export type Rng = () => number;

export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (r: Rng, lo: number, hi: number) => lo + (hi - lo) * r();
export const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
export const gauss = (r: Rng) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
export const seconds = (s: number) => new Float32Array(Math.max(1, Math.round(s * RATE)));
export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

export type FilterKind = "low" | "high" | "band";

/** RBJ biquad. `band` has unit gain at its centre. */
export class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  constructor(kind: FilterKind, freq: number, q = 0.707) { this.set(kind, freq, q); }
  set(kind: FilterKind, freq: number, q: number) {
    const w = (TAU * clamp(freq, 5, RATE * 0.49)) / RATE;
    const c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (kind === "low") { this.b0 = this.b2 = (1 - c) / 2 / a0; this.b1 = (1 - c) / a0; }
    else if (kind === "high") { this.b0 = this.b2 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; }
    else { this.b0 = al / a0; this.b1 = 0; this.b2 = -al / a0; }
    this.a1 = (-2 * c) / a0; this.a2 = (1 - al) / a0;
  }
  run(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

export function filter(buf: Float32Array, kind: FilterKind, freq: number, q = 0.707) {
  const f = new Biquad(kind, freq, q);
  for (let i = 0; i < buf.length; i++) buf[i] = f.run(buf[i]);
  return buf;
}

export function noise(r: Rng, dur: number) {
  const b = seconds(dur);
  for (let i = 0; i < b.length; i++) b[i] = r() * 2 - 1;
  return b;
}

/** Adds `src` into `dst`, resampled by `rate`. With `wrap`, the tail returns to the start, which makes a seamless loop. */
export function mix(dst: Float32Array, src: Float32Array, at: number, gain = 1, rate = 1, wrap = false) {
  const n = Math.floor((src.length - 1) / rate);
  let o = Math.round(at * RATE);
  for (let i = 0; i < n; i++, o++) {
    if (o < 0) continue;
    if (o >= dst.length) { if (!wrap) return; o %= dst.length; }
    const p = i * rate, k = p | 0, f = p - k;
    dst[o] += gain * (src[k] + (src[k + 1] - src[k]) * f);
  }
}

/** Exponential-ish decay envelope with a short attack, in place. */
export function decay(buf: Float32Array, attack: number, tau: number, at = 0) {
  const a = Math.max(1, attack * RATE), s = at * RATE, d = tau * RATE;
  for (let i = 0; i < buf.length; i++) {
    const n = i - s;
    buf[i] *= n < 0 ? 0 : n < a ? n / a : Math.exp(-(n - a) / d);
  }
  return buf;
}

export function fadeEnds(buf: Float32Array, head: number, tail: number) {
  const h = head * RATE, t = tail * RATE, n = buf.length;
  for (let i = 0; i < h && i < n; i++) buf[i] *= i / h;
  for (let i = 0; i < t && i < n; i++) buf[n - 1 - i] *= i / t;
  return buf;
}

/** Folds the last `over` seconds back over the start with equal power, so continuous noise loops without a seam. */
export function seamless(buf: Float32Array, over: number) {
  const k = Math.round(over * RATE), n = buf.length - k;
  const out = buf.slice(0, n);
  for (let i = 0; i < k; i++) {
    const p = i / k;
    out[i] = buf[i] * Math.sqrt(p) + buf[n + i] * Math.sqrt(1 - p);
  }
  return out;
}

export const peak = (b: Float32Array) => { let m = 0; for (const x of b) m = Math.max(m, Math.abs(x)); return m; };
export const rms = (b: Float32Array) => { let s = 0; for (const x of b) s += x * x; return Math.sqrt(s / b.length); };

export function scaleTo(buf: Float32Array, measure: (b: Float32Array) => number, target: number) {
  const m = measure(buf);
  if (m > 0) for (let i = 0; i < buf.length; i++) buf[i] *= target / m;
  return buf;
}

/** Rounds off peaks so dense textures keep their loudness without clipping. */
export function soften(buf: Float32Array, drive: number) {
  for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh(buf[i] * drive) / drive;
  return buf;
}

/** Smooth random curve through a new target every `period` seconds. */
export function drift(r: Rng, period: number) {
  let from = r() * 2 - 1, to = r() * 2 - 1, p = r();
  const step = 1 / (period * RATE);
  return () => {
    p += step;
    if (p >= 1) { p -= 1; from = to; to = r() * 2 - 1; }
    return from + (to - from) * p * p * (3 - 2 * p);
  };
}

/** Piecewise linear curve over [time, value] points. */
export function curve(points: readonly (readonly [number, number])[], t: number) {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [t1, v1] = points[i], [t0, v0] = points[i - 1];
    if (t < t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return points[points.length - 1][1];
}

export interface Mode { freq: number; tau: number; gain: number }

/** An exciter knocking a set of damped resonances: wood, bronze, iron, a chest. `dry` is the contact noise itself. */
export function struck(exciter: Float32Array, modes: readonly Mode[], dur: number, dry = 0) {
  const out = seconds(dur);
  for (let i = 0; i < exciter.length && i < out.length; i++) out[i] += exciter[i] * dry;
  for (const m of modes) {
    if (m.freq > RATE * 0.45) continue;
    const w = (TAU * m.freq) / RATE, e = Math.exp(-1 / (m.tau * RATE));
    const c1 = 2 * e * Math.cos(w), c2 = -e * e, g = m.gain * Math.sin(w);
    let y1 = 0, y2 = 0;
    const end = Math.min(out.length, exciter.length + Math.ceil(m.tau * RATE * 8));
    for (let i = 0; i < end; i++) {
      const y = (i < exciter.length ? exciter[i] * g : 0) + c1 * y1 + c2 * y2;
      y2 = y1; y1 = y;
      out[i] += y;
    }
  }
  return out;
}

/** A contact burst. Hard things touch briefly and brightly, soft things slowly and dully. */
export function contact(r: Rng, ms: number, bright: number) {
  const b = noise(r, (ms / 1000) * 3);
  const n = b.length;
  for (let i = 0; i < n; i++) b[i] = (b[i] * 0.6 + 0.6) * Math.exp((-3 * i) / n) * Math.min(1, i / 4);
  return filter(b, "low", bright, 0.6);
}
