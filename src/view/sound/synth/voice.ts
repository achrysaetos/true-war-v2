import { type Rng, RATE, Biquad, between, clamp, curve, drift, gauss, pick, rng, seconds } from "./dsp.ts";

export type Vowel = "a" | "o" | "u" | "e" | "i" | "h";

/** Adult male formants in Hz. `h` is a neutral open breath. */
const FORMANTS: Record<Vowel, readonly number[]> = {
  a: [760, 1180, 2550, 3450, 4400],
  o: [560, 880, 2450, 3300, 4300],
  u: [360, 820, 2300, 3200, 4200],
  e: [560, 1780, 2550, 3500, 4400],
  i: [330, 2150, 2900, 3600, 4500],
  h: [620, 1450, 2500, 3500, 4400],
};
const WIDTHS = [95, 115, 170, 260, 330];

export interface Utterance {
  dur: number;
  /** Pitch in Hz over time in seconds. */
  pitch: readonly (readonly [number, number])[];
  vowels: readonly (readonly [number, Vowel])[];
  loud: readonly (readonly [number, number])[];
  /** 0 is a spoken voice, 1 a full shout: harder glottal closure, higher first formant. */
  effort: number;
  /** Torn, uneven vibration, as in a hoarse shout. */
  rough: number;
  breath: number;
  /** Vocal tract length against an average man. */
  tract?: number;
}

/** Samples between two looks at the curves of an utterance. */
const CONTROL = 64;

/**
 * One throat: a glottal pulse train through five moving resonances.
 * Uneven periods and torn vibration do most of the work of sounding like a man under strain.
 */
export function utter(u: Utterance, r: Rng) {
  const out = seconds(u.dur);
  const tract = u.tract ?? 1;
  const y1 = [0, 0, 0, 0, 0], y2 = [0, 0, 0, 0, 0];
  const A = [0, 0, 0, 0, 0], B = [0, 0, 0, 0, 0], C = [0, 0, 0, 0, 0];
  const wander = drift(r, 0.11), slow = drift(r, 0.4), torn = drift(r, 0.012);
  const te = 0.6 - 0.2 * u.effort, tp = te * 0.74, ta = 0.04 - 0.034 * u.effort;
  const edge = Math.exp(2) * Math.sin((Math.PI * te) / tp);
  let phase = 0, period = 0, cycleGain = 1, cyclePitch = 1;
  let hz = curve(u.pitch, 0), loud = curve(u.loud, 0), hzStep = 0, loudStep = 0;
  const hp = new Biquad("high", 90), air = new Biquad("high", 900);
  // Shouting lifts the band around 3 kHz, where the ear is keenest.
  const ring = new Biquad("band", 3100 / tract, 0.7), ringGain = 0.4 + 3.2 * u.effort * u.effort;

  for (let i = 0; i < out.length; i++) {
    if (i % CONTROL === 0) {
      const t = i / RATE, next = (i + CONTROL) / RATE;
      hzStep = (curve(u.pitch, next) - hz) / CONTROL;
      loudStep = (curve(u.loud, next) - loud) / CONTROL;
      const [from, to, p] = vowelAt(u.vowels, t);
      for (let k = 0; k < 5; k++) {
        let f = (FORMANTS[from][k] * (1 - p) + FORMANTS[to][k] * p) / tract;
        if (k === 0) f *= 1 + 0.22 * u.effort;
        const bw = WIDTHS[k] * (1 + 0.35 * u.effort + 0.8 * u.breath);
        C[k] = -Math.exp((-2 * Math.PI * bw) / RATE);
        B[k] = 2 * Math.exp((-Math.PI * bw) / RATE) * Math.cos((2 * Math.PI * f) / RATE);
        A[k] = 1 - B[k] - C[k];
      }
    }
    hz += hzStep; loud += loudStep;
    const f0 = hz * (1 + 0.012 * wander() + 0.018 * slow()) * cyclePitch;
    phase += f0 / RATE;
    if (phase >= 1) {
      phase -= 1;
      period++;
      cyclePitch = 1 + 0.006 * gauss(r) + u.rough * 0.03 * gauss(r);
      const sub = period & 1 ? 1 - 0.55 * u.rough : 1;
      cycleGain = sub * (1 + (0.05 + 0.22 * u.rough) * gauss(r));
    }
    const pulse = phase < te
      ? Math.exp((2 * phase) / te) * Math.sin((Math.PI * phase) / tp)
      : edge * Math.exp(-(phase - te) / ta);
    const hiss = air.run(r() * 2 - 1) * (0.25 + 0.75 * (phase < te ? 1 : 0.3));
    const voiced = (pulse / 7) * cycleGain * (1 + 0.7 * u.rough * torn());
    let x = voiced * (1 - 0.85 * u.breath) + hiss * (0.05 + 0.75 * u.breath);
    x *= loud;
    for (let k = 0; k < 5; k++) {
      const y = A[k] * x + B[k] * y1[k] + C[k] * y2[k];
      y2[k] = y1[k]; y1[k] = y;
      x = y;
    }
    const y = hp.run(x);
    out[i] = y + ringGain * ring.run(y);
  }
  return out;
}

function vowelAt(vs: Utterance["vowels"], t: number): [Vowel, Vowel, number] {
  let i = 0;
  while (i + 1 < vs.length && vs[i + 1][0] <= t) i++;
  if (i + 1 >= vs.length) return [vs[i][1], vs[i][1], 0];
  const [t0, a] = vs[i], [t1, b] = vs[i + 1];
  const hold = 0.45, p = clamp(((t - t0) / (t1 - t0) - hold) / (1 - hold), 0, 1);
  return [a, b, p * p * (3 - 2 * p)];
}

const man = (r: Rng) => between(r, 0.92, 1.1);

export function grunt(r: Rng) {
  const d = between(r, 0.16, 0.34), f = between(r, 125, 210);
  return utter({
    dur: d + 0.08,
    pitch: [[0, f * 1.25], [d * 0.3, f * 1.35], [d, f * 0.75]],
    vowels: [[0, pick(r, ["h", "a", "u"] as const)], [d, pick(r, ["h", "u", "o"] as const)]],
    loud: [[0, 0], [0.018, 1], [d * 0.5, 0.75], [d, 0.12], [d + 0.07, 0]],
    effort: between(r, 0.5, 0.85), rough: between(r, 0.4, 0.8), breath: between(r, 0.2, 0.4), tract: man(r),
  }, r);
}

export function shout(r: Rng) {
  const d = between(r, 0.3, 0.95), f = between(r, 170, 335);
  return utter({
    dur: d + 0.12,
    pitch: [[0, f * 0.8], [d * 0.25, f * 1.12], [d * 0.7, f], [d, f * 0.72]],
    vowels: [[0, pick(r, ["e", "a", "o"] as const)], [d * 0.6, "a"], [d, pick(r, ["o", "a", "e"] as const)]],
    loud: [[0, 0], [0.04, 0.8], [d * 0.3, 1], [d * 0.8, 0.7], [d + 0.1, 0]],
    effort: between(r, 0.8, 1), rough: between(r, 0.25, 0.6), breath: 0.1, tract: man(r),
  }, r);
}

export function hurt(r: Rng) {
  const d = between(r, 0.3, 0.7), f = between(r, 230, 340);
  return utter({
    dur: d + 0.15,
    pitch: [[0, f], [0.07, f * 1.3], [d, f * 0.55]],
    vowels: [[0, "a"], [d * 0.5, pick(r, ["a", "e"] as const)], [d, "h"]],
    loud: [[0, 0], [0.03, 1], [d * 0.4, 0.6], [d, 0.12], [d + 0.13, 0]],
    effort: 0.8, rough: between(r, 0.5, 0.8), breath: 0.3, tract: man(r),
  }, r);
}

export function pant(r: Rng) {
  const out = utter({
    dur: 1.5, pitch: [[0, 110]], vowels: [[0, "h"], [0.5, "a"], [0.9, "e"], [1.4, "h"]],
    loud: [[0, 0], [0.12, 1], [0.42, 0.25], [0.6, 0], [0.72, 0], [0.95, 0.6], [1.25, 0.2], [1.45, 0]],
    effort: 0, rough: 0, breath: 1, tract: man(r),
  }, r);
  return out;
}

/** A man who sees it going wrong: an open cry that sinks and loses its strength. */
export function wail(r: Rng) {
  const d = between(r, 1.3, 2.2), f = between(r, 215, 320);
  return utter({
    dur: d,
    pitch: [[0, f * 0.9], [d * 0.15, f * 1.08], [d * 0.4, f * 0.92], [d, f * 0.45]],
    vowels: [[0, "o"], [d * 0.3, "a"], [d * 0.75, "o"], [d, "u"]],
    loud: [[0, 0], [d * 0.12, 1], [d * 0.45, 0.8], [d * 0.8, 0.25], [d, 0]],
    effort: between(r, 0.5, 0.75), rough: between(r, 0.2, 0.5), breath: 0.25, tract: man(r),
  }, r);
}

/** Low talk of men waiting. Syllables without words. */
export function mutter(r: Rng) {
  const vowels: [number, Vowel][] = [], loud: [number, number][] = [[0, 0]], pitch: [number, number][] = [];
  const f = between(r, 100, 150), n = 4 + Math.floor(r() * 6);
  let t = 0.02;
  for (let i = 0; i < n; i++) {
    const s = between(r, 0.11, 0.22);
    vowels.push([t, pick(r, ["a", "o", "e", "i", "u"] as const)]);
    pitch.push([t, f * between(r, 0.85, 1.25) * (1 - (0.15 * i) / n)]);
    loud.push([t + s * 0.3, between(r, 0.5, 1)], [t + s * 0.9, 0.08]);
    t += s;
  }
  loud.push([t + 0.05, 0]);
  return utter({ dur: t + 0.06, vowels, loud, pitch, effort: 0.25, rough: 0.15, breath: 0.2, tract: man(r) }, r);
}

export type CryStyle = "roman" | "gaul" | "libyan" | "iberian" | "numidian" | "greek" | "macedonian" | "persian" | "parthian" | "german";

/** One man's part in his people's war cry. The crowd is laid over it elsewhere. */
export function cry(style: CryStyle, seed: number) {
  const r = rng(seed), tract = man(r);
  const f = between(r, 0.88, 1.14);
  switch (style) {
    // A short shared shout, cut off together.
    case "roman": return utter({
      dur: 1.25, pitch: [[0, 185 * f], [0.12, 250 * f], [0.8, 262 * f], [1.2, 190 * f]],
      vowels: [[0, "e"], [0.3, "a"], [1.2, "a"]],
      loud: [[0, 0], [0.06, 1], [0.8, 0.95], [1.05, 0.25], [1.22, 0]],
      effort: 0.95, rough: 0.3, breath: 0.08, tract,
    }, r);
    // A long climbing howl that every man ends in his own time.
    case "gaul": {
      const d = between(r, 2.4, 3.8);
      return utter({
        dur: d, pitch: [[0, 170 * f], [d * 0.45, 300 * f], [d * 0.65, 350 * f], [d * 0.8, 300 * f], [d, 180 * f]],
        vowels: [[0, "u"], [d * 0.35, "o"], [d * 0.6, "a"], [d, "o"]],
        loud: [[0, 0], [d * 0.2, 0.6], [d * 0.6, 1], [d * 0.85, 0.6], [d, 0]],
        effort: 0.9, rough: between(r, 0.3, 0.75), breath: 0.12, tract,
      }, r);
    }
    // Two deep beats.
    case "libyan": return utter({
      dur: 1.5, pitch: [[0, 150 * f], [0.3, 165 * f], [0.55, 140 * f], [0.62, 195 * f], [1.1, 205 * f], [1.45, 140 * f]],
      vowels: [[0, "o"], [0.5, "u"], [0.62, "a"], [1.4, "o"]],
      loud: [[0, 0], [0.04, 0.9], [0.32, 0.8], [0.5, 0.05], [0.6, 0.1], [0.66, 1], [1.1, 0.8], [1.45, 0]],
      effort: 0.85, rough: 0.3, breath: 0.08, tract: tract * 1.04,
    }, r);
    // Quick hard yells, repeated.
    case "iberian": {
      const loud: [number, number][] = [[0, 0]], pitch: [number, number][] = [], vowels: [number, Vowel][] = [];
      for (let i = 0; i < 3; i++) {
        const t = 0.02 + i * between(r, 0.42, 0.5);
        pitch.push([t, 260 * f], [t + 0.1, 380 * f], [t + 0.3, 280 * f]);
        vowels.push([t, "e"], [t + 0.2, "a"]);
        loud.push([t + 0.03, 1], [t + 0.2, 0.7], [t + 0.33, 0.03]);
      }
      loud.push([1.55, 0]);
      return utter({ dur: 1.6, pitch, vowels, loud, effort: 0.95, rough: 0.35, breath: 0.08, tract }, r);
    }
    // The paean, sung together and low, on the cry it is named for: ie paian.
    case "greek": {
      const low = 118 * (r() < 0.3 ? 2 : 1), g = between(r, 0.992, 1.008);
      const sung: [number, number, Vowel][] = [[0, 1, "i"], [0.7, 1.125, "e"], [1.5, 1.333, "a"], [2.3, 1.5, "i"], [2.75, 1.333, "a"], [3.9, 1.125, "a"], [4.4, 1, "a"]];
      const pitch = sung.flatMap(([t, n], i) => [[t + 0.06, low * n * g], [(sung[i + 1]?.[0] ?? 5) - 0.04, low * n * g]] as [number, number][]);
      const loud = sung.flatMap(([t], i) => [[t, i ? 0.55 : 0], [t + 0.09, 1], [(sung[i + 1]?.[0] ?? 5) - 0.08, 0.8]] as [number, number][]);
      return utter({ dur: 5.2, pitch, vowels: sung.map(([t, , w]) => [t, w]), loud: [...loud, [5.15, 0]], effort: 0.6, rough: 0.12, breath: 0.1, tract }, r);
    }
    // "Alalalalai": short beats of the tongue, then the last one held, each man at his own pitch.
    case "macedonian": {
      const f = 165 * 2 ** r(), beat = 0.17, held = 5 * beat, d = held + between(r, 0.5, 1), loud: [number, number][] = [[0, 0]], vowels: [number, Vowel][] = [];
      for (let t = 0; t < held - 0.01; t += beat) {
        loud.push([t + 0.03, 1], [t + 0.1, 0.8], [t + beat, 0.6]);
        vowels.push([t + 0.02, "e"], [t + 0.06, "a"]);
      }
      return utter({
        dur: d, pitch: [[0, f], [held + 0.12, 1.1 * f], [d - 0.3, 1.05 * f], [d, 0.8 * f]], vowels: [...vowels, [held + 0.35, "a"], [d - 0.1, "i"]],
        loud: [...loud, [held + 0.05, 1], [d - 0.3, 0.7], [d, 0]], effort: 0.95, rough: between(r, 0.15, 0.3), breath: 0.12, tract,
      }, r);
    }
    // Each man for himself: two rough surges that rise and fall away.
    case "persian": {
      const f = between(r, 150, 260), pitch: [number, number][] = [], loud: [number, number][] = [[0, 0]], vowels: [number, Vowel][] = [];
      let t = 0.02;
      for (let surge = 0; surge < 2; surge++) {
        const d = between(r, 0.7, 1.4);
        pitch.push([t, f * 0.85], [t + d * 0.3, f * between(r, 1.15, 1.4)], [t + d * 0.95, f * 0.8]);
        loud.push([t + 0.05, 1], [t + d * 0.6, 0.7], [t + d * 0.93, 0.05]);
        vowels.push([t, "h"], [t + 0.07, pick(r, ["a", "o"] as const)], [t + d * 0.8, pick(r, ["a", "e"] as const)]);
        t += d;
      }
      return utter({ dur: t + 0.02, pitch, loud: [...loud, [t, 0]], vowels, effort: 0.95, rough: between(r, 0.2, 0.9), breath: 0.12, tract }, r);
    }
    // The barritus: a hum behind the shield that swells to a roar, broken and harsh, each man in his own throat.
    case "german": {
      const low = between(r, 78, 122), d = between(r, 5.6, 6.6), beat = between(r, 0.2, 0.34), loud: [number, number][] = [[0, 0]];
      for (let t = 0.25; t < d - 0.5; t += beat) { const a = 0.12 + 0.88 * (t / (d - 0.5)) ** 1.7; loud.push([t, a], [t + 0.55 * beat, 0.78 * a]); }
      loud.push([d - 0.35, 1], [d, 0]);
      return utter({
        dur: d, pitch: [[0, low], [d * 0.5, low * 1.12], [d * 0.85, low * 1.5], [d, low * 1.2]], vowels: [[0, "u"], [d * 0.45, "u"], [d * 0.7, "o"], [d * 0.9, "a"], [d, "o"]],
        loud, effort: 0.8, rough: between(r, 0.35, 0.65), breath: 0.05, tract: tract * 1.06,
      }, r);
    }
    // Two hoarse barks and a falling yell, each rider in his own time.
    case "parthian": {
      const a = between(r, 0.26, 0.4), b = a + between(r, 0.26, 0.4), d = b + between(r, 0.5, 0.9), top = between(r, 210, 330);
      return utter({
        dur: d, pitch: [[0, 0.7 * top], [0.06, top], [a - 0.06, 0.75 * top], [a, 0.8 * top], [a + 0.06, 1.05 * top], [b - 0.06, 0.8 * top], [b + 0.08, 1.2 * top], [d, 0.6 * top]],
        vowels: [[0, "h"], [0.05, "a"], [a, "h"], [a + 0.05, "a"], [b, "h"], [b + 0.08, "a"], [d, "o"]],
        loud: [[0, 0], [0.04, 0.9], [a - 0.08, 0.4], [a - 0.02, 0], [a + 0.04, 1], [b - 0.08, 0.4], [b - 0.02, 0], [b + 0.05, 1], [d - 0.2, 0.4], [d, 0]],
        effort: 0.95, rough: between(r, 0.4, 0.85), breath: 0.16, tract,
      }, r);
    }
    // High, thin and trembling, made to carry between horsemen.
    case "numidian": {
      const loud: [number, number][] = [[0, 0]], d = between(r, 1.2, 1.9), beat = between(r, 0.085, 0.105);
      for (let t = 0.05; t < d - 0.1; t += beat) loud.push([t, 1], [t + beat * 0.6, 0.25]);
      loud.push([d, 0]);
      return utter({
        dur: d, pitch: [[0, 430 * f], [d * 0.4, 560 * f], [d, 470 * f]], vowels: [[0, "i"], [d * 0.5, "e"], [d, "i"]],
        loud, effort: 0.8, rough: 0.1, breath: 0.1, tract: tract * 0.95,
      }, r);
    }
  }
}

export function whinny(r: Rng) {
  const d = between(r, 0.9, 1.4), f = between(r, 700, 950);
  const pitch: [number, number][] = [], loud: [number, number][] = [[0, 0]];
  for (let t = 0; t < d; t += 0.04) {
    const p = t / d, shake = Math.sin(t * 2 * Math.PI * 11) * (0.03 + 0.12 * p);
    pitch.push([t, f * (0.7 + 1.1 * Math.sin(Math.PI * Math.min(1, p * 1.1 + 0.12))) * (1 + shake)]);
    loud.push([t + 0.02, (1 - p) ** 0.7 * (1 + 2.2 * shake)]);
  }
  loud.push([d, 0]);
  return utter({ dur: d, pitch, loud, vowels: [[0, "i"], [d * 0.4, "e"], [d, "h"]], effort: 0.7, rough: 0.9, breath: 0.4, tract: 1.45 }, r);
}

export function snort(r: Rng) {
  const d = between(r, 0.5, 0.8), out = seconds(d), lo = new Biquad("band", 420, 0.8), hi = new Biquad("band", 1700, 0.9);
  const flap = between(r, 24, 34);
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, x = r() * 2 - 1;
    const env = Math.min(1, t / 0.03) * Math.exp(-t * 5) * (0.45 + 0.55 * Math.abs(Math.sin(Math.PI * flap * t)));
    out[i] = (lo.run(x) * 1.6 + hi.run(x) * 0.7) * env;
  }
  return out;
}

/** How each people is glad, all guesses: pitch in Hz, the whoops one man gives, seconds for each, and the vowels it opens and ends on. */
const JOY: Record<CryStyle, { hz: number; whoops: number; each: number; from: Vowel; to: Vowel; tremble?: boolean }> = {
  roman: { hz: 250, whoops: 2, each: 0.95, from: "i", to: "o" },
  gaul: { hz: 290, whoops: 2, each: 1, from: "u", to: "a" },
  libyan: { hz: 220, whoops: 3, each: 0.7, from: "a", to: "e" },
  iberian: { hz: 330, whoops: 4, each: 0.5, from: "i", to: "a" },
  greek: { hz: 265, whoops: 4, each: 0.48, from: "a", to: "a" },
  macedonian: { hz: 280, whoops: 4, each: 0.5, from: "a", to: "i" },
  persian: { hz: 240, whoops: 2, each: 0.9, from: "o", to: "a" },
  parthian: { hz: 320, whoops: 4, each: 0.45, from: "h", to: "a" },
  german: { hz: 200, whoops: 2, each: 1.05, from: "o", to: "u" },
  numidian: { hz: 470, whoops: 2, each: 0.9, from: "i", to: "e", tremble: true },
};

/** One man cheering a victory. Each whoop leaps up and hangs there, where a war cry drives or climbs together. */
export function rejoice(style: CryStyle, r: Rng) {
  const { hz, whoops, each, from, to, tremble } = JOY[style], f = hz * between(r, 0.8, 1.25);
  const pitch: [number, number][] = [], loud: [number, number][] = [[0, 0]], vowels: [number, Vowel][] = [];
  let t = 0.02;
  for (let i = 0; i < whoops; i++) {
    const d = each * between(r, 0.8, 1.25), top = f * between(r, 1.15, 1.45);
    pitch.push([t, f * 0.8], [t + d * 0.25, top], [t + d * 0.75, top * 0.96], [t + d * 0.95, f * 0.9]);
    vowels.push([t, from], [t + d * 0.35, to]);
    if (tremble) for (let s = 0; s < d * 0.85; s += 0.095) loud.push([t + s, 1], [t + s + 0.055, 0.3]);
    else loud.push([t + 0.05, 0.9], [t + d * 0.7, 1]);
    loud.push([t + d * 0.92, 0.04]);
    t += d;
  }
  loud.push([t, 0]);
  return utter({ dur: t + 0.02, pitch, loud, vowels, effort: 0.9, rough: between(r, 0.1, 0.45), breath: 0.1, tract: man(r) }, r);
}
