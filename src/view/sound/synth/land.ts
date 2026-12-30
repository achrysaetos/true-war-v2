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
  const over = 2, bed = noise(r, 11 + over);
  filter(filter(bed, "low", 900, 0.5), "high", 180, 0.5);
  const out = seamless(bed, over);
  for (let i = 0; i < out.length; i++) out[i] *= 0.4;
  for (let k = 0; k < 900; k++) {
    const d = between(r, 0.02, 0.09), g = seconds(d), f = 320 * Math.pow(6, r());
    let ph = 0;
    for (let i = 0; i < g.length; i++) {
      const p = i / g.length;
      ph += (f * (1 + 0.35 * p)) / RATE;
      g[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-4 * p) * Math.min(1, i / 40);
    }
    mix(out, g, r() * 11, 0.16 * r() * r(), 1, true);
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
