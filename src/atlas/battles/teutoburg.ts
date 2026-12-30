import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(8.13, 52.41),
  id: "teutoburg",
  where: "Northern Germany, between the hills and the Great Bog",
  lure: "Three legions on a forest road, and you wait among the trees.",
  sheets: ["teutoburg", "teutoburg-near"],
  look: spot(7.85, 51.9),
  span: 7,
  top: 0,
  marches: [
    { ink: "madder", from: 0, until: 1, stops: [stop(8.95, 52.27, { name: "Summer camp", when: "Somewhere on the Weser", side: "right" }), stop(8.72, 52.33), stop(8.45, 52.36), stop(8.18, 52.41)] },
    { ink: "woad", from: 0.35, until: 1, stops: [stop(8.95, 51.8, { name: "Cherusci", side: "right" }), stop(8.6, 52.05), stop(8.3, 52.25), stop(8.13, 52.39)] },
  ],
} satisfies BattlePlace;
