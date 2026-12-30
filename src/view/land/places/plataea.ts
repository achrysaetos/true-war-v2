import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** Low hills between the Asopos and Mount Cithaeron at the end of summer. Up is north: the plain of Thebes ahead, the mountain behind the Greeks, and Plataea in ruins since the year before. */
const PLATAEA: Place = {
  ...PLAIN,
  paper: [0.964, 0.948, 0.908],
  earth: [0.836, 0.782, 0.700],
  plots: [[0.957, 0.928, 0.860], [0.946, 0.932, 0.886]],
  straw: [0.878, 0.796, 0.590],
  green: [0.676, 0.706, 0.576],
  farmed: 0.5,
  grassy: 0.7,
  stony: 0.35,
  fall: 0.6,
  beyond: (x, y, d) =>
    ease(d, 0, 2200) * 14 * ridge(x, y, 1300, 3) +
    ease(-y, 1700, 4600) * 480 * (1 + 0.45 * ridge(x, y, 1300, 6)) +
    ease(-x - 0.4 * y, 6000, 12000) * 520 * (1 + 0.4 * ridge(x, y, 2100, 2)) +
    ease(y, 2600, 5200) * 40 * (1 + 0.6 * ridge(x, y, 1200, 8)),
  banks: [["reed", 110], ["willow", 9], ["poplar", 3]],
  slopes: [["scrub", 30], ["oak", 3], ["olive", 2], ["pine", 1]],
  level: [["olive", 0.3], ["scrub", 0.35]],
  woods: () => [["pine", 3], ["oak", 1]],
  town: { at: [-0.93, -0.83], houses: 60, ruined: true },
  camps: [{ at: [0.86, 0.93], side: 1, toward: [0.6, 0], across: 330 }],
  // from the Asopos over the ridge to Plataea, and the way to the passes under the mountain
  roads: [[[0.3, 1], [0.28, 0.5], [0.33, -0.1], [0.4, -0.45], [0.55, -0.88], [0.6, -1]], [[-0.85, -0.76], [-0.3, -0.8], [0.2, -0.84], [0.55, -0.88], [1, -0.8]]],
  wind: [1.4, -1.0],
};

export default PLATAEA;
