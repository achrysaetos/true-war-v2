import { spot } from "../globe.ts";
import { name, stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(36.18, 36.78),
  id: "issus",
  where: "The river Pinarus, where the mountains almost reach the sea",
  lure: "Darius waits behind a river, in a plain too narrow for his army.",
  sheets: ["issus", "issus-near"],
  look: spot(34.62, 36.68),
  span: 3.3,
  top: -33,
  names: [name("Gulf of Issus", "sea", [0.3, 6], [35.55, 36.52], [35.95, 36.72]), name("Amanus", "land", [0.3, 6], [36.36, 36.55], [36.52, 37.0])],
  marches: [
    {
      ink: "madder",
      from: 0,
      until: 1,
      stops: [
        stop(34.89, 36.92, { name: "Tarsus", when: "Alexander lies ill for weeks", side: "above" }),
        stop(35.4, 36.76, { name: "Mallus", when: "Darius is two days away", side: "below" }),
        stop(35.9, 36.95, { guess: true }),
        stop(36.18, 36.86, { name: "Issus", when: "He leaves his sick here and marches on along the sea", side: "left" }),
        stop(36.19, 36.62),
        stop(36.21, 36.5, { name: "Myriandrus", when: "Darius is behind him. He turns round", side: "below", guess: true }),
        stop(36.19, 36.64),
        stop(36.18, 36.77, { when: "November, 333 BC" }),
      ],
    },
    {
      ink: "woad",
      from: 0.3,
      until: 1,
      stops: [
        stop(37.1, 36.4, { name: "Sochi", when: "Darius waits on the open plain, where his numbers count", side: "below", guess: true }),
        stop(36.95, 36.9, { guess: true }),
        stop(36.5, 37.08, { name: "Amanic Gates", when: "He tires of waiting and crosses the mountains", side: "above", guess: true }),
        stop(36.22, 36.88),
        stop(36.185, 36.8),
      ],
    },
  ],
} satisfies BattlePlace;
