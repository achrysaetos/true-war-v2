import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** Up on the field is north. Mont Réa climbs behind the Gauls who came to help; the plain of Les Laumes opens to the west, and Alesia's own hill stands to the south-east. */
const ALESIA: Place = {
  ...PLAIN,
  paper: [0.958, 0.95, 0.918],
  earth: [0.822, 0.768, 0.688],
  green: [0.668, 0.716, 0.606],
  straw: [0.858, 0.806, 0.66],
  farmed: 0.15,
  lush: 0.35,
  grassy: 0.85,
  stony: 0.12,
  beyond: (x, y, d) => {
    const north = ease(y, 500, 1500) * 110 * (1 - ease(-x, 900, 2400)), east = ease(x, 1300, 2600) * 95, alesia = ease(-y, 1300, 2300) * ease(x, -400, 900) * 130;
    return ease(d, 0, 700) * (Math.max(north, east, alesia) + ridge(x, y, 1700, 5) * 16);
  },
  slopes: [["oak", 10], ["scrub", 22]],
  level: [["oak", 0.35], ["scrub", 0.6]],
  wind: [1.6, 0.4],
};

export default ALESIA;
