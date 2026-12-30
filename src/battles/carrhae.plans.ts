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
  "west-front-1": { path: [v(330, 640), v(400, 940), v(500, 1030)], target: "square-rear-1" },
  "west-front-2": { path: [v(400, 560), v(430, 740)], target: "square-right-1" },
  "west-rear-1": { path: [v(320, 640), v(400, 900)], target: "square-right-3" },
  "west-rear-2": { path: [v(360, 600), v(420, 820)], target: "square-right-2" },
  "centre-front-1": { path: [v(560, 560)], target: "square-front-3" },
  "centre-front-2": { path: [v(740, 560)], target: "square-front-1" },
  "centre-rear-1": { path: [v(600, 510)], target: "square-front-2" },
  "centre-rear-2": { path: [v(700, 510)], target: "square-front-2" },
  "east-front-2": { path: [v(950, 700)], target: "square-left-2" },
  "east-rear-1": { path: [v(860, 600)], target: "square-left-3" },
  "east-rear-2": { path: [v(1000, 800)], target: "square-left-1" },
};
/** The camels come up behind the archers. */
const camels = { "camels-1": { path: [v(430, 400)] }, "camels-2": { path: [v(650, 400)] }, "camels-3": { path: [v(870, 400)] } };
/** The archers whom Publius goes for lead him away past the lancers, who wait beside his way. */
const lure = { "east-front-1": { path: [v(921, 560), v(1050, 480), v(1100, 200)] } };
/** One body of lancers waits beside the way Publius will come, the other before the camels in the west. */
const guard = { "lancers-1": { at: v(990, 380), facing: 0, path: [] }, "lancers-2": { at: v(540, 440), path: [] } };
const ambush = { "lancers-1": { at: v(990, 380), facing: 0, path: [] }, "lancers-2": { at: v(990, 425), facing: 0, path: [] } };

export const surena = draw({ ...ring, ...camels, ...lure, ...guard });

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["archers", /west|centre|east/],
  ["lancers", /lancers/],
  ["camels", /camels/],
];

export const trials: Trial[] = [
  { name: "Surena's plan", wins: true, plan: surena },
  {
    name: "Camels held back, both lancers before them",
    wins: true,
    plan: draw({
      ...ring,
      ...lure,
      "camels-1": { path: [v(500, 200)] },
      "camels-2": { path: [v(650, 300)] },
      "camels-3": { path: [v(800, 200)] },
      "lancers-1": { at: v(780, 420), path: [] },
      "lancers-2": { at: v(520, 420), path: [] },
    }),
  },
  { name: "Ring, lancers go for Publius's horse at once", wins: null, plan: draw({ ...ring, ...lure, ...camels, ...each(lancers, () => ({ path: [], target: "publius-horse" })) }) },
  { name: "Ring and lure, lancers left out of it", wins: null, plan: draw({ ...ring, ...camels, ...lure, ...hold(lancers) }) },
  { name: "Both lancers wait for Publius, nobody guards the camels", wins: false, plan: draw({ ...ring, ...camels, ...lure, ...ambush }) },
  { name: "All archers before the front of the square", wins: true, plan: draw({ ...each(archers, (i) => ({ path: [v(480 + (i % 6) * 70, i < 6 ? 580 : 540)], target: `square-front-${1 + (i % 3)}` })), ...camels, ...ambush }) },
  { name: "The camels stay where they are", wins: false, plan: draw({ ...ring, ...lure, ...ambush }) },
  { name: "Everyone straight at the square", wins: false, plan: carrhae.armies[0].plan },
  { name: "Nobody moves", wins: false, plan: draw(hold(carrhae.armies[0].plan.map((o) => o.unit))) },
  { name: "Lancers charge the fresh square", wins: false, plan: draw({ ...ring, ...camels, ...lure, ...each(lancers, (i) => ({ path: [], target: `square-front-${1 + i * 2}` })) }) },
];
