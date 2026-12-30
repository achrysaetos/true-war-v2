import type { Vec } from "../shared/types.ts";
import { type Change, drawer, type Trial } from "./trials.ts";
import { at as place, drawnUp, zama } from "./zama.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(zama), fresh = drawer(zama, drawnUp);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));
const five = (group: string) => [1, 2, 3, 4, 5].map((n) => `${group}-${n}`);
const horse = ["laelius", "masinissa-1", "masinissa-2"];

/** The legions shoulder to shoulder, as they would meet any army without elephants. */
const closed = { ...each(five("legions"), (i) => ({ at: place((i - 2) * 43, 113), width: 41 })), ...each(five("triarii"), (i) => ({ at: place((i - 2) * 43, 210) })) };

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["foot", /legions|triarii/],
  ["Laelius", /laelius/],
  ["Masinissa", /masinissa/],
];

export const trials: Trial[] = [
  { name: "Scipio's plan", wins: true, plan: zama.armies[0].plan },
  { name: "Lanes, and the triarii stay behind the legions", wins: null, plan: draw(each(five("triarii"), () => ({ path: [] }))) },
  { name: "Lanes, and the legions wait for the enemy", wins: null, plan: draw(each(five("legions"), () => ({ path: [] }))) },
  { name: "Lanes, but the horse guards the ends of the line", wins: false, plan: draw(each(horse, () => ({ path: [] }))) },
  { name: "No lanes: the legions stand shoulder to shoulder", wins: false, plan: draw({ ...closed, ...each(five("legions"), (i) => ({ at: place((i - 2) * 43, 113), width: 41, path: [place((i - 2) * 43, 65)] })) }) },
  { name: "Everyone straight ahead", wins: false, plan: fresh(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y - 300)] }]))) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];
