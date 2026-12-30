import { spot } from "../globe.ts";
import { name, stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(12.07, 43.2),
  id: "trasimene",
  where: "The north shore of the lake, below Tuoro",
  lure: "An army marches past you in the fog, and does not know you are there.",
  sheets: ["trasimene", "trasimene-near"],
  look: spot(11.55, 43.85),
  span: 4.2,
  top: 0,
  strays: true,
  marches: [
    { ink: "woad", from: 0, until: 1, stops: [stop(9.9, 44.95), stop(11.0, 44.55), stop(11.05, 44.1, { name: "Over the Apennines", when: "Spring, 217 BC", side: "left", guess: true }), stop(10.98, 43.85, { name: "Four days through the marshes", side: "left", guess: true }), stop(11.29, 43.81, { name: "Faesulae", side: "right" }), stop(11.75, 43.4, { guess: true }), stop(11.99, 43.26, { name: "Cortona", when: "June, 217 BC", side: "left" }), stop(12.08, 43.2)] },
    { ink: "madder", from: 0.3, until: 1, stops: [stop(12.57, 44.06, { name: "Ariminum", when: "Flaminius takes over the army", side: "right" }), stop(12.1, 43.75, { guess: true }), stop(11.88, 43.46, { name: "Arretium", side: "right" }), stop(12.0, 43.27), stop(12.05, 43.19)] },
  ],
  names: [name("Lacus Trasumennus", "sea", [1.6, 0.05], [12.02, 43.12], [12.2, 43.13])],
} satisfies BattlePlace;
