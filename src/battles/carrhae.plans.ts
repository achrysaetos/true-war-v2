import type { Vec } from "../shared/types.ts";
import { carrhae } from "./carrhae.ts";
import { type Change, drawer, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(carrhae);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));
const archers = ["west", "centre", "east"].flatMap((wing) => ["front", "rear"].flatMap((line) => [1, 2].map((n) => `${wing}-${line}-${n}`)));
const lancers = ["lancers-1", "lancers-2"];
const hold = (ids: string[]) => each(ids, () => ({ path: [] }));

/** Every body of archers shoots at its own part of the square. */
const ring = {
  "west-front-1": { path: [v(300, 700), v(330, 900), v(450, 1000)], target: "square-rear-1" },
  "west-front-2": { path: [v(420, 620)], target: "square-right-1" },
  "west-rear-1": { path: [v(330, 800)], target: "square-right-3" },
  "west-rear-2": { path: [v(400, 700)], target: "square-right-2" },
  "centre-front-1": { path: [v(560, 580)], target: "square-front-3" },
  "centre-front-2": { path: [v(720, 580)], target: "square-front-1" },
  "centre-rear-1": { path: [v(620, 540)], target: "square-front-2" },
  "centre-rear-2": { path: [v(680, 540)], target: "square-front-2" },
  "east-front-2": { path: [v(950, 700)], target: "square-left-2" },
  "east-rear-1": { path: [v(860, 600)], target: "square-left-1" },
  "east-rear-2": { path: [v(1000, 800)], target: "square-left-3" },
};
/** The camels come up behind the archers. */
const camels = { "camels-1": { path: [v(430, 400)] }, "camels-2": { path: [v(650, 400)] }, "camels-3": { path: [v(870, 400)] } };
/** The archers whom Publius goes for lead him away past the lancers, who wait beside his way. */
const lure = { "east-front-1": { path: [v(921, 560), v(1050, 480), v(1100, 200)] } };
const ambush = { "lancers-1": { at: v(990, 380), facing: 0, path: [] }, "lancers-2": { at: v(990, 340), facing: 0, path: [] } };

export const surena = draw({ ...ring, ...camels, ...lure, ...ambush });

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["archers", /west|centre|east/],
  ["lancers", /lancers/],
  ["camels", /camels/],
];

export const trials: Trial[] = [
  { name: "Surena's plan", wins: true, plan: surena },
  { name: "Ring, lancers go for Publius's horse at once", wins: true, plan: draw({ ...ring, ...lure, ...camels, ...each(lancers, () => ({ path: [], target: "publius-horse" })) }) },
  { name: "Ring and lure, lancers left out of it", wins: null, plan: draw({ ...ring, ...camels, ...lure, ...hold(lancers) }) },
  { name: "All archers before the front of the square", wins: null, plan: draw({ ...each(archers, (i) => ({ path: [v(480 + (i % 6) * 70, i < 6 ? 580 : 540)], target: `square-front-${1 + (i % 3)}` })), ...camels, ...ambush }) },
  { name: "The camels stay far behind", wins: false, plan: draw({ ...ring, ...lure, ...ambush }) },
  { name: "Everyone straight at the square", wins: false, plan: carrhae.armies[0].plan },
  { name: "Nobody moves", wins: false, plan: draw(hold(carrhae.armies[0].plan.map((o) => o.unit))) },
  { name: "Lancers charge the fresh square", wins: false, plan: draw({ ...ring, ...camels, ...lure, ...each(lancers, (i) => ({ path: [], target: `square-front-${1 + i * 2}` })) }) },
];
