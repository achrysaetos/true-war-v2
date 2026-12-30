import { ease, PLAIN, ridge, type Place } from "../place.ts";

const THERMOPYLAE: Place = {
  ...PLAIN,
  paper: [0.958, 0.944, 0.912],
  earth: [0.82, 0.77, 0.70],
  green: [0.655, 0.705, 0.600],
  straw: [0.84, 0.79, 0.65],
  farmed: 0,
  grassy: 0.8,
  stony: 0.8,
  beyond: (x, y, d) => (y < 0 ? ease(d, 0, 2600) * (520 + 260 * ridge(x, y, 1300, 4)) : -ease(d, 0, 900) * 20 + ease(y, 5200, 8000) * (260 + 240 * ridge(x, y, 1500, 6))),
  banks: [["reed", 40], ["scrub", 20]],
  slopes: [["pine", 9], ["oak", 11], ["scrub", 60], ["cypress", 1.5]],
  level: [["scrub", 5], ["olive", 0.4]],
  // the Hot Gates: along the foot of the cliff, just outside the wall
  springs: [[-0.135, -0.012], [-0.162, -0.022], [-0.198, -0.05], [-0.232, -0.06]],
  wind: [-1.2, -0.8],
};

export default THERMOPYLAE;
