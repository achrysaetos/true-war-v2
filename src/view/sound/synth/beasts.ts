import { type Rng, RATE, Biquad, between, clamp, curve, decay, drift, filter, mix, noise, peak, pick, scaleTo, seconds } from "./dsp.ts";
import { thud } from "./impacts.ts";
import { utter } from "./voice.ts";

/**
 * An African elephant"s trumpet starts near 300 to 390 Hz. Inside the trunk the loud wave steepens as it does in a trombone, which
 * is what makes it brassy (Gilbert, Dalmont and Potier 2010), and it breaks into rough half-pitches when the beast is wrought up.
 */
export function trumpet(r: Rng) {
  const dur = between(r, 0.9, 1.8), out = seconds(dur + 0.1), top = between(r, 350, 410), torn = drift(r, 0.018), wander = drift(r, 0.09), rough = between(r, 0.7, 0.95);
  const pitch = [[0, 0.62], [0.09, 0.95], [dur * 0.36, 1.12], [dur * 0.71, 1.04], [dur, 0.6]] as const, loud = [[0, 0], [0.05, 0.8], [dur * 0.36, 1], [dur * 0.79, 0.75], [dur, 0]] as const;
  const low = new Biquad("high", 300), mouth = [new Biquad("band", 1000, 1.4), new Biquad("band", 2100, 1.6), new Biquad("band", 3600, 1.8)];
  let phase = 0;
  for (let i = 0; i < dur * RATE; i++) {
    const t = i / RATE, a = curve(loud, t);
    phase += (top * curve(pitch, t) * (1 + 0.02 * wander() + 0.03 * rough * torn())) / RATE;
    const w = 2 * Math.PI * phase, s = Math.sin(w + 1.3 * a * Math.sin(w)) + 0.5 * a * Math.sin(2 * w + 0.6 * a * Math.sin(w)), half = 1 - rough * 0.6 * (0.5 + 0.5 * Math.sin(w / 2)) * clamp(torn() + 0.6, 0, 1);
    const x = low.run(a * half * (s + 0.3 * a * (r() * 2 - 1)));
    out[i] = 0.3 * x + mouth[0].run(x) + 0.9 * mouth[1].run(x) + 0.6 * mouth[2].run(x);
  }
  return out;
}

/**
 * An elephant"s rumble starts below hearing, near 20 Hz; what men hear is its upper partials and the beast"s breath. The pitch here is
 * raised to where small loudspeakers still carry it.
 */
export function rumble(r: Rng) {
  const d = between(r, 1.8, 2.8), f = between(r, 50, 62);
  return filter(utter({
    dur: d, pitch: [[0, f * 0.8], [d * 0.35, f * 1.15], [d, f * 0.72]], vowels: [[0, "u"], [d * 0.4, "o"], [d, "u"]],
    loud: [[0, 0], [d * 0.25, 0.8], [d * 0.5, 1], [d, 0]], effort: 0.3, rough: 0.9, breath: 0.35, tract: 1.7,
  }, r), "low", 900);
}

/** Nearly three tons on a soft round foot: more pressure than knock. */
export function tread(r: Rng) {
  const out = thud(r, 0.6, [[between(r, 60, 90), 0.5, 0.06, 0.8], [between(r, 130, 220), 0.6, 0.045, 0.7]], 0.04);
  mix(out, scaleTo(decay(filter(noise(r, 0.4), "band", between(r, 700, 1500), 0.5), 0.07, 0.07), peak, 0.3), 0.01);
  return out;
}

/** An iron-shod wheel over rough ground, and the loose fittings of the car. */
export function wheels(r: Rng, blades: readonly Float32Array[]) {
  const dur = 7, out = seconds(dur), bed = filter(filter(noise(r, dur), "low", 900), "high", 90), jolt = drift(r, 0.05);
  for (let i = 0; i < out.length; i++) out[i] = bed[i] * (0.5 + 0.35 * Math.abs(jolt()));
  for (let k = 0; k < 45; k++) mix(out, thud(r, 0.25, [[between(r, 180, 320), 1.6, 0.03, 1], [between(r, 500, 900), 1.6, 0.02, 0.7]], 0.005), r() * dur, 0.16 * r(), 1, true);
  for (let k = 0; k < 50; k++) mix(out, scaleTo(pick(r, blades).slice(0, RATE * 0.2), peak, 1), r() * dur, 0.04 * r(), between(r, 1.1, 1.6), true);
  return out;
}
