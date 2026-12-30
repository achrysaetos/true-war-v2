import { type Rng, RATE, Biquad, between, clamp, drift, gauss, rng, seconds } from "./dsp.ts";

export type HornName = "cornu" | "tuba" | "carnyx" | "clayHorn" | "longTrumpet";

/**
 * How well we know each instrument, kept with the numbers:
 *
 * cornu        Pompeii originals averaged 3.4 m and one played in G (Barton; Caussé, IRCAM). Notes are the harmonic series on G1.
 * tuba         Straight bronze trumpet, about 1.3 m assumed here, giving a series on C3. It is said to have had only a few usable notes.
 * carnyx       Playing frequencies measured on John Kenny's Deskford reconstruction (Campbell and Kenny, 2012): 77, 169.5, 266, 526,
 *              623 and 696 Hz. They are not a harmonic series, which is the source of its strangeness. The same paper gives the
 *              radiation dip near 1500 Hz and the two peaks between 2000 and 3000 Hz.
 * clayHorn     Coiled pottery horns are known from Numantia, a century later and from another people of Spain. Pitch is a guess.
 * longTrumpet  Stands in for Carthage's African foot. Nothing about their instruments is known; this is a guess.
 */
interface Horn {
  notes: readonly number[];
  /** How far the wave steepens on its way down the tube at full blast. Bright brass is near 1. */
  steep: number;
  /** Radiation peaks: frequency, Q, gain. */
  peaks: readonly (readonly [number, number, number])[];
  bell: number;
  top: number;
  /** Loose parts: the carnyx's wooden tongue and hinged jaw. */
  rattle: number;
  wobble: number;
  breath: number;
}

const series = (f: number, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => f * (from + i));

export const HORNS: Record<HornName, Horn> = {
  cornu: { notes: series(49, 3, 10), steep: 0.72, peaks: [[620, 1.2, 0.8], [1300, 1.5, 0.5]], bell: 260, top: 6200, rattle: 0, wobble: 0.004, breath: 0.03 },
  tuba: { notes: series(131, 2, 6), steep: 0.93, peaks: [[1150, 1.4, 0.9], [2300, 1.8, 0.7]], bell: 420, top: 9000, rattle: 0, wobble: 0.005, breath: 0.05 },
  carnyx: { notes: [77, 169.5, 266, 526, 623, 696], steep: 0.88, peaks: [[2150, 3.5, 1.5], [2800, 3.5, 1.4], [480, 1.2, 0.8]], bell: 170, top: 7500, rattle: 0.5, wobble: 0.013, breath: 0.07 },
  clayHorn: { notes: series(88, 2, 6), steep: 0.42, peaks: [[430, 1.6, 1], [900, 2, 0.5]], bell: 150, top: 2600, rattle: 0, wobble: 0.012, breath: 0.12 },
  longTrumpet: { notes: series(104, 2, 6), steep: 0.8, peaks: [[780, 1.3, 0.9], [1700, 1.8, 0.6]], bell: 300, top: 6500, rattle: 0, wobble: 0.007, breath: 0.06 },
};

/** note: index into the horn's playable notes. slide: seconds spent gliding in from the previous note. */
export interface Note { note: number; dur: number; gap?: number; loud?: number; slide?: number; shake?: number }

export function callLength(notes: readonly Note[]) {
  return notes.reduce((s, n) => s + n.dur + (n.gap ?? 0.04), 0) + 0.35;
}

/**
 * A lip-driven horn. The mouthpiece wave is a few harmonics; the loud part of the wave travels faster than the quiet part,
 * so it steepens along the tube. Writing that as a phase shift by the wave's own pressure gives brass its blaze when blown hard.
 */
export function blow(name: HornName, notes: readonly Note[], seed: number) {
  const horn = HORNS[name], r = rng(seed);
  const out = seconds(callLength(notes));
  const tune = 1 + 0.006 * gauss(r), style = between(r, 0.9, 1.1);
  const lip = drift(r, 0.05), arm = drift(r, 0.35), tongue = drift(r, 0.008);
  let phase = r(), at = 0, last = horn.notes[notes[0].note];
  const pressure = new Float32Array(out.length);
  const tremble = between(r, 5.2, 6.4);

  for (const n of notes) {
    const target = horn.notes[n.note], start = Math.round(at * RATE), len = Math.round(n.dur * RATE);
    const attack = between(r, 0.028, 0.05) * style, scoop = between(r, 0.03, 0.07);
    const slide = n.slide ?? 0.02, loud = n.loud ?? 0.9;
    const release = Math.min(0.12, n.dur * 0.35), total = len + Math.round(0.03 * RATE);
    for (let i = 0; i < total && start + i < out.length; i++) {
      const t = i / RATE;
      const glide = clamp(t / slide, 0, 1);
      let f = last * Math.pow(target / last, glide * glide * (3 - 2 * glide));
      f *= tune * (1 - scoop * Math.exp(-t / 0.035)) * (1 + horn.wobble * (0.6 * lip() + arm()));
      const shake = (n.shake ?? 0) * Math.sin(2 * Math.PI * tremble * t) * clamp((t - 0.15) / 0.3, 0, 1);
      f *= 1 + 0.02 * shake;
      const up = clamp(t / attack, 0, 1), down = clamp((n.dur + 0.03 - t) / release, 0, 1);
      const swell = 0.82 + 0.18 * Math.sin(Math.PI * clamp(t / n.dur, 0, 1));
      const amp = loud * up * (2 - up) * down * swell * (1 + 0.25 * shake) * (1 + 0.05 * lip());
      phase += f / RATE;
      phase -= Math.floor(phase);
      const w = 2 * Math.PI * phase;
      const k = horn.steep * amp * amp;
      const s = Math.sin(w), bent = w + k * s;
      const tone = Math.sin(bent) + (0.42 * amp + 0.1) * Math.sin(2 * bent + 0.3) + 0.24 * amp * Math.sin(3 * bent + 0.7);
      const air = (r() * 2 - 1) * horn.breath * (0.5 + 1.8 * Math.exp(-t / 0.03));
      const loose = 1 - horn.rattle * amp * Math.max(0, tongue()) * (s > 0.2 ? 1 : 0.2);
      pressure[start + i] += amp * (tone * loose + air);
    }
    last = target;
    at += n.dur + (n.gap ?? 0.04);
  }

  const bell = new Biquad("high", horn.bell, 0.6), top = new Biquad("low", horn.top, 0.6);
  const peaks = horn.peaks.map(([f, q, g]) => [new Biquad("band", f, q), g] as const);
  for (let i = 0; i < out.length; i++) {
    const x = bell.run(pressure[i]);
    let y = 0.5 * x;
    for (const [f, g] of peaks) y += g * f.run(x);
    out[i] = top.run(y);
  }
  return out;
}

export type Call = "advance" | "charge" | "halt" | "withdraw" | "rally";

/** What each people blows for each order. The tunes are invented: no melody from these armies survives. */
export const CALLS: Record<HornName, Record<Call, readonly Note[]>> = {
  cornu: {
    advance: [{ note: 1, dur: 0.5 }, { note: 3, dur: 0.3 }, { note: 5, dur: 1.5, loud: 1, slide: 0.05 }],
    charge: [{ note: 3, dur: 0.16 }, { note: 3, dur: 0.16 }, { note: 5, dur: 0.32 }, { note: 5, dur: 0.16 }, { note: 7, dur: 1.4, loud: 1 }],
    halt: [{ note: 5, dur: 0.4 }, { note: 1, dur: 1.5, slide: 0.06 }],
    withdraw: [{ note: 5, dur: 0.6 }, { note: 3, dur: 0.6 }, { note: 1, dur: 0.6 }, { note: 0, dur: 1.5 }],
    rally: [{ note: 1, dur: 0.25 }, { note: 5, dur: 0.8, gap: 0.12 }, { note: 1, dur: 0.25 }, { note: 5, dur: 0.8, gap: 0.12 }, { note: 7, dur: 1.4, loud: 1 }],
  },
  tuba: {
    advance: [{ note: 1, dur: 0.22 }, { note: 1, dur: 0.22 }, { note: 2, dur: 1.2, loud: 1 }],
    charge: [{ note: 1, dur: 0.11 }, { note: 1, dur: 0.11 }, { note: 1, dur: 0.11 }, { note: 2, dur: 0.3 }, { note: 1, dur: 0.11 }, { note: 2, dur: 0.11 }, { note: 3, dur: 1.5, loud: 1 }],
    halt: [{ note: 2, dur: 0.3, gap: 0.1 }, { note: 1, dur: 1.1 }],
    withdraw: [{ note: 2, dur: 0.5 }, { note: 1, dur: 0.5 }, { note: 2, dur: 0.5 }, { note: 1, dur: 1.2 }],
    rally: [{ note: 1, dur: 0.2 }, { note: 2, dur: 0.2 }, { note: 3, dur: 0.7, gap: 0.15 }, { note: 1, dur: 0.2 }, { note: 2, dur: 0.2 }, { note: 3, dur: 1.2, loud: 1 }],
  },
  carnyx: {
    advance: [{ note: 1, dur: 1.1, shake: 0.5 }, { note: 2, dur: 1.9, slide: 0.35, shake: 1, loud: 1 }],
    charge: [{ note: 2, dur: 0.5 }, { note: 3, dur: 0.9, slide: 0.2, loud: 1 }, { note: 4, dur: 0.35, slide: 0.08 }, { note: 5, dur: 1.5, slide: 0.12, shake: 1.6, loud: 1 }],
    halt: [{ note: 2, dur: 0.6 }, { note: 1, dur: 1.8, slide: 0.4, shake: 0.8 }],
    withdraw: [{ note: 3, dur: 0.6 }, { note: 2, dur: 0.8, slide: 0.3 }, { note: 1, dur: 1.7, slide: 0.4 }],
    rally: [{ note: 1, dur: 0.6 }, { note: 2, dur: 0.6, slide: 0.15 }, { note: 3, dur: 2, slide: 0.35, shake: 1.4, loud: 1 }],
  },
  clayHorn: {
    advance: [{ note: 1, dur: 0.7 }, { note: 2, dur: 1.4, slide: 0.12 }],
    charge: [{ note: 2, dur: 0.25 }, { note: 2, dur: 0.25 }, { note: 3, dur: 1.4, slide: 0.1, loud: 1 }],
    halt: [{ note: 2, dur: 0.4 }, { note: 0, dur: 1.4, slide: 0.15 }],
    withdraw: [{ note: 2, dur: 0.7 }, { note: 1, dur: 0.7 }, { note: 0, dur: 1.3 }],
    rally: [{ note: 1, dur: 0.4 }, { note: 3, dur: 0.7, gap: 0.1 }, { note: 1, dur: 0.4 }, { note: 3, dur: 1.2 }],
  },
  longTrumpet: {
    advance: [{ note: 0, dur: 0.6 }, { note: 1, dur: 1.5, loud: 1 }],
    charge: [{ note: 1, dur: 0.18 }, { note: 1, dur: 0.18 }, { note: 2, dur: 0.18 }, { note: 1, dur: 0.18 }, { note: 2, dur: 1.5, loud: 1 }],
    halt: [{ note: 1, dur: 0.35 }, { note: 0, dur: 1.5 }],
    withdraw: [{ note: 2, dur: 0.7 }, { note: 1, dur: 0.7 }, { note: 0, dur: 1.4 }],
    rally: [{ note: 0, dur: 0.3 }, { note: 1, dur: 0.3 }, { note: 2, dur: 0.8, gap: 0.1 }, { note: 0, dur: 0.3 }, { note: 2, dur: 1.3, loud: 1 }],
  },
};

/** Two or three players who never quite agree. */
export function ensemble(name: HornName, kind: Call, players: number, r: Rng) {
  const notes = CALLS[name][kind], out = seconds(callLength(notes) + 0.4);
  for (let p = 0; p < players; p++) {
    const one = blow(name, notes, Math.floor(r() * 1e9));
    const o = Math.round(between(r, 0, 0.07) * p * RATE), g = 1 / (1 + 0.35 * p);
    for (let i = 0; i < one.length && i + o < out.length; i++) out[i + o] += one[i] * g;
  }
  return out;
}
