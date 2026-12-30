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
  // the armies may stand anywhere on the field itself, so everything built lies around it
  farms: [[-1.12, 1.2], [-1.2, -0.7], [1.2, 1.15], [0.62, -1.3]],
  town: { at: [1.2, -1.32], houses: 26, ruined: true },
  camps: [{ at: [0.3, 1.36], side: 0, toward: [0.05, 0], across: 150 }, { at: [-0.3, -1.36], side: 1, toward: [0, 0], across: 150 }],
  roads: [[[-1.1, 0.72], [-0.72, 0.6], [-0.32, 0.75], [0.1, 0.93], [0.3, 1.36], [0.36, 1.56]], [[0.1, 0.93], [0.5, 0.62], [0.72, 0.05], [0.78, -0.6], [1.2, -1.32]], [[-0.3, -1.36], [0.1, -1.02], [0.5, -0.95], [0.78, -0.6]]],
  wind: [1.0, 3.2],
};

export default CANNAE;
