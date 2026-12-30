import type { Vec } from "../shared/types.ts";
import { alexander, drawnUp, hydaspes } from "./hydaspes.ts";
import { type Change, drawer, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(hydaspes, drawnUp);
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
  { name: "Craterus stays beyond the river", wins: false, plan: drawer(hydaspes)(each(["craterus-1", "craterus-2", "craterus-horse", "taxilans-1", "taxilans-2"], () => ({ path: [] }))) },
  { name: "Alexander stays with the line", wins: false, plan: drawer(hydaspes)(each(["companions-1", "companions-2"], () => ({ path: [] }))) },
];
