import { at, plataea } from "./plataea.ts";
import { drawer, type Trial } from "./trials.ts";

const draw = drawer(plataea);
type Place = [x: number, y: number];
const way = (...places: Place[]) => ({ path: places.map((p) => at(...p)) });
export const groups: [string, RegExp][] = [["all", /./], ["Spartans", /tegeans|perioikoi|spartans|amompharetus|helots/], ["Athenians", /athenians|archers/], ["others", /corinthians|megarians/]];
const everyone = plataea.armies[0].plan.map((o) => o.unit);
export const trials: Trial[] = [
  { name: "Pausanias's plan", wins: true, plan: draw({}) },
  { name: "Charge at once", wins: null, plan: draw({ tegeans: way([490, -700]), perioikoi: way([593, -700]), spartans: way([735, -700]), amompharetus: way([735, -700]) }) },
  { name: "Helots round the end", wins: null, plan: draw({ "helots-west": way([330, -1090], [360, -1000]) }) },
  { name: "Only the Athenians come", wins: null, plan: draw({ "corinthians-left": way(), "corinthians-right": way(), megarians: way() }) },
  { name: "The Spartans fall back toward the others", wins: null, plan: draw(Object.fromEntries((["tegeans", "perioikoi", "spartans", "amompharetus", "helots-west", "helots-east"] as const).map((id, i) => [id, way([[330, -1240], [420, -1240], [540, -1240], [620, -1240], [380, -1290], [540, -1290]][i] as Place)]))) },
  { name: "Megara marches to the Spartans too", wins: null, plan: draw({ megarians: way([-300, -1100], [300, -1050]) }) },
  { name: "Nobody moves", wins: false, plan: draw(Object.fromEntries(everyone.map((id) => [id, way()]))) },
  { name: "The others stay away", wins: false, plan: draw({ "athenians-left": way(), "athenians-right": way(), archers: way(), "corinthians-left": way(), "corinthians-right": way(), megarians: way() }) },
];
