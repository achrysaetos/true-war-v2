import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(23.30, 38.235),
  id: "plataea",
  where: "Boeotia, under Mount Cithaeron",
  lure: "Your army is scattered, and the Persians are already coming.",
  sheets: ["plataea", "plataea-near"],
  look: spot(22.9, 38.0),
  span: 5,
  top: 0,
  osm: true,
  marches: [
    { ink: "woad", from: 0, until: 1, stops: [stop(22.42, 39.64, { name: "Larissa", when: "Mardonius winters in Thessaly", side: "left" }), stop(22.45, 39.0, { guess: true }), stop(22.6, 38.78), stop(22.95, 38.5), stop(23.32, 38.32, { name: "Thebes", side: "above" }), stop(23.6, 38.25, { guess: true }), stop(23.727, 37.975, { name: "Athens", when: "Taken a second time and burned", side: "right" }), stop(23.75, 38.2, { guess: true }), stop(23.58, 38.31, { name: "Tanagra", side: "right" }), stop(23.33, 38.26, { when: "Summer, 479 BC" })] },
    { ink: "madder", from: 0.55, until: 1, stops: [stop(22.42, 37.08, { name: "Sparta", side: "left" }), stop(22.4, 37.5), stop(22.99, 37.91, { name: "The Isthmus", side: "below" }), stop(23.54, 38.04, { name: "Eleusis", when: "The Athenians cross over from Salamis", side: "below" }), stop(23.38, 38.17, { guess: true }), stop(23.37, 38.21, { name: "Erythrae", when: "Masistius, who leads the Persian cavalry, is killed", side: "right" }), stop(23.30, 38.225, { when: "August, 479 BC" })] },
  ],
} satisfies BattlePlace;
