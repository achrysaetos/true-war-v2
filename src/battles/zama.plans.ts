import type { Vec } from "../shared/types.ts";
import { type Change, drawer, type Trial } from "./trials.ts";
import { at as place, drawnUp, zama } from "./zama.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(zama), fresh = drawer(zama, drawnUp);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));
const five = (group: string) => [1, 2, 3, 4, 5].map((n) => `${group}-${n}`);
const horse = ["laelius", "masinissa-1", "masinissa-2"];

/** The legions shoulder to shoulder, as they would meet any army without elephants. */
const closed: Record<string, Change> = { ...each(five("legions"), (i) => ({ at: place((i - 2) * 43, 170), width: 41 })) };

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["foot", /legions|triarii/],
  ["Laelius", /laelius/],
  ["Masinissa", /masinissa/],
];

export const trials: Trial[] = [
  { name: "Scipio's plan", wins: true, plan: zama.armies[0].plan },
  { name: "Lanes, and the triarii stay behind the legions", wins: null, plan: draw(each(["triarii-right", "triarii-left"], () => ({ path: [] }))) },
  { name: "The horse rides straight for Hannibal's back", wins: null, plan: draw({ laelius: { path: [place(330, -190), place(250, -380), place(60, -300), place(60, 55)] }, "masinissa-2": { path: [place(-460, -100), place(-460, -330), place(-60, -330), place(0, 40)] } }) },
  { name: "The triarii swing round both ends", wins: true, plan: draw({ "triarii-right": { path: [place(-195, 180), place(-195, 20), place(-110, 60)] }, "triarii-left": { path: [place(195, 180), place(195, 20), place(110, 60)] } }) },
  { name: "Lanes, but the horse guards the ends of the line", wins: false, plan: draw(each(horse, () => ({ path: [] }))) },
  { name: "No lanes: the legions stand shoulder to shoulder", wins: false, plan: draw(closed) },
  { name: "No lanes, and everyone straight ahead", wins: false, plan: fresh(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { ...closed[unit], path: [v((closed[unit]?.at ?? at).x, at.y - 300)] }]))) },
  { name: "Lanes, and everyone attacks at once", wins: true, plan: fresh(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y - 300)] }]))) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];
