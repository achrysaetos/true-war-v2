import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(39.03, 36.86),
  id: "carrhae",
  where: "Upper Mesopotamia, on the open plain",
  lure: "Ten thousand riders against forty thousand men on foot.",
  sheets: ["carrhae", "carrhae-near"],
  look: spot(37.2, 35.7),
  span: 13,
  top: 0,
  strays: true,
  marches: [
    { ink: "madder", from: 0, until: 1, stops: [stop(36.16, 36.2, { name: "Antiochia", when: "Spring, 53 BC", side: "left" }), stop(37.1, 36.6), stop(37.87, 37.05, { name: "Zeugma", when: "Seven legions cross the Euphrates", side: "above" }), stop(38.4, 36.75), stop(38.98, 36.84, { when: "June, 53 BC" })] },
    { ink: "woad", from: 0.25, until: 1, stops: [stop(44.58, 33.1, { name: "Ctesiphon", side: "right" }), stop(43.4, 34.6), stop(42.6, 35.6), stop(41.3, 36.4), stop(40.1, 36.8), stop(39.1, 36.87)] },
  ],
} satisfies BattlePlace;
