import { type Rng, between, decay, filter, mix, noise, peak, scaleTo, seconds } from "./dsp.ts";
import { thud } from "./impacts.ts";

/** Two arms of twisted sinew let go at once and slam into the frame; the slider rattles after them. */
export function engineShot(r: Rng) {
  const out = seconds(0.7);
  mix(out, thud(r, 0.4, [[170, 1.6, 0.035, 1], [430, 1.5, 0.025, 0.9], [1150, 1.4, 0.012, 0.8], [3400, 0.9, 0.005, 0.5]], 0.0004), 0.004);
  const cord = filter(noise(r, 0.35), "band", between(r, 210, 270), 9);
  mix(out, scaleTo(decay(cord, 0.002, 0.06), peak, 0.5), 0.004);
  for (const at of [0.07, 0.115, 0.17]) mix(out, thud(r, 0.12, [[between(r, 500, 800), 1.8, 0.01, 1], [2400, 1, 0.005, 0.5]]), at + between(r, 0, 0.02), between(r, 0.1, 0.25));
  return out;
}

/** The windlass: a pawl dropping over iron teeth while the cords are drawn. */
export function winding(r: Rng) {
  const out = seconds(2.2);
  for (let t = 0.02, k = 0; t < 2; k++) {
    mix(out, thud(r, 0.06, [[between(r, 1500, 1900), 3, 0.006, 1], [between(r, 520, 640), 2, 0.009, 0.6], [4800, 1, 0.003, 0.4]], 0.0003), t, between(r, 0.5, 1));
    t += (k % 5 === 4 ? 0.2 : 0.075) * between(r, 0.9, 1.1) * (1 + 0.25 * t);
  }
  return out;
}
