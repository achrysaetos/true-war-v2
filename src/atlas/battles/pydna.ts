import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(22.606, 40.372),
  id: "pydna",
  where: "The coast of Macedonia, below Mount Olympus",
  lure: "Nothing stops the pikes from the front. Find another way in.",
  sheets: ["pydna", "pydna-near"],
  look: spot(22.25, 40.2),
  span: 5,
  top: 30,
  marches: [
    { ink: "madder", from: 0, until: 1, stops: [stop(22.6, 40.02, { name: "Phila", when: "June, 168 BC. Paullus faces the river Elpeus", side: "right" }), stop(22.56, 40.13), stop(22.53, 40.24, { guess: true }), stop(22.59, 40.35, { when: "21 June, 168 BC" })] },
    { ink: "madder", from: 0.1, until: 0.85, stops: [stop(22.62, 39.96, { name: "Heracleum", when: "Nasica slips away", side: "right" }), stop(22.4, 39.95, { guess: true }), stop(22.2, 40.06, { name: "Pythium", when: "Round Olympus by night", side: "left" }), stop(22.33, 40.18, { guess: true }), stop(22.5, 40.26, { guess: true })] },
    { ink: "woad", from: 0.35, until: 1, stops: [stop(22.55, 40.1, { when: "Perseus holds the Elpeus", side: "left" }), stop(22.49, 40.17, { name: "Dion", side: "left" }), stop(22.54, 40.28, { guess: true }), stop(22.612, 40.385)] },
  ],
} satisfies BattlePlace;
