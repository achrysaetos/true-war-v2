import { type Rng, RATE, Biquad, between, drift, filter, mix, noise, seamless, seconds } from "./dsp.ts";

export function wind(r: Rng) {
  const over = 3, b = noise(r, 12 + over);
  const low = new Biquad("band", 150, 0.6), a = new Biquad("band", 330, 3), c = new Biquad("band", 610, 5), grass = new Biquad("band", 3000, 0.5);
  const gust = drift(r, 2.3), flick = drift(r, 0.5), toneA = drift(r, 1.9), toneC = drift(r, 1.3);
  let brown = 0;
  for (let i = 0; i < b.length; i++) {
    const x = b[i], g = 0.55 + 0.45 * gust();
    brown = brown * 0.985 + x * 0.12;
    const ta = toneA(), tc = toneC();
    if (i % 64 === 0) { a.set("band", 330 + 150 * ta * g + 80 * g, 3); c.set("band", 610 + 240 * tc * g + 160 * g, 5); }
    b[i] = low.run(brown) * 0.9 * (0.3 + 0.7 * g) + a.run(x) * 0.8 * g ** 2 + c.run(x) * 0.55 * g ** 3 + grass.run(x) * 0.05 * g * g * (0.7 + 0.3 * flick());
  }
  return seamless(b, over);
}

export function river(r: Rng) {
  const over = 2, bed = noise(r, 9 + over);
  filter(filter(bed, "low", 900, 0.5), "high", 180, 0.5);
  const out = seamless(bed, over);
  for (let i = 0; i < out.length; i++) out[i] *= 0.4;
  for (let k = 0; k < 740; k++) {
    const d = between(r, 0.02, 0.09), g = seconds(d), f = 320 * Math.pow(6, r());
    let ph = 0;
    for (let i = 0; i < g.length; i++) {
      const p = i / g.length;
      ph += (f * (1 + 0.35 * p)) / RATE;
      g[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-4 * p) * Math.min(1, i / 40);
    }
    mix(out, g, r() * 9, 0.16 * r() * r(), 1, true);
  }
  return out;
}

/** Open ground gives no hall, only a scattered return that loses its treble. Left and right differ. */
export function openAir(r: Rng) {
  const b = noise(r, 1.9), lp = new Biquad("low", 5000, 0.5);
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE;
    if (i % 128 === 0) lp.set("low", 500 + 4200 * Math.exp(-t * 3.2), 0.5);
    b[i] = lp.run(b[i]) * Math.min(1, t / 0.035) * Math.exp(-t * 3.4);
  }
  return b;
}

/** The heat of a summer day in the south. */
export function cicadas(r: Rng) {
  const dur = 9, out = seconds(dur);
  for (let k = 0; k < 5; k++) {
    const f = Math.round(between(r, 4200, 5600) * dur) / dur, beat = Math.round(55 * between(r, 0.85, 1.15) * dur) / dur, off = r(), gain = 0.5 ** k;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE, click = 0.1 + 0.9 * Math.max(0, Math.sin(2 * Math.PI * (beat * t + off))) ** 2, swell = 0.4 + 0.6 * Math.sin(Math.PI * ((t / dur) * (1 + k) + off)) ** 2;
      out[i] += gain * click * swell * Math.sin(2 * Math.PI * f * t);
    }
  }
  return out;
}

/** Wind through a wood in leaf: no whistle, only a great many small surfaces. */
export function leaves(r: Rng) {
  const dur = 11, over = 2, bed = noise(r, dur + over), a = new Biquad("band", 220, 0.9), b = new Biquad("band", 500, 0.6), top = new Biquad("high", 3500, 0.5), gust = drift(r, 0.8), flutter = drift(r, 0.12);
  for (let i = 0; i < bed.length; i++) {
    const x = bed[i], g = Math.max(0, 0.45 + 0.55 * gust()) ** 2;
    if (i % 64 === 0) a.set("band", 220 * (0.7 + g), 0.9);
    bed[i] = (0.05 + g) * (a.run(x) + 0.5 * b.run(x) * (0.8 + 0.3 * flutter()) + 0.03 * g * top.run(x));
  }
  const out = seamless(bed, over), dry = filter(noise(r, 2), "band", 2600, 0.5);
  // Single leaves scrape and tap over the wind.
  for (let k = 0; k < 20 * dur; k++) {
    const from = Math.floor(r() * 80000), g = dry.slice(from, from + Math.floor(between(r, 0.03, 0.1) * RATE));
    for (let i = 0; i < g.length; i++) g[i] *= Math.sin((Math.PI * i) / g.length) ** 2;
    mix(out, g, r() * dur, 0.13 * r() ** 2, 1, true);
  }
  return out;
}

/** Steady rain, with heavy drops from the branches. */
export function rain(r: Rng) {
  const dur = 9, over = 1.5, bed = noise(r, dur + over), a = new Biquad("high", 400, 0.5), b = new Biquad("low", 6500, 0.5), sheet = drift(r, 0.7);
  for (let i = 0; i < bed.length; i++) bed[i] = 0.4 * b.run(a.run(bed[i])) * (0.8 + 0.25 * sheet());
  const out = seamless(bed, over);
  // What tells rain from a hiss is the single drop, a tick where it lands.
  for (let k = 0; k < 2500 * dur; k++) {
    const g = noise(r, between(r, 0.002, 0.006)), band = new Biquad("band", 1000 * 6 ** r(), 1.2);
    for (let i = 0; i < g.length; i++) g[i] = band.run(g[i]) * Math.exp((-5 * i) / g.length);
    mix(out, g, r() * dur, 1.2 * r() ** 3, 1, true);
  }
  return out;
}

/** Small seas on a beach. Each breaks with a low push, then hisses up the shingle and drains back. */
export function waves(r: Rng) {
  const dur = 15, out = seconds(dur), many = 6;
  for (let k = 0; k < many; k++) {
    const rise = between(r, 1, 1.6), wash = between(r, 1.6, 2.6), one = noise(r, rise + 2.4 * wash), low = new Biquad("band", 190, 0.5), body = new Biquad("band", 700, 0.4), hiss = new Biquad("high", 1800, 0.5);
    const loud = between(r, 0.5, 1);
    for (let i = 0; i < one.length; i++) {
      const t = i / RATE, x = one[i], after = t - rise, push = after < 0 ? (t / rise) ** 3 : Math.exp((-3 * after) / wash), foam = after < 0 ? 0.4 * (t / rise) ** 6 : Math.exp((-1.7 * after) / wash) * Math.min(1, 0.4 + 2 * after);
      if (i % 64 === 0) body.set("band", 500 + 900 * foam, 0.4);
      one[i] = loud * Math.min(1, (one.length - i) / (0.4 * RATE)) * (1.3 * low.run(x) * push + 0.6 * body.run(x) * (0.5 * push + 0.5 * foam) + 0.3 * hiss.run(x) * foam * (0.7 + 0.3 * r()));
    }
    mix(out, one, ((k + between(r, -0.25, 0.25) + 1) * dur) / many, 1, 1, true);
  }
  return out;
}
