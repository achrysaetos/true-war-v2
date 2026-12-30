import type { Vec } from "../shared/types.ts";
import { alexander, drawnUp, gaugamela } from "./gaugamela.ts";
import { type Change, drawer, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(gaugamela, drawnUp);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));
const companions = ["companions-1", "companions-2"];

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["companions", /companions/],
  ["foot", /hypaspists|phalanx/],
  ["guards", /guard/],
];

export const trials: Trial[] = [
  { name: "Alexander's plan", wins: true, plan: alexander },
  { name: "Nobody moves", wins: false, plan: drawnUp },
  { name: "Everyone straight ahead", wins: false, plan: draw(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y + 600)] }]))) },
  { name: "Alexander straight at Darius", wins: false, plan: draw(each(companions, () => ({ path: [], target: "darius" }))) },
  { name: "Alexander stays with the line", wins: false, plan: drawer(gaugamela)({ ...each(companions, () => ({ path: [] })) }) },
];
