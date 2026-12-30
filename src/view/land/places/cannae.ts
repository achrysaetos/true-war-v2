import { ease, PLAIN, ridge, type Place } from "../place.ts";

/** Up on the field is 38 degrees east of north: the sea lies behind the Romans, the uplands of the Murge to the right and behind Hannibal. */
const CANNAE: Place = {
  ...PLAIN,
  farmed: 1,
  beyond: (x, y, d) => {
    const right = ease(x, 700, 2600) * 46 + ease(x - y * 0.35, 3200, 8000) * 210, left = ease(-x, 2600, 4600) * 14, sea = -ease(y, 3000, 7600) * 34;
    return ease(d, 0, 900) * (right + left + sea + ridge(x, y, 1500, 2) * (3 + 0.16 * right));
  },
  banks: [["willow", 26], ["poplar", 7], ["reed", 150], ["scrub", 24]],
  slopes: [["olive", 5], ["scrub", 34]],
  level: [["scrub", 0.14]],
  farms: [[-0.72, 0.36], [-0.8, -0.44], [0.9, 0.62]],
  town: { at: [0.425, -0.578], houses: 110, ruined: true },
  camps: [{ at: [0.24, 0.86], side: 0, toward: [0.05, 0], across: 150 }, { at: [-0.35, -0.9], side: 1, toward: [0, 0], across: 170 }],
  roads: [[[-0.98, 0.52], [-0.72, 0.4], [-0.32, 0.55], [0.1, 0.63], [0.24, 0.86], [0.3, 1.05]], [[0.1, 0.63], [0.5, 0.42], [0.72, 0.05], [0.52, -0.3], [0.3, -0.52]], [[-0.35, -0.9], [-0.05, -0.8], [0.12, -0.62], [0.3, -0.52]]],
  wind: [1.0, 3.2],
};

export default CANNAE;
