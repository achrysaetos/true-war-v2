import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(23.17, 38.267),
  id: "leuctra",
  where: "Boeotia, on the plain south of Thespiae",
  lure: "No Spartan line has ever been broken. Break this one.",
  sheets: ["leuctra", "leuctra-near"],
  look: spot(22.7, 38.0),
  span: 5,
  top: 0,
  marches: [
    { ink: "madder", from: 0, until: 1, stops: [stop(22.42, 37.08, { name: "Sparta", side: "left" }), stop(22.45, 37.6), stop(22.88, 37.91), stop(22.75, 38.25, { guess: true }), stop(22.67, 38.43, { name: "Phocis", when: "Cleombrotus waits with four regiments", side: "left" }), stop(22.97, 38.26, { name: "Thisbe", when: "Over the hills, where nobody expects him", side: "below" }), stop(23.11, 38.21, { name: "Creusis", when: "Takes the harbor and twelve ships", side: "right" }), stop(23.17, 38.26)] },
    { ink: "woad", from: 0.45, until: 1, stops: [stop(23.32, 38.32, { name: "Thebes", side: "right" }), stop(23.1, 38.39), stop(22.96, 38.39, { name: "Coronea", when: "The pass is held, and the Spartans go round", side: "above" }), stop(23.1, 38.33, { guess: true }), stop(23.175, 38.275, { when: "July, 371 BC" })] },
  ],
} satisfies BattlePlace;
