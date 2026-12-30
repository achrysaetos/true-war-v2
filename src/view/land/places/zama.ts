import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** Up on the field is west, toward the valley with the water where the Romans camped. The hills are behind Hannibal and to the left. */
const ZAMA: Place = {
  ...PLAIN,
  paper: [0.963, 0.946, 0.912],
  earth: [0.840, 0.786, 0.710],
  plots: [[0.952, 0.920, 0.858], [0.946, 0.926, 0.876]],
  straw: [0.862, 0.780, 0.590],
  green: [0.705, 0.710, 0.600],
  farmed: 0.35,
  grassy: 0.45,
  stony: 0.25,
  sandy: 0.15,
  beyond: (x, y, d) =>
    ease(d, 0, 1200) * (6 + 9 * ridge(x, y, 1500, 5))
    - ease(y, 1400, 4200) * 45
    + ease(-y, 1500, 5200) * 95 * (1 + 0.5 * ridge(x, y, 900, 7))
    + ease(-x, 1500, 5600) * 130 * (1 + 0.5 * ridge(x, y, 1100, 2)),
  slopes: [["scrub", 18], ["thorn", 6], ["pine", 1.5]],
  level: [["thorn", 0.4], ["scrub", 0.5], ["olive", 0.05]],
  farms: [[0.78, 0.5]],
  camps: [{ at: [-0.1, 0.93], side: 0, toward: [0, 0], across: 160 }, { at: [0.1, -0.93], side: 1, toward: [0, 0], across: 180 }],
  roads: [[[0.95, 0.75], [0.7, 0.42], [0.62, 0], [0.72, -0.45], [0.6, -0.98]]],
  wind: [-1.6, 2.2],
};

export default ZAMA;
