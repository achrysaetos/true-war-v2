import type { Vec } from "../shared/types.ts";
import { alexander, drawnUp, hydaspes } from "./hydaspes.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(hydaspes, drawnUp), ride = drawer(hydaspes);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["companions", /companions/],
  ["foot", /shield|phalanx|archers|agrianians/],
  ["craterus", /craterus|taxilans/],
];

export const trials: Trial[] = [
  { name: "Alexander's plan", wins: true, plan: alexander },
  { name: "Nobody moves", wins: false, plan: drawnUp },
  { name: "Everyone straight ahead", wins: false, plan: draw(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y + 300)] }]))) },
  { name: "Craterus stays beyond the river", wins: true, plan: ride(each(["craterus-1", "craterus-2", "craterus-horse", "taxilans-1", "taxilans-2"], () => ({ path: [] }))) },
  { name: "Alexander stays with the line", wins: null, plan: ride(each(["companions-1", "companions-2"], () => ({ path: [] }))) },
  { name: "Alexander straight at the elephants", wins: false, plan: ride(each(["companions-1", "companions-2", "coenus"], () => ({ path: [], target: "elephants-centre" }))) },
  { name: "Coenus follows Alexander", wins: null, plan: ride({ coenus: { path: [v(620, 110), v(1000, 100), v(1400, 200), v(1450, 500)], target: "horse-right-2" } }) },
  { name: "Coenus stays with the foot", wins: null, plan: ride({ coenus: { path: [] } }) },
  { name: "All the foot waits for the elephants", wins: true, plan: ride(each(["shield-bearers-1", "shield-bearers-2"], () => ({ path: [], target: undefined }))) },
  { name: "The foot goes at the elephants", wins: false, plan: ride({ "phalanx-1": { target: "elephants-centre" }, "phalanx-2": { target: "foot-centre-1" }, "shield-bearers-2": { target: "foot-left-1" } }) },
  { name: "Coenus takes the bowmen of the right", wins: null, plan: ride({ coenus: { path: [v(260, 330), v(180, 600), v(380, 700)], target: "archers-right-1" } }) },
  { name: "Shield-bearers at the elephants in the middle", wins: null, plan: ride({ "shield-bearers-2": { target: "elephants-centre" } }) },
  { name: "Every horse with Alexander", wins: null, plan: ride({ coenus: { path: [v(620, 110), v(1000, 100), v(1500, 300)], target: "horse-left-1" }, "craterus-horse": { path: [v(1660, 1005), v(1500, 850)], target: "archers-left-1" } }) },
];

const india = redrawn(hydaspes);
const stay = () => ({}), at = (target: string, ...path: Vec[]) => () => ({ path, target }), go = (...path: Vec[]) => () => ({ path });
const beasts = { "elephants-left": at("companions-1"), "elephants-right": at("phalanx-1") };

/** For a player who leads Porus. */
export const others: Trial[] = [
  { name: "Porus's plan", wins: false, plan: india({}) },
  { name: "Nobody moves", wins: false, plan: india({ "": stay }) },
  { name: "The elephants of the left at Alexander", wins: null, plan: india(beasts) },
  { name: "Elephants at Alexander, the right horse at Coenus", wins: true, plan: india({ ...beasts, "horse-right": at("coenus") }) },
  { name: "Elephants at Alexander, half the right horse at Coenus", wins: true, plan: india({ ...beasts, "horse-right-1": at("coenus") }) },
  { name: "The right wing at Coenus, the camp at Craterus", wins: true, plan: india({ ...beasts, "horse-right": at("coenus"), "foot-right-2": at("coenus"), camp: at("craterus-horse") }) },
  { name: "The right horse at Coenus", wins: null, plan: india({ "horse-right": at("coenus") }) },
  { name: "The left horse waits", wins: null, plan: india({ "horse-left": stay }) },
  { name: "The camp marches to the battle", wins: false, plan: india({ "camp-foot": go(v(1150, 760)), "camp-elephants": go(v(1250, 700)) }) },
];
