import type { Vec } from "../shared/types.ts";
import { carrhae, drawnUp, surena } from "./carrhae.ts";
import { type Change, drawer, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(carrhae, drawnUp);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));
const archers = ["west", "centre", "east"].flatMap((wing) => ["front", "rear"].flatMap((line) => [1, 2].map((n) => `${wing}-${line}-${n}`)));
const lancers = ["lancers-1", "lancers-2"];
const hold = (ids: string[]) => each(ids, () => ({ path: [] }));

/** What Surena's plan has some units do. */
const surenas = (ids: string[]) => each(ids, (_, id) => {
  const { start, path, target } = surena.find((o) => o.unit === id)!;
  return { ...start, path, target };
});
const ring = surenas(archers.filter((id) => id !== "east-front-1")), lure = surenas(["east-front-1"]), camels = surenas(["camels-1", "camels-2", "camels-3"]);
/** Both bodies of lancers beside the way Publius will come. */
const ambush = { "lancers-1": { at: v(990, 380), facing: 0, path: [] }, "lancers-2": { at: v(990, 425), facing: 0, path: [] } };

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
  { name: "The camels stay where they are", wins: null, plan: draw({ ...ring, ...lure, ...ambush }) },
  { name: "Everyone straight at the square", wins: false, plan: draw(Object.fromEntries(drawnUp.filter((o) => !o.unit.startsWith("camels")).map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y + 300)] }]))) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
  { name: "Lancers charge the fresh square", wins: false, plan: draw({ ...ring, ...camels, ...lure, ...each(lancers, (i) => ({ path: [], target: `square-front-${1 + i * 2}` })) }) },
];
