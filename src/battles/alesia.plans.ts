import type { Vec } from "../shared/types.ts";
import { alesia, caesar, drawnUp } from "./alesia.ts";
import { redrawn, type Trial } from "./trials.ts";
import { v } from "./drawn-up.ts";

/** Caesar's plan, or everyone standing, with new orders for the units whose names begin so. */
const [plan, fresh] = [caesar, drawnUp].map((from) => redrawn({ ...alesia, armies: [alesia.armies[1], { ...alesia.armies[0], plan: from }] }));
/** Side by side along one of the lines, the cohorts of a legate `apart` metres from each other. */
const along = (y: number, from: number, apart: number) => (_: Vec, id: string) => ({ path: [v(from + (id.endsWith("1") ? apart : 0), y)] });
const stay = () => ({}), to = (y: number) => (at: Vec) => ({ path: [v(at.x, y)] });

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["cohorts", /labienus|brutus|fabius/],
  ["horse", /horse/],
];

export const trials: Trial[] = [
  { name: "Caesar's plan", wins: true, plan: caesar },
  { name: "Brutus goes to the outer line too", wins: true, plan: plan({ brutus: along(460, 516, 47) }) },
  { name: "The horse stays where it is", wins: null, plan: plan({ horse: stay }) },
  { name: "All the cohorts go to the outer line", wins: false, plan: fresh({ labienus: to(470), brutus: along(470, 500, 47), fabius: along(470, 650, 54) }) },
  { name: "All the cohorts go to the inner line", wins: null, plan: fresh({ labienus: to(320), brutus: along(305, 480, 47), fabius: along(305, 650, 54) }) },
  { name: "Everyone goes out over the rampart", wins: null, plan: plan({ reginus: to(600), labienus: to(600) }) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];

const his = redrawn(alesia);
const at = (target: string, ...path: Vec[]) => () => ({ path, target }), west = (dx: number, by: number) => (p: Vec) => ({ path: [v(p.x + dx, p.y - by / 2), v(p.x + dx, p.y - by)] });

/** For a player who leads the Gauls against Caesar's plan. */
export const others: Trial[] = [
  { name: "Vercingetorix's plan", wins: false, plan: his({}) },
  { name: "The last wave turns on the horse", wins: true, plan: his({ third: at("horse-2"), "third-second": at("horse-1"), "third-bows": stay }) },
  { name: "The last two waves turn on the horse", wins: true, plan: his({ third: at("horse-2"), "third-second": at("horse-1"), "second-second": at("horse-1"), "third-bows": stay }) },
  { name: "The last wave waits, facing the horse", wins: true, plan: his({ third: (p) => ({ facing: Math.PI, at: v(p.x - 100, p.y) }), "third-bows": (p) => ({ at: v(p.x + 10, p.y + 8) }) }) },
  { name: "The second and third waves climb beside the guards", wins: true, plan: his({ second: west(-190, 300), third: west(190, 370) }) },
  { name: "The third wave meets the horse, the second climbs beside the guards", wins: true, plan: his({ third: at("horse-2"), "third-bows": stay, second: west(-190, 300) }) },
  { name: "The men of Alesia climb beside the guards", wins: null, plan: his({ besieged: (p) => ({ path: [v(p.x - 190, p.y + 120), v(p.x - 190, p.y + 300)] }) }) },
  { name: "Only the men of Alesia attack", wins: null, plan: his({ first: stay, second: stay, third: stay }) },
  { name: "Only the army outside attacks", wins: false, plan: his({ besieged: stay }) },
  { name: "Nobody moves", wins: false, plan: his({ "": stay }) },
];
