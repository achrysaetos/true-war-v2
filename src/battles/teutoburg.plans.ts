import { arminius, drawnUp } from "./teutoburg.ts";
import type { Trial } from "./trials.ts";

export const groups: [string, RegExp][] = [["all", /./]];
export const trials: Trial[] = [
  { name: "Arminius's plan", wins: true, plan: arminius },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];
