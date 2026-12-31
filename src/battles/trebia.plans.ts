import type { Vec } from "../shared/types.ts";
import { at as place, drawnUp, trebia } from "./trebia.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";
import { v } from "./drawn-up.ts";

const draw = drawer(trebia), fresh = drawer(trebia, drawnUp);
const each = (ids: string[], change: (id: string) => Change) => Object.fromEntries(ids.map((id) => [id, change(id)]));
const from = (id: string) => drawnUp.find((o) => o.unit === id)!.start.at;
const by = (metres: number) => (id: string): Change => ({ path: [v(from(id).x + metres, from(id).y)] });
const stay = (): Change => ({ path: [] });
const horse = ["heavy-left", "heavy-right", "numidians-left", "numidians-right"], mago = ["mago-foot", "mago-horse"], celts = ["celts-1", "celts-2", "celts-3", "celts-4"];

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["Mago", /mago/],
  ["left horse", /-left$/],
  ["right horse", /-right$/],
];

export const trials: Trial[] = [
  { name: "Hannibal's plan", wins: true, plan: trebia.armies[0].plan },
  { name: "The Gauls give ground, and the wings close", wins: true, plan: draw(each(celts, by(-90))) },
  { name: "The elephants go for the horse", wins: true, plan: draw({ "elephants-left": { target: "horse-right" }, "elephants-right": { target: "horse-left" } }) },
  { name: "Mago's horse rides round by the river", wins: null, plan: draw({ "mago-horse": { path: [place(420, -330), place(410, -60), place(-60, 0)] } }) },
  { name: "Mago never comes out", wins: null, plan: draw(each(mago, stay)) },
  { name: "The horse guards the ends of the line", wins: false, plan: draw(each(horse, stay)) },
  { name: "Everyone straight ahead", wins: false, plan: fresh(Object.fromEntries(drawnUp.map(({ unit, start: { at, facing } }) => [unit, { path: [v(at.x + 300 * Math.cos(facing), at.y + 300 * Math.sin(facing))] }]))) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];

const rome = redrawn(trebia);
/** An arrow into the place where a hidden unit may lie. The plan names the place and not the unit, which nobody has seen yet. */
const search = (id: string) => (): Change => ({ path: [drawnUp.find((o) => o.unit === id)!.start.at] });
const west = (metres: number) => (p: Vec) => ({ path: [v(p.x - metres, p.y)] });
/** The outer allies go out to meet the horse on their wing. */
const left = { "allies-left-1": () => ({ path: [place(20, -240)] }) }, right = { "allies-right-2": () => ({ path: [place(20, 240)] }) };
/** The triarii stand at both ends of the line. */
const ends = { "triarii-1": () => ({ path: [place(-100, -120)] }), "triarii-3": () => ({ path: [place(-100, 120)] }) };
/** The horse stays behind the line. */
const back = { "horse-left": () => ({ path: [place(148, -51)] }), "horse-right": () => ({ path: [place(188, 83)] }) };
/** The triarii turn about and watch the thorns. */
const watch = { "triarii-1": () => ({ path: [place(60, -120)] }), "triarii-2": () => ({ path: [place(60, -60)] }) };

/** What the other side's leader could draw. */
export const others: Trial[] = [
  { name: "Sempronius's plan", wins: false, plan: rome({}) },
  { name: "Nobody moves", wins: false, plan: rome({ "": stay }) },
  { name: "Everyone straight ahead", wins: false, plan: rome({ "": west(300) }) },
  { name: "The left allies go out to meet his horse, ours stays behind the line", wins: true, plan: rome({ ...left, ...back }) },
  { name: "The left allies go out, the triarii guard both ends, the horse stays back", wins: true, plan: rome({ ...left, ...ends, ...back }) },
  { name: "The allies go out on both wings, the triarii guard both ends, the horse stays back", wins: true, plan: rome({ ...left, ...right, ...ends, ...back }) },
  { name: "The left allies go out to meet his horse", wins: null, plan: rome(left) },
  { name: "The left allies go out to meet his horse, the triarii guard both ends", wins: null, plan: rome({ ...left, ...ends }) },
  { name: "The allies go out to meet his horse on both wings", wins: null, plan: rome({ ...left, ...right }) },
  { name: "The allies go out on both wings, the triarii guard both ends", wins: null, plan: rome({ ...left, ...right, ...ends }) },
  { name: "The allies go out on both wings, the triarii watch the thorns", wins: null, plan: rome({ ...left, ...right, ...watch }) },
  { name: "The right allies go out to meet his horse", wins: null, plan: rome(right) },
  { name: "The triarii watch the thorns", wins: null, plan: rome(watch) },
  { name: "The army waits by the river, its horse behind it", wins: null, plan: rome(each(["allies", "legions", "triarii", "velites"], stay)) },
  { name: "The left horse searches the thorns", wins: null, plan: rome({ "horse-left": search("mago-horse") }) },
  { name: "The horse goes for Mago together", wins: null, plan: rome({ "horse-left": search("mago-horse"), "horse-right": search("mago-horse") }) },
  { name: "The legions go for the Gauls, the allies hang back", wins: null, plan: rome({ allies: west(200) }) },
];
