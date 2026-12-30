import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(8.601, 36.0616),
  id: "zama",
  where: "Africa, five days' march west of Carthage",
  lure: "Eighty elephants are coming, and Hannibal stands behind them.",
  sheets: ["zama", "zama-near"],
  look: spot(9.4, 36.2),
  span: 12,
  top: -90,
  strays: true,
  marches: [
    { ink: "madder", from: 0, until: 1, stops: [stop(10.06, 37.06, { name: "Utica", when: "204 BC. Scipio lands", side: "above" }), stop(9.75, 36.8), stop(9.6, 36.65, { when: "Summer, 202 BC. Town after town burns", side: "left", guess: true }), stop(9.1, 36.52, { guess: true }), stop(8.75, 36.45, { guess: true }), stop(8.36, 36.22, { name: "Naraggara", when: "Masinissa joins him", side: "left" }), stop(8.56, 36.07, { when: "October, 202 BC" })] },
    { ink: "woad", from: 0.45, until: 1, stops: [stop(10.64, 35.83, { name: "Hadrumetum", when: "203 BC. Hannibal comes home", side: "right" }), stop(10.1, 35.95, { guess: true }), stop(9.4, 36.08, { guess: true }), stop(8.95, 36.08, { guess: true }), stop(8.65, 36.06)] },
  ],
} satisfies BattlePlace;
