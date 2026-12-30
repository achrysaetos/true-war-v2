import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(22.34, 39.35),
  id: "pharsalus",
  where: "The plain of the Enipeus, Thessaly",
  lure: "Romans against Romans, and seven horsemen to your one.",
  osm: true,
  sheets: ["pharsalus", "pharsalus-near"],
  look: spot(20.6, 40.0),
  span: 8,
  top: 290,
  marches: [
    { ink: "woad", from: 0, until: 1, stops: [stop(17.94, 40.63, { name: "Brundisium", when: "Pompey leaves Italy, March, 49 BC", side: "left" }), stop(19.45, 41.32), stop(21.0, 41.0, { guess: true }), stop(22.2, 40.52, { name: "Beroea", when: "Trains his new legions", side: "right" }), stop(21.0, 41.02, { guess: true }), stop(19.5, 41.28, { name: "Dyrrachium", when: "Caesar is beaten off, July, 48 BC", fought: true, side: "above" }), stop(21.4, 40.75, { guess: true }), stop(22.42, 39.64, { name: "Larissa", side: "right" }), stop(22.32, 39.37)] },
    { ink: "madder", from: 0.4, until: 1, stops: [stop(17.94, 40.6), stop(19.6, 40.2, { name: "Palaeste", when: "Caesar lands, January, 48 BC", side: "below" }), stop(19.47, 40.72), stop(19.45, 41.25), stop(19.5, 40.7), stop(20.7, 39.8, { guess: true }), stop(21.55, 39.47, { name: "Gomphi", when: "Stormed for its food", side: "below" }), stop(22.0, 39.32), stop(22.38, 39.33)] },
  ],
} satisfies BattlePlace;
