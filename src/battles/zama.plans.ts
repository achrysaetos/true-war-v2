import type { Vec } from "../shared/types.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";
import { at as place, drawnUp, zama } from "./zama.ts";
import { v } from "./drawn-up.ts";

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
  { name: "Lanes, and the triarii stay behind the legions", wins: false, plan: draw(each(["triarii-right", "triarii-left"], () => ({ path: [] }))) },
  { name: "The horse rides straight for Hannibal's back", wins: true, plan: draw({ laelius: { path: [place(330, -190), place(250, -380), place(60, -300), place(60, 55)] }, "masinissa-2": { path: [place(-460, -100), place(-460, -330), place(-60, -330), place(0, 40)] } }) },
  { name: "The triarii lengthen the line and go no farther", wins: false, plan: draw({ "triarii-right": { path: [place(-175, 200), place(-130, 118)] }, "triarii-left": { path: [place(175, 200), place(140, 118)] } }) },
  { name: "The triarii swing wide", wins: true, plan: draw({ "triarii-right": { path: [place(-240, 170), place(-240, -10), place(-110, 20)] }, "triarii-left": { path: [place(240, 170), place(240, -10), place(110, 20)] } }) },
  { name: "All the triarii swing round the right", wins: true, plan: draw({ "triarii-left": { at: place(-240, 230), path: [place(-230, 20), place(-110, 20)] } }) },
  { name: "Both lines of horse come back together behind the veterans", wins: true, plan: draw({ laelius: { path: [place(250, -190), place(250, -330), place(60, -330), place(40, 70)] }, "masinissa-1": { path: [place(-345, -215), place(-300, -330), place(-60, -330), place(-40, 40)] } }) },
  { name: "The legions go to meet the first line", wins: null, plan: draw(each(five("legions"), (i) => ({ path: [place([-165, -77, 0, 77, 172][i], [30, 70, 70, 70, 30][i])] }))) },
  { name: "Lanes, but the horse guards the ends of the line", wins: null, plan: draw(each(horse, () => ({ path: [] }))) },
  { name: "No lanes: the legions stand shoulder to shoulder", wins: false, plan: draw(closed) },
  { name: "No lanes, and everyone straight ahead", wins: false, plan: fresh(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { ...closed[unit], path: [v((closed[unit]?.at ?? at).x, at.y - 300)] }]))) },
  { name: "Lanes, and everyone attacks at once", wins: null, plan: fresh(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y - 300)] }]))) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];

const carthage = redrawn(zama);
const stay = () => ({ path: [] });
/** Down the field to this height, from where a unit stands. */
const down = (y: number) => (p: Vec) => ({ path: [v(p.x, place(0, y).y)] });
/** One arrow for everybody, this long. */
const ahead = (metres: number) => (p: Vec) => ({ path: [v(p.x, p.y + metres)] });
/** The herds aim at the blocks of maniples and not at the lanes between them. */
const herds = { "elephants-1": () => ({ path: [place(-77, 130), place(-77, 290)] }), "elephants-2": () => ({ path: [place(-10, 130), place(-10, 290)] }), "elephants-3": () => ({ path: [place(10, 130), place(10, 290)] }), "elephants-4": () => ({ path: [place(77, 130), place(77, 290)] }) };

/** What the other side's leader could draw. */
export const others: Trial[] = [
  { name: "Hannibal's plan", wins: false, plan: carthage({}) },
  { name: "Nobody moves", wins: false, plan: carthage({ "": stay }) },
  { name: "Everyone 150 m straight ahead", wins: false, plan: carthage({ "": ahead(150) }) },
  { name: "Everyone 300 m straight ahead", wins: false, plan: carthage({ "": ahead(300) }) },
  { name: "Everyone up to the Roman line, the elephants stop among the maniples", wins: true, plan: carthage({ "": down(200) }) },
  { name: "Everyone up to the Roman line, the elephants run on", wins: null, plan: carthage({ "": down(200), elephants: down(320) }) },
  { name: "The elephants aim at the maniples", wins: null, plan: carthage(herds) },
  { name: "The veterans guard the rear", wins: null, plan: carthage({ veterans: down(-60) }) },
  { name: "Elephants at the maniples, veterans at the rear", wins: true, plan: carthage({ ...herds, veterans: down(-60) }) },
  { name: "The elephants go for the horse", wins: true, plan: carthage({ "elephants-1": () => ({ target: "masinissa-2" }), "elephants-2": () => ({ target: "masinissa-1" }), "elephants-3": () => ({ target: "laelius" }), "elephants-4": () => ({ target: "laelius" }) }) },
];
