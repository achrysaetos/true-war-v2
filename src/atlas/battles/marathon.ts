import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(23.978, 38.118),
  id: "marathon",
  where: "Attica, on the plain by the sea",
  lure: "Ten thousand men, a mile of open ground and a sky full of arrows.",
  sheets: ["marathon", "marathon-near"],
  look: spot(23.45, 37.9),
  span: 6,
  top: 45,
  marches: [
    { ink: "woad", from: 0, until: 1, stops: [stop(27.0, 37.72, { name: "Samos", when: "Summer, 490 BC", side: "right" }), stop(26.1, 37.45, { guess: true }), stop(25.37, 37.12, { name: "Naxos", when: "The town and its temples are burned", side: "below" }), stop(25.27, 37.4, { name: "Delos", when: "Datis spares the island of Apollo", side: "right" }), stop(24.75, 37.75, { guess: true }), stop(24.43, 37.98, { name: "Carystus", when: "Gives in after a siege", side: "right" }), stop(24.05, 38.2, { guess: true }), stop(23.8, 38.38, { name: "Eretria", when: "Betrayed on the seventh day and burned", side: "above" }), stop(24.03, 38.25, { guess: true }), stop(24.01, 38.14)] },
    { ink: "madder", from: 0.7, until: 1, stops: [stop(23.727, 37.975), stop(23.86, 38.02), stop(23.95, 38.06), stop(23.97, 38.112, { when: "September, 490 BC" })] },
  ],
} satisfies BattlePlace;
