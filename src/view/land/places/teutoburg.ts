import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** Kalkriese in September: the wooded hill behind the rampart, a strip of sand and pasture, and the great bog. */
const TEUTOBURG: Place = {
  ...PLAIN,
  paper: [0.952, 0.947, 0.918],
  earth: [0.800, 0.755, 0.690],
  green: [0.675, 0.722, 0.618],
  straw: [0.835, 0.800, 0.665],
  farmed: 0,
  lush: 0.9,
  grassy: 0.95,
  stony: 0.05,
  beyond: (x, y, d) => (y < 0 ? ease(d, 0, 2200) * (55 + 34 * ridge(x, y, 1100, 4)) : ease(d, 1500, 5000) * 6),
  slopes: [["scrub", 6]],
  level: [["scrub", 0.8], ["birch", 0.25]],
  woods: (_, y) => (y < 60 ? [["beech", 5], ["highOak", 4], ["birch", 0.5]] : [["alder", 6], ["birch", 4]]),
  faced: true,
  wind: [2.4, 0.8],
  rain: 0.7,
};

export default TEUTOBURG;
