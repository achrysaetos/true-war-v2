import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** The plain of the Enipeus in June, the grain ready to cut. North is to the right: the hill of Krini, where Old
 *  Pharsalus may have stood, rises there, and the higher ground at Pompey's back carries his camp. */
const PHARSALUS: Place = {
  ...PLAIN,
  paper: [0.966, 0.950, 0.912],
  plots: [[0.955, 0.925, 0.850], [0.945, 0.934, 0.888]],
  straw: [0.872, 0.782, 0.560],
  green: [0.690, 0.716, 0.590],
  farmed: 0.8,
  lush: 0.25,
  grassy: 0.7,
  beyond: (x, y, d) => {
    const north = 0.94 * x + 0.34 * y;
    return ease(d, 0, 2500) * 14 * ridge(x, y, 1900, 5) + ease(north, 1500, 7000) * 170 * (1 + 0.5 * ridge(x, y, 1700, 2)) + ease(-north, 6000, 13000) * 420 * (1 + 0.4 * ridge(x, y, 2300, 7));
  },
  banks: [["willow", 14], ["poplar", 6], ["reed", 190]],
  level: [["oak", 0.06], ["scrub", 0.15]],
  camps: [{ at: [0.14, -0.9], side: 0, toward: [0, 0], across: 190 }, { at: [0.38, 0.9], side: 1, toward: [0, 0], across: 260 }],
  wind: [0.8, -1.6],
};

export default PHARSALUS;
