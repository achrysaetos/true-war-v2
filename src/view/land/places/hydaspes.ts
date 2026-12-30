import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** The left bank of the Jhelum before the monsoon. Up is southeast, downstream: the Salt Range stands beyond the river on the right, low broken hills far behind Porus on the left. */
const HYDASPES: Place = {
  ...PLAIN,
  earth: [0.846, 0.806, 0.730],
  plots: [[0.952, 0.934, 0.890], [0.940, 0.932, 0.894]],
  straw: [0.866, 0.806, 0.650],
  green: [0.700, 0.738, 0.620],
  farmed: 0.12,
  lush: 0.3,
  grassy: 0.55,
  sandy: 0.6,
  fall: 0.4,
  beyond: (x, y, d) => ease(d, 0, 900) * 2.5 * ridge(x, y, 1900, 5) + ease(x, 5200, 11000) * 420 * (1 + 0.5 * ridge(x, y, 1500, 3)) + ease(-x - 0.3 * y, 7000, 12000) * 110 * (1 + 0.6 * ridge(x, y, 1100, 7)),
  banks: [["reed", 170], ["scrub", 34], ["willow", 5]],
  slopes: [["scrub", 20]],
  level: [["thorn", 0.12], ["scrub", 0.3]],
  camps: [{ at: [0.42, 0.72], side: 1, toward: [0.3, 0], across: 150 }],
  wind: [-1.0, 1.5],
};

export default HYDASPES;
