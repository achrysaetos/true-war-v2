import { caesar, drawnUp } from "./alesia.ts";
import type { Trial } from "./trials.ts";

export const groups: [string, RegExp][] = [["all", /./]];
export const trials: Trial[] = [
  { name: "Caesar's plan", wins: true, plan: caesar },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];
