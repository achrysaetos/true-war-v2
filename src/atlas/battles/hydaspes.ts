import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(73.74, 32.88),
  id: "hydaspes",
  where: "The river Hydaspes, now the Jhelum, in the Punjab",
  lure: "Horses will not face his elephants. Find a way round them.",
  sheets: ["hydaspes", "hydaspes-near"],
  look: spot(72.1, 33.0),
  span: 5.4,
  top: -145,
  marches: [
    { ink: "madder", from: 0, until: 1, stops: [stop(71.95, 34.1, { guess: true }), stop(72.24, 33.95, { name: "The Indus", when: "Spring, 326 BC", side: "above" }), stop(72.83, 33.75, { name: "Taxila", when: "Taxiles gives him 5,000 men", side: "above" }), stop(73.3, 33.25, { guess: true }), stop(73.62, 33.0, { guess: true }), stop(73.8, 33.02, { name: "The crossing", when: "By night, in a storm", side: "above", guess: true }), stop(73.75, 32.9, { when: "May, 326 BC" })] },
    { ink: "woad", from: 0.5, until: 1, stops: [stop(74.15, 32.5, { guess: true }), stop(73.9, 32.72, { guess: true }), stop(73.73, 32.86)] },
  ],
} satisfies BattlePlace;
