import { type Mode, type Rng, RATE, Biquad, between, contact, decay, filter, gauss, mix, noise, peak, scaleTo, seconds, struck } from "./dsp.ts";

const spread = (r: Rng, n: number, lo: number, hi: number, tau: number, tilt: number): Mode[] =>
  Array.from({ length: n }, () => {
    const p = r(), freq = lo * Math.pow(hi / lo, p);
    return { freq, tau: tau * Math.pow(lo / freq, 0.45) * between(r, 0.6, 1.5), gain: Math.pow(lo / freq, tilt) * between(r, 0.3, 1) };
  });

type Band = readonly [freq: number, q: number, tau: number, gain: number];

/** Damped things have no clear note. Noise through broad resonances, each dying at its own rate, knocks without ringing. */
export function thud(r: Rng, dur: number, bands: readonly Band[], attack = 0.0008) {
  const out = seconds(dur);
  for (const [f, q, tau, gain] of bands) {
    const b = filter(noise(r, Math.min(dur, tau * 8 + 0.01)), "band", f * between(r, 0.88, 1.14), q);
    mix(out, scaleTo(decay(b, attack, tau * between(r, 0.8, 1.25)), peak, 1), 0, gain * between(r, 0.75, 1.25));
  }
  return out;
}

/** Iron held in a fist is damped at once: a hard clack with a trace of ring, never a film sword's chime. */
export function blades(r: Rng) {
  const modes = spread(r, 30, 900, 7500, between(r, 0.022, 0.05), 0.45);
  const out = seconds(0.6);
  let t = 0.001;
  const knocks = 1 + Math.floor(r() * 3);
  for (let k = 0; k < knocks; k++) {
    mix(out, struck(contact(r, between(r, 0.4, 1), 9000), modes, 0.55, 0.9), t, k ? between(r, 0.25, 0.6) : 1);
    t += between(r, 0.012, 0.05);
  }
  if (r() < 0.4) {
    const scrape = filter(noise(r, 0.22), "band", between(r, 3200, 5200), 2.5);
    mix(out, decay(scrape, 0.04, 0.05), 0.02, 0.35);
  }
  return filter(out, "high", 500);
}

/** Layered wood under hide and felt. */
export function shieldWood(r: Rng, size: number) {
  return thud(r, 0.35, [
    [120 / size, 1.4, 0.045, 1], [250 / size, 1.5, 0.03, 0.9], [540 / size, 1.4, 0.016, 0.5],
    [1500, 0.8, 0.011, 0.45], [3600, 0.7, 0.007, 0.4],
  ]);
}

export function shieldBoss(r: Rng) {
  const out = shieldWood(r, 1);
  scaleTo(out, peak, 0.7);
  const ring = struck(contact(r, 0.6, 7500), spread(r, 11, 620, 6200, between(r, 0.05, 0.1), 0.5), 0.45, 0.3);
  mix(out, scaleTo(ring, peak, 0.7), 0.0005);
  return out;
}

export function helmet(r: Rng) {
  const base = between(r, 820, 1200);
  const modes = [1, 1.51, 2.09, 2.73, 3.62, 4.9].map((k, i) => ({ freq: base * k * between(r, 0.97, 1.03), tau: 0.085 / (1 + i * 0.4), gain: 1 / (1 + i * 0.4) }));
  const out = struck(contact(r, 0.7, 7000), modes, 0.5, 0.35);
  mix(out, struck(contact(r, 4, 900), [{ freq: 170, tau: 0.02, gain: 1 }], 0.2, 0.4), 0, 0.6);
  return out;
}

/** Many tiny rings moving over a body: a hiss of pinpricks over a soft thud. */
export function mail(r: Rng) {
  const out = thud(r, 0.4, [[120, 1.2, 0.03, 1], [420, 1.2, 0.014, 0.5]], 0.002);
  scaleTo(out, peak, 0.6);
  jingle(out, r, 45, 0.05, 0.3);
  return out;
}

function jingle(out: Float32Array, r: Rng, count: number, tau: number, gain: number) {
  for (let i = 0; i < count; i++) {
    const t = between(r, 0.0015, 0.006), one = filter(noise(r, t * 7), "band", between(r, 2800, 8500), between(r, 2, 7));
    mix(out, scaleTo(decay(one, 0.0003, t), peak, 1), -Math.log(1 - r()) * tau, gain * between(r, 0.1, 1) ** 1.6);
  }
}

export function flesh(r: Rng) {
  return thud(r, 0.3, [[95, 1.2, 0.03, 1], [240, 1.4, 0.022, 0.6], [900, 0.8, 0.014, 0.35], [2400, 0.8, 0.008, 0.16]], 0.003);
}

/** The iron shank of a pilum quivers in the wood after it strikes. */
export function javelinShield(r: Rng) {
  const out = seconds(0.9);
  mix(out, scaleTo(shieldWood(r, 0.95), peak, 0.8), 0);
  mix(out, struck(contact(r, 0.5, 6000), spread(r, 7, 500, 3000, 0.012, 0.4), 0.12, 0.8), 0.001, 0.5);
  const buzz = between(r, 26, 38), tone = between(r, 190, 270);
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, a = Math.exp(-t * 6);
    ph += (tone * (1 + 0.05 * a * Math.sin(2 * Math.PI * buzz * t))) / RATE;
    out[i] += 0.13 * a * Math.min(1, t * 60) * Math.sin(2 * Math.PI * ph) * (0.35 + 0.65 * Math.abs(Math.sin(Math.PI * buzz * t)));
  }
  return out;
}

/** Dry August soil thrown or crushed. */
function crumbs(out: Float32Array, r: Rng, count: number, tau: number, gain: number) {
  for (let i = 0; i < count; i++) {
    const g = noise(r, between(r, 0.002, 0.007));
    filter(decay(g, 0.0004, 0.0016), "band", between(r, 900, 4200), 1.2);
    mix(out, g, -Math.log(1 - r()) * tau, gain * between(r, 0.2, 1) * 3);
  }
}

/** A light shaft stopping dead in wood and hide: a hard tick, a small knock and a short shiver. */
export function arrowShield(r: Rng) {
  const out = thud(r, 0.3, [[330, 1.6, 0.016, 0.8], [760, 1.5, 0.011, 1], [2100, 1, 0.006, 0.8], [5200, 0.8, 0.003, 0.5]]);
  const f = between(r, 75, 120), shiver = filter(noise(r, 0.16), "band", between(r, 900, 1500), 3);
  for (let i = 0; i < shiver.length; i++) { const t = i / RATE; shiver[i] *= Math.exp(-t / 0.035) * (0.5 + 0.5 * Math.sin(2 * Math.PI * f * t)); }
  mix(out, scaleTo(shiver, peak, 0.22), 0.002);
  return out;
}

/** Something thrown passing overhead: closer in pitch to a breath than a whistle, except the sling bullet, which hums. */
export function pass(r: Rng, kind: "javelin" | "sling" | "arrow") {
  const d = kind === "javelin" ? 0.75 : 0.5, out = seconds(d);
  const from = { javelin: 850, sling: 1500, arrow: 2600 }[kind] * between(r, 0.85, 1.15);
  const a = new Biquad("band", from, 2), hum = kind === "sling" ? 0.5 : 0.05, tone = kind === "sling" ? between(r, 380, 560) : from * 0.5;
  let ph = 0;
  for (let i = 0; i < out.length; i++) {
    const p = i / out.length, close = Math.exp(-(((p - 0.5) / 0.17) ** 2)), bend = 1.12 - 0.24 / (1 + Math.exp(-(p - 0.5) * 22));
    if (i % 32 === 0) a.set("band", from * bend, kind === "arrow" ? 3.5 : 1.8);
    ph += (tone * bend) / RATE;
    out[i] = close * (a.run(r() * 2 - 1) + hum * Math.sin(2 * Math.PI * ph) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 47 * p * d)));
  }
  return out;
}

export function bodyFall(r: Rng, geared: boolean) {
  const out = seconds(1.1);
  const knee = thud(r, 0.25, [[90, 1.2, 0.03, 1], [380, 1, 0.014, 0.4]], 0.004);
  const trunk = thud(r, 0.45, [[62, 1.1, 0.06, 1], [150, 1.2, 0.04, 0.8], [480, 1, 0.022, 0.35], [1700, 0.7, 0.02, 0.12]], 0.005);
  const t = between(r, 0.12, 0.25);
  mix(out, scaleTo(knee, peak, 0.5), 0.005);
  mix(out, scaleTo(trunk, peak, 1), t);
  if (geared) {
    mix(out, scaleTo(shieldWood(r, 1.05), peak, 0.5), t + between(r, 0.05, 0.16));
    const rattle = seconds(0.5);
    jingle(rattle, r, 28, 0.09, 0.35);
    mix(out, rattle, t, 0.6);
  }
  const soil = seconds(0.5);
  crumbs(soil, r, 40, 0.09, 0.12);
  mix(out, soil, t, 0.8);
  return out;
}

export function hoof(r: Rng) {
  const out = thud(r, 0.26, [[100, 1.2, 0.02, 0.4], [270, 2, 0.018, 0.5], [820, 6, 0.018, 1], [1500, 6, 0.011, 0.7], [2900, 2, 0.006, 0.3]], 0.001);
  scaleTo(out, peak, 0.9);
  crumbs(out, r, 12, 0.025, 0.12);
  return out;
}

/** One foot on dry ground: the heel's weight, earth crushed as it rolls, the toe pushing off, and what the man carries. */
export function footfall(r: Rng, geared: boolean) {
  const out = seconds(0.34);
  mix(out, thud(r, 0.12, [[95, 1.1, 0.016, 1], [260, 1, 0.012, 0.4]], 0.008), 0, 0.42);
  const roll = between(r, 0.07, 0.11);
  crush(out, r, 0.004, roll, 0.5, between(r, 1700, 2600));
  crush(out, r, roll + between(r, 0.03, 0.06), 0.06, 0.24, between(r, 2600, 3800));
  if (geared) jingle(out, r, 8, 0.07, 0.1);
  return out;
}

/** Grit giving way under a load: a swell of tiny breaks with no single edge. */
function crush(out: Float32Array, r: Rng, at: number, dur: number, gain: number, freq: number) {
  for (let i = 0; i < 46; i++) {
    const p = (r() + r()) / 2, g = noise(r, between(r, 0.003, 0.011));
    filter(decay(g, 0.0012, 0.003), "band", freq * between(r, 0.4, 1.7), 0.9);
    mix(out, g, at + p * dur, gain * between(r, 0.1, 1) ** 2 * (1.2 - Math.abs(2 * p - 1)));
  }
}

/** Many feet falling as one, or nearly. `loose` is the spread in seconds; it is how a unit is heard to lose its order. */
export function tramp(r: Rng, feet: readonly Float32Array[], loose: number) {
  const out = seconds(0.55 + loose * 3), n = 34;
  for (let i = 0; i < n; i++) mix(out, feet[Math.floor(r() * feet.length)], 0.03 + loose * 1.4 + gauss(r) * loose, between(r, 0.3, 1), between(r, 0.85, 1.12));
  return out;
}

/** Graphite over the tooth of the paper, in short strokes with the hand lifted between them. */
export function pencil(r: Rng) {
  const dur = 3, strokes = 11, out = seconds(dur), grain = new Biquad("band", 3400, 0.7), board = new Biquad("band", 780, 1);
  const marks = Array.from({ length: strokes }, () => [between(r, 0.6, 0.95), between(r, 0.5, 1)]);
  let tooth = 0;
  for (let i = 0; i < out.length; i++) {
    const p = (i / out.length) * strokes, n = Math.floor(p), [long, press] = marks[n], s = (p - n) / long;
    const hand = s < 1 ? press * Math.sin(Math.PI * s) ** 0.7 : 0, x = r() * 2 - 1;
    if (i % 60 === 0) tooth = 0.35 + 0.65 * r();
    out[i] = hand * tooth * (grain.run(x) + 0.5 * board.run(x));
  }
  return out;
}

/** The point set down once. */
export function pencilTick(r: Rng) {
  const out = thud(r, 0.12, [[900, 1.2, 0.006, 0.6], [2600, 0.8, 0.004, 0.6]], 0.001);
  mix(out, decay(filter(noise(r, 0.08), "band", 3600, 0.8), 0.015, 0.018), 0.008, 0.5);
  return out;
}
