import { spot } from "../globe.ts";
import { name, stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(4.4745, 47.5497),
  id: "alesia",
  where: "Burgundy, below Mont Réa",
  lure: "Besieger and besieged at once: hold two walls with few men.",
  sheets: ["alesia", "alesia-near"],
  look: spot(4.6, 46.9),
  span: 8,
  top: 0,
  marches: [
    {
      ink: "madder",
      from: 0,
      until: 0.75,
      stops: [stop(3.12, 45.71, { name: "Gergovia", when: "Early summer, 52 BC", side: "left" }), stop(3.1, 46.6), stop(3.2, 47.4), stop(3.28, 48.2, { name: "Agedincum", when: "Summer, 52 BC", side: "left" }), stop(4.3, 48.0), stop(5.2, 47.75), stop(4.75, 47.55), stop(4.5, 47.53, { when: "August, 52 BC" })],
    },
    {
      ink: "woad",
      from: 0.72,
      until: 1,
      stops: [stop(4.04, 46.92, { name: "Bibracte", when: "September, 52 BC", side: "below" }), stop(4.1, 47.2), stop(4.3, 47.42), stop(4.43, 47.52)],
    },
  ],
  names: [name("Avaricum", "town", [6, 0.4], [2.4, 47.08]), name("Vesontio", "town", [6, 0.4], [6.02, 47.24]), name("Aedui", "land", [6, 0.8], [4.0, 46.65], [4.9, 46.75])],
} satisfies BattlePlace;
