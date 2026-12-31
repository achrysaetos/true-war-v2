import type { Vec } from "../shared/types.ts";
import { at as place, drawnUp, trasimene } from "./trasimene.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";
import { v } from "./drawn-up.ts";

const draw = drawer(trasimene), fresh = drawer(trasimene, drawnUp);
const each = (ids: string[], change: (id: string) => Change) => Object.fromEntries(ids.map((id) => [id, change(id)]));
const stay = (): Change => ({ path: [] });
const gauls = ["gauls-north-1", "gauls-north-2", "gauls-south-1", "gauls-south-2"], heavy = ["heavy-front", "heavy-rear"], numidians = ["numidians-1", "numidians-2"], africans = ["africans-front-1", "africans-front-2", "africans-rear-1", "africans-rear-2"];

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["Libyans", /africans/],
  ["Gauls", /gauls/],
  ["horse", /heavy|numidians/],
];

export const trials: Trial[] = [
  { name: "Hannibal's ambush", wins: true, plan: trasimene.armies[0].plan },
  { name: "All the heavy horse goes up the road together", wins: null, plan: draw(each(heavy, () => ({ path: [place(-200, -430), place(60, -260)] }))) },
  { name: "The Numidians ride at the middle of the column", wins: true, plan: draw({ "numidians-1": { target: "second-legion" }, "numidians-2": { target: "allies-left" } }) },
  { name: "The Gauls lie closer to the road", wins: true, plan: draw(each(gauls, (id) => ({ at: (({ x, y }) => v(x + 60, y - 47))(drawnUp.find((o) => o.unit === id)!.start.at) }))) },
  { name: "The Iberians strike the head of the column", wins: true, plan: draw({ "iberians-1": { target: "van" }, "iberians-2": { target: "allies-right" } }) },
  { name: "The Gauls stay in the hills", wins: false, plan: draw(each(gauls, stay)) },
  { name: "The horse stays in the hills", wins: false, plan: draw(each([...heavy, ...numidians], stay)) },
  { name: "The Libyans go to meet the column", wins: null, plan: draw(each(africans, () => ({ path: [place(150, -120)] }))) },
  { name: "Everyone straight ahead", wins: false, plan: fresh(Object.fromEntries(drawnUp.map(({ unit, start: { at, facing } }) => [unit, { path: [v(at.x + 300 * Math.cos(facing), at.y + 300 * Math.sin(facing))] }]))) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];

const rome = redrawn(trasimene);
/** An arrow into the place where a hidden unit may lie. The plan names the place and not the unit, which nobody has seen yet. */
const search = (id: string) => (): Change => ({ path: [drawnUp.find((o) => o.unit === id)!.start.at] });
const road = ["van", "allies-right", "first-legion", "first-triarii", "second-legion", "second-triarii", "allies-left", "roman-horse", "allied-horse"];
/** Off the road and into the hills, this far up the map from where a unit stands. */
const uphill = (dx: number, dy: number) => (p: Vec) => ({ path: [v(p.x + dx, p.y + dy)] });

/** What the other side's leader could draw. */
export const others: Trial[] = [
  { name: "Flaminius's march", wins: false, plan: rome({}) },
  { name: "Nobody moves", wins: false, plan: rome({ "": stay }) },
  { name: "Everyone turns to the hills", wins: true, plan: rome(Object.fromEntries(road.map((id) => [id, uphill(-180, 60)]))) },
  { name: "The tail looks into the hills, the head marches on", wins: false, plan: rome({ "allies-left": uphill(-150, 240), "roman-horse": uphill(-60, 200), "allied-horse": uphill(-20, 200), "second-legion": uphill(-150, 240) }) },
  { name: "The horse rides ahead into the hills", wins: null, plan: rome({ "roman-horse": search("heavy-front"), "allied-horse": search("heavy-front") }) },
  { name: "Everyone keeps to the shore", wins: null, plan: rome(Object.fromEntries(road.map((id) => [id, () => ({ path: [place(100, -430), place(420, -300)] })]))) },
  { name: "The horse and the tail turn on the hidden horse", wins: null, plan: rome({ "roman-horse": search("heavy-front"), "allied-horse": search("heavy-front"), "allies-left": search("heavy-rear"), "second-triarii": search("heavy-rear") }) },
  { name: "The legions turn on the Gauls, the rest on the horse", wins: null, plan: rome({ "first-legion": search("gauls-north-1"), "first-triarii": search("gauls-north-2"), "second-legion": search("gauls-south-1"), "second-triarii": search("gauls-south-2"), "allies-left": search("heavy-front"), "roman-horse": search("heavy-rear"), "allied-horse": search("heavy-rear") }) },
  { name: "Everyone goes far up into the hills", wins: false, plan: rome(Object.fromEntries(road.map((id) => [id, uphill(-220, 300)]))) },
  { name: "Everyone turns north, just off the road", wins: null, plan: rome(Object.fromEntries(road.map((id) => [id, uphill(-60, 60)]))) },
  { name: "Everyone turns back, up the hills behind the tail", wins: true, plan: rome(Object.fromEntries(road.map((id) => [id, uphill(-300, 60)]))) },
  { name: "Everyone turns to the hills, the head draws back to the shore", wins: true, plan: rome({ ...Object.fromEntries(road.map((id) => [id, uphill(-180, 60)])), van: () => ({ path: [place(100, -430)] }), "allies-right": () => ({ path: [place(60, -450)] }) }) },
  { name: "The foot keeps to the shore, the horse stays in the narrows", wins: true, plan: rome({ ...Object.fromEntries(road.map((id) => [id, () => ({ path: [place(100, -430), place(420, -300)] })])), "roman-horse": stay, "allied-horse": stay }) },
  { name: "Everyone turns to the hills, the triarii go for the Numidians", wins: null, plan: rome({ ...Object.fromEntries(road.map((id) => [id, uphill(-180, 60)])), "first-triarii": search("numidians-1"), "second-triarii": search("numidians-2") }) },
  { name: "The column stops short of the hill", wins: false, plan: rome(Object.fromEntries(road.map((id) => [id, (p: Vec) => ({ path: [place(80, -255), place(180, -130)].filter((q) => q.x > p.x + 10) })]))) },
];
