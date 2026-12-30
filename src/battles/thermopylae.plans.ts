import { at, thermopylae } from "./thermopylae.ts";
import { type Change, drawer, type Trial } from "./trials.ts";

const draw = drawer(thermopylae);
const EAST = 0, WEST = Math.PI;
type Place = [x: number, y: number];

/** Units one behind the other, the first at `x, y`, `back` real metres apart. */
const column = (ids: string[], [x, y]: Place, facing: number, back: number, change: Change = {}): Record<string, Change> =>
  Object.fromEntries(ids.map((id, i) => [id, { at: at(x - Math.cos(facing) * back * i, y - Math.sin(facing) * back * i), facing, path: [], ...change }]));
const allies = [1, 2, 3, 4, 5, 6].map((n) => `allies-${n}`);
const thespians = ["thespians-1", "thespians-2"];
const way = (...places: Place[]) => places.map(([x, y]) => at(x, y));

/** Just west of the wall, where the road is as narrow as it gets. */
const narrows = { ...column(["spartans"], [-46, 9], WEST, 0), ...column(thespians, [-22, 9], WEST, 24) };
/** Two abreast across the coast road, where the Immortals come along it. */
const road = {
  ...column(["allies-1", "allies-3", "allies-5"], [330, 142], EAST, 20),
  ...column(["allies-2", "allies-4", "allies-6"], [330, 180], EAST, 20),
};
const home = way([560, 192], [650, 226], [720, 262], [869, 330]);

export const groups: [string, RegExp][] = [["all", /./], ["the pass", /spartans|thespians|thebans/], ["allies", /allies/]];

export const trials: Trial[] = [
  { name: "As it was: out in front, the allies sent home", wins: false, plan: draw({}) },
  { name: "Spartans in the narrows, the allies bar the road", wins: true, plan: draw({ ...narrows, ...road }) },
  {
    name: "Allies in the narrows, Spartans and Thespians on the road",
    wins: true,
    plan: draw({ ...column(["thebans", ...allies], [-46, 9], WEST, 17), ...column(["spartans"], [330, 142], EAST, 0), ...column(thespians, [330, 170], EAST, 24), helots: { at: at(300, 155) } }),
  },
  {
    name: "Allies wait where the mountain path comes down",
    wins: true,
    plan: draw({ ...narrows, ...column(["allies-1", "allies-3", "allies-5"], [470, 165], EAST, 20, { path: way([585, 190]) }), ...column(["allies-2", "allies-4", "allies-6"], [470, 195], EAST, 20, { path: way([585, 220]) }) }),
  },
  { name: "In the narrows, the allies sent home", wins: false, plan: draw(narrows) },
  { name: "Everybody out in front", wins: null, plan: draw({ ...column(allies.slice(0, 3), [-110, 8], WEST, 18, { path: way([-240, -5]) }), ...column(allies.slice(3), [-60, 8], WEST, 18, { path: way([-240, -30]) }), thebans: { path: way([-190, -10]) } }) },
  { name: "The Spartans in front, all the allies queued behind them", wins: null, plan: draw(column(allies, [100, 60], WEST, 18, { path: way([20, 9], [-30, 9], [-240, -20]) })) },
  { name: "Out in front, the allies stay where they are", wins: null, plan: draw(Object.fromEntries(allies.map((id) => [id, { path: [] }]))) },
  { name: "Everyone goes home", wins: false, plan: draw(Object.fromEntries(["spartans", ...thespians, "thebans", "helots"].map((id) => [id, { path: [...way([-30, 9], [20, 9], [70, 75], [160, 120]), ...home] }]))) },
];
