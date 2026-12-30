import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** The plain of the Po in snow. North is up: the Apennines begin a day's walk to the south. */
const TREBIA: Place = {
  ...PLAIN,
  paper: [0.965, 0.967, 0.968],
  earth: [0.842, 0.830, 0.812],
  plots: [[0.958, 0.960, 0.960], [0.950, 0.952, 0.950]],
  straw: [0.832, 0.806, 0.742],
  green: [0.742, 0.752, 0.722],
  farmed: 0.15,
  grassy: 0.35,
  stony: 0.1,
  beyond: (x, y, d) => ease(d, 200, 2600) * 4 * ridge(x, y, 2300, 4) + ease(-y, 5000, 11000) * 420 * (1 + 0.5 * ridge(x, y, 1500, 6)),
  banks: [["willow", 16], ["poplar", 9], ["reed", 110]],
  slopes: [["thorn", 160]],
  level: [["scrub", 0.05]],
  camps: [{ at: [-0.86, 0.3], side: 1, toward: [0, 0], across: 170 }],
  wind: [-3.5, -2.5],
};

export default TREBIA;
