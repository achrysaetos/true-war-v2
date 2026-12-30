import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** Low ridges above the Thermaic Gulf at midsummer, the harvest just in. Up is north-northeast. The sea is on the right and Olympus far behind the Romans on the left. */
const PYDNA: Place = {
  ...PLAIN,
  paper: [0.962, 0.947, 0.914],
  earth: [0.838, 0.788, 0.706],
  plots: [[0.954, 0.926, 0.862], [0.944, 0.930, 0.884]],
  straw: [0.866, 0.796, 0.620],
  green: [0.690, 0.722, 0.600],
  farmed: 0.3,
  lush: 0.2,
  grassy: 0.55,
  stony: 0.25,
  sandy: 0.2,
  beyond: (x, y, d) => {
    const land = ease(-x, -500, 900);
    return ease(d, 0, 1200) * land * (6 + 8 * ridge(x, y, 1100, 5)) - ease(d, 0, 700) * (1 - land) * 12 + ease(-y - 0.5 * x, 4200, 9500) * land * 900 * (1 + 0.5 * ridge(x, y, 1700, 3));
  },
  banks: [["willow", 9], ["reed", 60], ["scrub", 24]],
  slopes: [["scrub", 26], ["oak", 2.5], ["olive", 1]],
  level: [["scrub", 0.6], ["olive", 0.12]],
  farms: [[0.05, -0.9], [-0.8, 0.35]],
  camps: [{ at: [-0.05, -0.8], side: 0, toward: [0, 0], across: 190 }, { at: [-0.12, 0.72], side: 1, toward: [0, 0], across: 190 }],
  roads: [[[0.22, -1], [0.27, -0.45], [0.27, 0.06], [0.2, 0.6], [0.1, 1]]],
  wind: [-1.0, -0.8],
};

export default PYDNA;
