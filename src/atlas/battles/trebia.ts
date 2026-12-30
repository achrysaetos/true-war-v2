import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(9.58, 45.0),
  id: "trebia",
  where: "The plain of the Po, near Placentia",
  lure: "A cold and hungry enemy, and your brother hidden beside him.",
  sheets: ["trebia", "trebia-near"],
  look: spot(9.0, 44.2),
  span: 9,
  top: 0,
  strays: true,
  marches: [
    { ink: "woad", from: 0, until: 1, stops: [stop(4.85, 44.9), stop(5.6, 45.25, { guess: true }), stop(6.75, 45.05, { name: "Over the Alps", when: "Late autumn, 218 BC", side: "above", guess: true }), stop(7.65, 45.05, { name: "Taurini", side: "below", guess: true }), stop(8.75, 45.2, { name: "Ticinus", when: "November, 218 BC", fought: true, side: "above" }), stop(9.35, 45.06), stop(9.55, 44.99, { when: "December, 218 BC" })] },
    { ink: "madder", from: 0.45, until: 1, stops: [stop(12.57, 44.06, { name: "Ariminum", when: "Sempronius comes up from Sicily", side: "right" }), stop(11.34, 44.49), stop(10.33, 44.8), stop(9.7, 45.05, { name: "Placentia", side: "right" }), stop(9.62, 45.0)] },
  ],
} satisfies BattlePlace;
