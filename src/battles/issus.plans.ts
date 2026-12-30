import type { Vec } from "../shared/types.ts";
import { alexander, drawnUp, issus } from "./issus.ts";
import { type Change, drawer, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(issus, drawnUp);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["companions", /companions/],
  ["foot", /hypaspists|phalanx/],
  ["left", /thessalians|allied-horse|thracians/],
];

export const trials: Trial[] = [
  { name: "Alexander's plan", wins: true, plan: alexander },
  { name: "Nobody moves", wins: false, plan: drawnUp },
  { name: "Everyone straight ahead", wins: false, plan: draw(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y + 300)] }]))) },
  { name: "The Thessalians stay on the right", wins: false, plan: drawer(issus)(each(["thessalians-1", "thessalians-2"], () => ({ path: [] }))) },
  { name: "Alexander stays with the line", wins: false, plan: drawer(issus)(each(["companions-1", "companions-2"], () => ({ path: [] }))) },
];
