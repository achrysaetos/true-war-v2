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

/** West of the wall, where the road is as narrow as it gets. The Thebans make room. */
const narrows = {
  ...column(["spartans"], [-46, 9], WEST, 0),
  "thespians-1": { at: at(-24, 2), facing: WEST, path: [] },
  "thespians-2": { at: at(-24, 16), facing: WEST, path: [] },
  thebans: { at: at(40, 45) },
};
/** Behind the wall, with the Spartans in its gate. */
const gate = { ...column(["spartans"], [18, 12], WEST, 0), "thespians-1": { at: at(45, 35), facing: WEST, path: [] }, "thespians-2": { at: at(60, 85), facing: WEST, path: [] }, thebans: { at: at(70, 60) } };
/** The allies stay where they stand, across the coast road by which the Immortals come. */
const stay = Object.fromEntries(allies.map((id) => [id, { path: [] }]));
const home = way([560, 192], [650, 226], [720, 262], [869, 330]);
const back = way([-30, 9], [20, 9], [70, 75], [160, 120]);

export const groups: [string, RegExp][] = [["all", /./], ["the pass", /spartans|thespians|thebans/], ["allies", /allies/]];

export const trials: Trial[] = [
  { name: "As it was: out in front, the allies sent home", wins: false, plan: draw({}) },
  { name: "Spartans in the gate of the wall, the allies keep the road", wins: true, plan: draw({ ...gate, ...stay }) },
  { name: "Spartans in the narrows, the allies keep the road", wins: true, plan: draw({ ...narrows, ...stay }) },
  {
    name: "Allies in the narrows, Spartans and Thespians on the road",
    wins: true,
    plan: draw({ ...column(["thebans", ...allies], [-46, 9], WEST, 20), ...column(["spartans"], [330, 142], EAST, 0), ...column(thespians, [330, 170], EAST, 28), helots: { at: at(265, 145) } }),
  },
  {
    name: "Allies wait where the mountain path comes down",
    wins: true,
    plan: draw({ ...gate, ...column(["allies-1", "allies-3", "allies-5"], [500, 165], EAST, 20, { path: way([600, 165]) }), ...column(["allies-2", "allies-4", "allies-6"], [500, 206], EAST, 20, { path: way([600, 200]) }) }),
  },
  { name: "Give ground slowly to the gate and beyond", wins: true, plan: draw({ ...stay, ...Object.fromEntries(["spartans", ...thespians, "thebans"].map((id) => [id, { path: back }])) }) },
  { name: "In the narrows, the allies sent home", wins: false, plan: draw(narrows) },
  { name: "In the gate, the allies sent home", wins: null, plan: draw(gate) },
  { name: "Everybody charges", wins: false, plan: draw({ ...column(allies, [100, 60], WEST, 18, { path: way([20, 9], [-30, 9], [-240, -20], [-500, -80]) }), spartans: { path: way([-240, -10], [-500, -80]) }, "thespians-1": { path: way([-240, -30], [-500, -100]) }, "thespians-2": { path: way([-240, -30], [-500, -100]) }, thebans: { path: way([-240, -20], [-500, -80]) } }) },
  { name: "The Spartans in front, all the allies queued behind them", wins: null, plan: draw(column(allies, [100, 60], WEST, 18, { path: way([20, 9], [-30, 9], [-240, -20]) })) },
  { name: "Out in front, the allies stay where they are", wins: null, plan: draw(stay) },
  { name: "Everyone goes home", wins: false, plan: draw(Object.fromEntries(["spartans", ...thespians, "thebans", "helots"].map((id) => [id, { path: [...back, ...home] }]))) },
];
