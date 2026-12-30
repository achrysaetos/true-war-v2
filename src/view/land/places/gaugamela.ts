import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** Bare stubble and dust at the end of a dry summer, with the first hills of the Zagros to the north and east. */
const GAUGAMELA: Place = {
  ...PLAIN,
  paper: [0.965, 0.940, 0.886],
  earth: [0.846, 0.752, 0.620],
  straw: [0.868, 0.796, 0.624],
  green: [0.735, 0.735, 0.600],
  farmed: 0.35,
  grassy: 0.45,
  stony: 0.25,
  sandy: 0.45,
  beyond: (x, y, d) => ease(d, 0, 2600) * (12 + 26 * ridge(x, y, 1500, 5)) + ease(y + 0.45 * x, 3200, 7600) * 420 * (1 + 0.7 * ridge(x, y, 1300, 7)),
  banks: [["thorn", 10], ["reed", 30]],
  slopes: [["thorn", 3]],
  level: [["thorn", 0.3]],
  wind: [1.4, 0.6],
};

export default GAUGAMELA;
