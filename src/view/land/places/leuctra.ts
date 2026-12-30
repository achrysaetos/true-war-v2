import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** Stubble a few weeks after the harvest, between two low ridges. Helicon stands in the west and Cithaeron in the south. */
const LEUCTRA: Place = {
  ...PLAIN,
  paper: [0.966, 0.948, 0.906],
  plots: [[0.958, 0.926, 0.850], [0.946, 0.932, 0.884]],
  straw: [0.880, 0.790, 0.570],
  green: [0.690, 0.712, 0.585],
  farmed: 0.75,
  grassy: 0.6,
  stony: 0.25,
  beyond: (x, y, d) =>
    ease(d, 0, 2200) * 24 * ridge(x, y, 1300, 3) +
    ease(-y, 1500, 6500) * 560 * (1 + 0.6 * ridge(x, y, 1500, 6)) +
    ease(-x - 0.3 * y, 5000, 12000) * 900 * (1 + 0.4 * ridge(x, y, 2100, 2)) +
    ease(y, 1200, 4000) * 60 * (1 + 0.6 * ridge(x, y, 1200, 8)),
  slopes: [["scrub", 26], ["oak", 3], ["olive", 2]],
  level: [["olive", 0.25], ["scrub", 0.15]],
  camps: [{ at: [0.02, -0.72], side: 0, toward: [0.02, 0], across: 300 }, { at: [0.12, 0.88], side: 1, toward: [0.12, 0], across: 240 }],
  wind: [1.2, -0.8],
};

export default LEUCTRA;
