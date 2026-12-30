import { ease, PLAIN, ridge, type Place } from "../place.ts";

const CARRHAE: Place = {
  ...PLAIN,
  paper: [0.962, 0.928, 0.868],
  earth: [0.850, 0.765, 0.650],
  straw: [0.835, 0.755, 0.590],
  green: [0.715, 0.710, 0.580],
  farmed: 0,
  grassy: 0.25,
  stony: 0.35,
  sandy: 1,
  beyond: (x, y, d) => ease(d, 0, 3000) * (10 + 16 * ridge(x, y, 1700, 9)) + ease(y, 5200, 8000) * 120 * (1 + 0.6 * ridge(x, y, 1100, 3)),
  banks: [["thorn", 14], ["reed", 60]],
  slopes: [["thorn", 2]],
  level: [["thorn", 0.5]],
  wind: [2.6, -1.0],
};

export default CARRHAE;
