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
  { name: "Nobody moves", wins: false, plan: draw(Object.fromEntries(everyone.map((id) => [id, way()]))) },
  { name: "The others stay away", wins: false, plan: draw({ "athenians-left": way(), "athenians-right": way(), archers: way(), "corinthians-left": way(), "corinthians-right": way(), megarians: way() }) },
];
