import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** A narrow shore in November, after the first rains. Up is north-northwest: the gulf on the left, the Amanus on the right, where it comes forward behind Alexander. */
const ISSUS: Place = {
  ...PLAIN,
  paper: [0.960, 0.948, 0.918],
  earth: [0.834, 0.786, 0.712],
  green: [0.668, 0.712, 0.600],
  straw: [0.852, 0.796, 0.650],
  farmed: 0.15,
  lush: 0.25,
  grassy: 0.75,
  stony: 0.5,
  sandy: 0.3,
  beyond: (x, y, d) => {
    const shore = y > 0 ? -440 - 0.06 * y : -470 + 0.56 * y, foot = y > 0 ? 640 + 0.12 * y : 440 + 1.15 * y;
    const land = ease(x - shore, -60, 60);
    return ease(x - foot, 0, 2400) * ease(d, 0, 500) * (260 + 130 * ridge(x, y, 900, 4)) - ease(d, 0, 700) * (1 - land) * 12;
  },
  banks: [["scrub", 60], ["reed", 30], ["willow", 3]],
  slopes: [["pine", 10], ["oak", 9], ["scrub", 40]],
  level: [["scrub", 1.2], ["olive", 0.2]],
  camps: [{ at: [0.1, 0.9], side: 1, toward: [0, 0], across: 180 }],
  wind: [1.2, 0.8],
};

export default ISSUS;
