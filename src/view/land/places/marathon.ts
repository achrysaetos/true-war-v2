import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** A burnt plain at the end of summer. Up is northeast: the sea on the right, the hills of Pentelicon and Marathon on the left, the marsh and Drakonera ahead. */
const MARATHON: Place = {
  ...PLAIN,
  paper: [0.964, 0.948, 0.912],
  earth: [0.842, 0.790, 0.710],
  plots: [[0.956, 0.928, 0.866], [0.946, 0.932, 0.888]],
  straw: [0.876, 0.800, 0.620],
  green: [0.690, 0.716, 0.590],
  farmed: 0.55,
  lush: 0.1,
  grassy: 0.6,
  stony: 0.25,
  sandy: 0.35,
  beyond: (x, y, d) => {
    const land = ease(-x, -1250, -1050), marsh = ease(y, 1700, 2100) * land;
    return ease(d, 0, 1800) * land * (1 - marsh) * (260 + 130 * ridge(x, y, 1300, 4)) + ease(y, 4200, 6500) * 220 * (1 + 0.5 * ridge(x, y, 1100, 2)) - ease(d, 0, 900) * (1 - land) * 14;
  },
  banks: [["scrub", 14]],
  slopes: [["pine", 9], ["scrub", 34], ["olive", 4]],
  level: [["olive", 0.35], ["scrub", 0.5]],
  woods: () => [["olive", 3], ["pine", 1]],
  farms: [[-0.55, 0.2]],
  camps: [{ at: [-0.35, -0.965], side: 1, toward: [0, 0], across: 130 }, { at: [0.55, 0.72], side: 1, toward: [0, 0], across: 230 }],
  ships: { row: [[0.74, 0.02], [0.74, 0.93]], sea: [1, 0], count: 150 },
  roads: [[[0.05, -1], [0.1, -0.6], [0.02, 0], [-0.15, 0.5], [-0.35, 0.86]]],
  wind: [-1.6, 0.4],
};

export default MARATHON;
