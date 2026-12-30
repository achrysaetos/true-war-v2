import { type Rng, RATE, between, contact, decay, filter, gauss, mix, noise, peak, pick, scaleTo, seconds, struck } from "./dsp.ts";
import type { Call } from "./brass.ts";

/** Small cast bells tied to a drum: many close pitches, struck by the shake of the stroke and damped by the hide they lie on. */
export function bells(r: Rng) {
  const out = seconds(0.5), count = 4 + Math.floor(r() * 5);
  for (let k = 0; k < count; k++) {
    const f = between(r, 1700, 3900), tau = between(r, 0.03, 0.09);
    const one = struck(contact(r, 0.35, 8000), [1, 1.34, 2.05, 2.7].map((m, i) => ({ freq: f * m * between(r, 0.98, 1.02), tau: tau / (1 + 0.6 * i), gain: 1 / (1 + i) })), 0.4, 0.2);
    mix(out, scaleTo(one, peak, between(r, 0.2, 1)), between(r, 0.004, 0.11));
  }
  return out;
}

/** A hollow vessel under stretched hide. The pitch falls as the slack hide settles, and the hollow booms after it. */
export function drum(r: Rng, shaken: readonly Float32Array[]) {
  const out = seconds(1), low = between(r, 58, 84), slack = between(r, 0.25, 0.5);
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    ph += (2 * Math.PI * low * (1 + slack * Math.exp(-t / 0.03))) / RATE;
    out[i] = Math.min(1, t * 900) * (Math.sin(ph) * Math.exp(-t / 0.2) + 0.6 * Math.sin(1.59 * ph + 1) * Math.exp(-t / 0.12) + 0.45 * Math.sin(2.3 * ph) * Math.exp(-t / 0.08));
  }
  const slap = filter(noise(r, 0.09), "band", between(r, 380, 620), 0.9);
  mix(out, scaleTo(decay(slap, 0.001, 0.016), peak, 0.35), 0);
  const growl = filter(noise(r, 0.8), "band", low * 3, 1.1);
  mix(out, scaleTo(decay(growl, 0.02, 0.17), peak, 0.55), 0);
  mix(out, pick(r, shaken), 0.002, 0.07);
  return out;
}

/** Bands of drummers in many places. A band keeps one beat, the bands do not, and all swell in and out. Closed, so it can loop. */
export function field(r: Rng, drums: readonly Float32Array[], dur: number, bands: number) {
  const out = seconds(dur);
  for (let b = 0; b < bands; b++) {
    const strokes = 8 * Math.round((dur * between(r, 3, 3.8)) / 8), off = r(), far = b < 1 ? 1 : between(r, 0.15, 0.4), wave = 1 + Math.floor(r() * 2), phase = r() * 6.28;
    for (let player = 0; player < 2; player++) {
      const rate = between(r, 0.8, 1.25), late = between(r, 0, 0.05);
      for (let s = 0; s < strokes; s++) {
        const accent = [1, 0.3, 0.45, 0.7, 0.3, 0.8, 0.45, 0.35][s % 8], swell = 0.6 + 0.4 * Math.sin((2 * Math.PI * wave * s) / strokes + phase);
        const t = (((s + off + late + gauss(r) * 0.015 + strokes) % strokes) * dur) / strokes;
        mix(out, pick(r, drums), t, far * accent * swell, rate * between(r, 0.98, 1.02), true);
      }
    }
  }
  return out;
}

/** Strokes in seconds and strength. Invented, like the horn calls: nothing tells us what the drums said. */
const BEATS: Record<Call, readonly (readonly [at: number, loud: number])[]> = {
  advance: [[0, 1], [0.5, 0.6], [0.75, 0.6], [1, 1], [1.5, 0.6], [1.75, 0.6], [2, 1]],
  charge: [...Array.from({ length: 10 }, (_, i) => [0.24 * i, 0.45 + 0.04 * i + (i % 2 ? 0 : 0.15)] as const), [2.55, 1], [2.8, 1]],
  halt: [[0, 1], [0.22, 0.7], [0.9, 1]],
  withdraw: [[0, 1], [0.9, 0.8], [1.8, 0.65], [2.7, 0.5]],
  rally: [[0, 0.7], [0.18, 0.7], [0.36, 1], [1.1, 0.7], [1.28, 0.7], [1.46, 1], [2.2, 1]],
};

/** Three drums at one signal, never quite as one. */
export function signal(r: Rng, drums: readonly Float32Array[], kind: Call) {
  const beats = BEATS[kind], out = seconds(beats[beats.length - 1][0] + 1.2);
  for (let d = 0; d < 3; d++) {
    const late = between(r, 0, 0.025), rate = between(r, 0.85, 1.15), g = between(r, 0.5, 1);
    for (const [at, loud] of beats) mix(out, pick(r, drums), Math.max(0, at + late + gauss(r) * 0.012), loud * g, rate);
  }
  return out;
}
