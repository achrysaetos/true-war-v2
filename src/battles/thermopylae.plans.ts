import type { Vec } from "../shared/types.ts";
import { at, GATE, thermopylae } from "./thermopylae.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";

const draw = drawer(thermopylae);
/** `UP` faces the wall along the road behind it, which runs aslant there. */
const EAST = 0, WEST = Math.PI, UP = Math.atan2(-45, -90);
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
  thebans: { at: at(60, 60) },
};
/** The Thebans watch the hill behind the wall, the short way for half the Immortals. */
const hill: Record<string, Change> = { thebans: { at: at(165, -25), facing: -Math.PI / 4, path: way([230, -90]) } };
/** The allies stay where they stand, across the coast road by which the other half comes. */
const stay = Object.fromEntries(allies.map((id) => [id, { path: [] }]));
const home = way([620, 208], [700, 220], [869, 330]);
const back = way([-30, 9], [20, 9], [70, 75]);

export const groups: [string, RegExp][] = [["all", /./], ["the pass", /spartans|thespians|thebans/], ["allies", /allies/]];

export const trials: Trial[] = [
  { name: "As it was: out in front, the allies sent home", wins: false, plan: draw({}) },
  { name: "Spartans in the gate of the wall, the Thebans on the hill, the allies keep the road", wins: true, plan: draw({ ...GATE, ...hill, ...stay }) },
  { name: "Spartans in the gate of the wall, the allies keep the road", wins: true, plan: draw({ ...GATE, ...stay }) },
  { name: "Spartans in the narrows, the allies keep the road", wins: true, plan: draw({ ...narrows, ...stay }) },
  {
    name: "Allies in the narrows, Spartans and Thespians on the road",
    wins: true,
    plan: draw({ ...column(["thebans", ...allies], [-46, 9], WEST, 20), ...column(["spartans"], [330, 142], EAST, 0), ...column(thespians, [330, 170], EAST, 28), helots: { at: at(265, 145) } }),
  },
  {
    name: "Allies wait where the mountain path comes down, the Thebans on the hill",
    wins: true,
    plan: draw({ ...GATE, ...hill, ...column(["allies-1", "allies-3", "allies-5"], [500, 165], EAST, 20, { path: way([600, 165]) }), ...column(["allies-2", "allies-4", "allies-6"], [500, 206], EAST, 20, { path: way([600, 200]) }) }),
  },
  { name: "Give ground slowly to the gate and beyond, the Thebans on the hill", wins: true, plan: draw({ ...hill, ...stay, ...Object.fromEntries(["spartans", ...thespians].map((id) => [id, { path: back }])) }) },
  { name: "In the narrows, the allies sent home", wins: false, plan: draw(narrows) },
  { name: "In the gate, the allies sent home", wins: false, plan: draw(GATE) },
  { name: "Everybody charges", wins: false, plan: draw({ ...column(allies, [88, 84], UP, 17, { path: way([20, 9], [-30, 9], [-240, -20], [-500, -80]) }), spartans: { path: way([-240, -10], [-500, -80]) }, "thespians-1": { path: way([-240, -30], [-500, -100]) }, "thespians-2": { path: way([-240, -30], [-500, -100]) }, thebans: { path: way([-240, -20], [-500, -80]) } }) },
  { name: "The Spartans in front, all the allies queued behind them", wins: false, plan: draw(column(allies, [88, 84], UP, 17, { path: way([20, 9], [-30, 9], [-240, -20]) })) },
  { name: "Out in front, the allies stay where they are", wins: false, plan: draw(stay) },
  { name: "Everyone goes home", wins: false, plan: draw(Object.fromEntries(["spartans", ...thespians, "thebans", "helots"].map((id) => [id, { path: [...back, ...home] }]))) },
];

const persia = redrawn(thermopylae);
const nobody = () => ({}), orderOf = (id: string) => thermopylae.armies[1].plan.find((o) => o.unit === id)!;
const asDrawn = (_: Vec, id: string) => ({ path: orderOf(id).path });
/** A nation starts where another stood, drawn up as it was. */
const from = (nation: string) => ({ x, y }: Vec, id: string) => {
  const [there, here] = [`${nation}-1`, id.replace(/\d/, "1")].map((n) => orderOf(n).start.at);
  return { at: { x: x + there.x - here.x, y: y + there.y - here.y }, path: orderOf(id).path };
};
const down: Place[] = [[790, -190], [720, -40], [640, 2], [606, 20], [598, 60], [598, 120]];
/** All the Immortals by the coast road, two side by side, where nobody watches. */
const coast = (_: Vec, id: string) =>
  ({ path: way(...down, ...(Number(id.at(-1)) % 2 ? [[600, 190], [300, 150], [160, 135], [90, 105], [70, 60]] : [[600, 180], [300, 120], [160, 95], [70, 40]]) as Place[], [20, 9], [-30, 9], [-300, -30]) });

/** For a player who leads Persia against the gate. */
export const others: Trial[] = [
  { name: "As it was: up the pass, the Immortals round behind", wins: true, plan: persia({}) },
  { name: "The Medes and the Immortals do it alone", wins: true, plan: persia({ "": nobody, medes: asDrawn, immortals: asDrawn }) },
  { name: "The Persians change places with the Medes", wins: true, plan: persia({ persians: from("medes"), medes: from("persians") }) },
  { name: "All the Immortals round by the coast", wins: true, plan: persia({ immortals: coast }) },
  { name: "The Medes alone, all the Immortals round by the coast", wins: true, plan: persia({ "": nobody, medes: asDrawn, immortals: coast }) },
  { name: "The Persians change places with the Medes, all the Immortals round by the coast", wins: true, plan: persia({ persians: from("medes"), medes: from("persians"), immortals: coast }) },
  { name: "The Immortals stay at home", wins: false, plan: persia({ immortals: nobody }) },
  { name: "The Immortals stop where the path meets the road", wins: false, plan: persia({ immortals: () => ({ path: way(...down) }) }) },
  { name: "The Immortals go home by the coast", wins: false, plan: persia({ "": nobody, immortals: () => ({ path: way(...down, [700, 220], [869, 330]) }) }) },
  { name: "Only the Immortals attack", wins: null, plan: persia({ "": nobody, immortals: asDrawn }) },
  { name: "Everyone straight at Leonidas, the Immortals over the hill", wins: false, plan: persia({ "": () => ({ path: [], target: "spartans" }) }) },
  { name: "Nobody moves", wins: false, plan: persia({ "": nobody }) },
];
