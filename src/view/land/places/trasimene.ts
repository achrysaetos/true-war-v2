import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** The bay below Tuoro in May. South is the open lake, north the hills that climb toward Cortona. */
const TRASIMENE: Place = {
  ...PLAIN,
  paper: [0.952, 0.952, 0.918],
  earth: [0.826, 0.784, 0.712],
  plots: [[0.930, 0.940, 0.892], [0.944, 0.944, 0.902]],
  straw: [0.780, 0.790, 0.610],
  green: [0.620, 0.705, 0.560],
  farmed: 0.35,
  lush: 0.75,
  grassy: 0.8,
  stony: 0.15,
  beyond: (x, y, d) => (y < -700 ? -ease(d, 0, 400) * 6 : ease(d, 0, 2400) * (150 + 110 * ridge(x, y, 1100, 3))),
  banks: [["reed", 150], ["willow", 9], ["poplar", 4]],
  slopes: [["olive", 5], ["oak", 9], ["scrub", 30], ["cypress", 0.6]],
  level: [["olive", 0.35], ["scrub", 0.8], ["poplar", 0.1]],
  // the camp that Flaminius was meant to see, on the spur ahead of him
  camps: [{ at: [0.30, 0.26], side: 1, toward: [0, -0.2], across: 170 }],
  roads: [[[-1, -0.94], [-0.36, -0.643], [0.05, -0.32], [0.22, 0.06], [0.33, 0.2]]],
  wind: [0.4, 0.3],
};

export default TRASIMENE;
